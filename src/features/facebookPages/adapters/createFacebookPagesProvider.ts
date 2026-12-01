import type {
  FacebookGraphResponse,
  FacebookPageDiscovery,
  FacebookPagesProvider,
  FacebookPagesReceiptPort,
  FacebookPagesTransport,
} from '../../../types/facebookPages.js';
import type {
  SocialActionCommand,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialReceipt,
  SocialTargetRef,
} from '../../../types/social.js';
import { asFacebookRecord } from './asFacebookRecord.js';
import { createFacebookPagesAnalyticsAdapter } from './createFacebookPagesAnalyticsAdapter.js';

const FACEBOOK_PROVIDER = 'facebook';
const PAGE_ACCOUNT_TYPE = 'page';
const PAGE_DESTINATION_TYPE = 'page';
const DISCOVERY_FIELDS = 'id,name,tasks';
const PAGE_SCOPES = ['pages_show_list', 'pages_read_engagement'] as const;
const PUBLISH_SCOPES = [...PAGE_SCOPES, 'pages_manage_posts'] as const;

/*** Creates a Facebook Pages-only Graph adapter with host-owned authentication and durable receipts. */
export const createFacebookPagesProvider = (input: {
  readonly transport: FacebookPagesTransport;
  readonly receipts: FacebookPagesReceiptPort;
}): FacebookPagesProvider => ({
  provider: {
    provider: FACEBOOK_PROVIDER,
    getCapabilityAsync: (target) => getCapabilityAsync(input.transport, target),
    reconcileAsync: (command, authorizationRef) =>
      reconcileAsync(input.receipts, command, authorizationRef),
    executeAsync: (command, authorizationRef) => executeAsync(input, command, authorizationRef),
  },
  analytics: createFacebookPagesAnalyticsAdapter(input.transport),
  discoverPagesAsync: (accountId) => discoverPagesAsync(input.transport, accountId),
  lookupPostAsync: (lookup) => lookupPostAsync(input.transport, lookup),
});

/*** Discovers Pages available through one opaque authorized account without exposing credentials. */
const discoverPagesAsync = async (
  transport: FacebookPagesTransport,
  accountId: string,
): Promise<readonly FacebookPageDiscovery[]> => {
  const response = await transport.requestAsync({
    accountId,
    method: 'GET',
    path: '/me/accounts',
    query: { fields: DISCOVERY_FIELDS },
  });
  return isSuccessful(response) ? getPages(response.body, accountId) : [];
};

/*** Resolves a page-bound capability matrix and rejects personal Timeline targets by construction. */
const getCapabilityAsync = async (
  transport: FacebookPagesTransport,
  target: SocialTargetRef,
): Promise<SocialProviderCapability | null> => {
  if (!isFacebookPageTarget(target)) return null;
  const page = (await discoverPagesAsync(transport, target.accountId)).find(
    (candidate) => candidate.target.destinationId === target.destinationId,
  );
  if (!page) return null;
  const canPublish = page.tasks.includes('CREATE_CONTENT');
  const canModerate = page.tasks.includes('MODERATE');
  return {
    provider: FACEBOOK_PROVIDER,
    accountType: PAGE_ACCOUNT_TYPE,
    destinationType: PAGE_DESTINATION_TYPE,
    enabled: page.eligible,
    publishingAllowed: canPublish,
    actions: [
      ...(canPublish ? [{ kind: 'publish' as const, requiredScopes: PUBLISH_SCOPES }] : []),
      ...(canModerate
        ? [
            { kind: 'comment' as const, requiredScopes: PAGE_SCOPES },
            { kind: 'reply' as const, requiredScopes: PAGE_SCOPES },
          ]
        : []),
      ...(canPublish ? [{ kind: 'react' as const, requiredScopes: PAGE_SCOPES }] : []),
    ],
    contentTypes: ['text', 'link', 'image', 'video'],
    media: [
      {
        kind: 'image',
        contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
        maxByteLength: 10_000_000,
      },
      { kind: 'video', contentTypes: ['video/mp4'], maxByteLength: 1_000_000_000 },
    ],
    maxTextLength: 63_206,
    maxMediaItems: 10,
  };
};

/*** Reconciles only a receipt that remains exactly bound to the operation, actor, tenant, and Page. */
const reconcileAsync = async (
  receipts: FacebookPagesReceiptPort,
  command: SocialActionCommand,
  authorizationRef: string,
) => {
  const receipt = await receipts.findByOperationAsync({ ...command, authorizationRef });
  return receipt === null ? { state: 'absent' as const } : { state: 'found' as const, receipt };
};

/*** Executes one currently supported Page operation and persists its exact operation receipt. */
const executeAsync = async (
  input: {
    readonly transport: FacebookPagesTransport;
    readonly receipts: FacebookPagesReceiptPort;
  },
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<SocialProviderExecutionDecision> => {
  const capability = await getCapabilityAsync(input.transport, command.target);
  if (!capability?.actions.some(({ kind }) => kind === command.action.kind)) {
    return { state: 'unsupported', diagnostic: { code: 'facebook-page-action-unsupported' } };
  }
  const response = await performActionAsync(input.transport, command, authorizationRef);
  if (!isSuccessful(response)) return mapFailure(response);
  const resourceId = getResourceId(response.body);
  if (!resourceId)
    return { state: 'ambiguous', diagnostic: { code: 'facebook-response-resource-id-missing' } };
  const receipt = createReceipt(command, authorizationRef, resourceId);
  await input.receipts.saveAsync(receipt);
  return { state: 'completed', receipt };
};

/*** Sends Graph requests for only the Page operations represented by the neutral Social action union. */
const performActionAsync = async (
  transport: FacebookPagesTransport,
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<FacebookGraphResponse> => {
  if (command.action.kind === 'publish') return publishAsync(transport, command, authorizationRef);
  if (command.action.kind === 'repost') return { status: 501 };
  if (command.action.kind === 'react' && command.action.reaction !== 'like') return { status: 501 };
  const ownership = await lookupPostAsync(transport, {
    target: command.target,
    authorizationRef,
    postId: command.action.targetId,
  });
  if (!ownership) return { status: 403 };
  const path =
    command.action.kind === 'react'
      ? `/${command.action.targetId}/likes`
      : `/${command.action.targetId}/comments`;
  const form = command.action.kind === 'react' ? undefined : { message: command.action.text };
  return transport.requestAsync({
    accountId: command.target.accountId,
    target: command.target,
    authorizationRef,
    method: 'POST',
    path,
    form,
  });
};

/*** Publishes Page feed, photo, or video content through documented Graph API resources. */
const publishAsync = async (
  transport: FacebookPagesTransport,
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<FacebookGraphResponse> => {
  const { action } = command;
  if (action.kind !== 'publish') return { status: 501 };
  const media = action.media ?? [];
  if (
    media.some(({ kind }) => kind !== media[0]?.kind) ||
    media.filter(({ kind }) => kind === 'video').length > 1
  )
    return { status: 501 };
  const uploaded = await Promise.all(
    media.map((item) =>
      transport.uploadMediaAsync({ ...item, target: command.target, authorizationRef }),
    ),
  );
  if (uploaded.some((response) => !isSuccessful(response)))
    return uploaded.find((response) => !isSuccessful(response)) ?? { status: 500 };
  const uploadedIds = uploaded
    .map((response) => getResourceId(response.body))
    .filter((id): id is string => id !== null);
  if (uploadedIds.length !== media.length) return { status: 502 };
  const path =
    media[0]?.kind === 'video'
      ? `/${command.target.destinationId}/videos`
      : `/${command.target.destinationId}/feed`;
  const form = {
    ...(action.text ? { message: action.text } : {}),
    ...(action.link ? { link: action.link } : {}),
    ...(uploadedIds.length > 0 && media[0]?.kind === 'image'
      ? { attached_media: JSON.stringify(uploadedIds.map((media_fbid) => ({ media_fbid }))) }
      : {}),
  };
  return transport.requestAsync({
    accountId: command.target.accountId,
    target: command.target,
    authorizationRef,
    method: 'POST',
    path,
    form,
  });
};

/*** Looks up Page-owned post metadata and refuses IDs not owned by the explicitly selected Page. */
const lookupPostAsync = async (
  transport: FacebookPagesTransport,
  input: {
    readonly target: SocialTargetRef;
    readonly authorizationRef: string;
    readonly postId: string;
  },
): Promise<{ readonly id: string; readonly url?: string } | null> => {
  if (!isFacebookPageTarget(input.target)) return null;
  const response = await transport.requestAsync({
    accountId: input.target.accountId,
    target: input.target,
    authorizationRef: input.authorizationRef,
    method: 'GET',
    path: `/${input.postId}`,
    query: { fields: 'id,from{id},permalink_url' },
  });
  const body = asFacebookRecord(response.body);
  const from = asFacebookRecord(body?.from);
  return isSuccessful(response) &&
    typeof body?.id === 'string' &&
    from?.id === input.target.destinationId
    ? {
        id: body.id,
        ...(typeof body.permalink_url === 'string' ? { url: body.permalink_url } : {}),
      }
    : null;
};

/*** Parses the limited Page array shape returned by the documented `/me/accounts` endpoint. */
const getPages = (body: unknown, accountId: string): readonly FacebookPageDiscovery[] => {
  const data = asFacebookRecord(body)?.data;
  return Array.isArray(data)
    ? data.flatMap((item) => {
        const page = asFacebookRecord(item);
        const tasks = Array.isArray(page?.tasks)
          ? page.tasks.filter((task): task is string => typeof task === 'string')
          : [];
        return typeof page?.id === 'string' && typeof page.name === 'string'
          ? [
              {
                target: {
                  provider: FACEBOOK_PROVIDER,
                  accountId,
                  accountType: PAGE_ACCOUNT_TYPE,
                  destinationId: page.id,
                  destinationType: PAGE_DESTINATION_TYPE,
                },
                name: page.name,
                tasks,
                eligible: tasks.includes('CREATE_CONTENT') || tasks.includes('MODERATE'),
              },
            ]
          : [];
      })
    : [];
};

/*** Produces a redacted exact-binding receipt after a confirmed Graph mutation. */
const createReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  resourceId: string,
): SocialReceipt => ({
  receiptId: `facebook:${command.operationKey}:${resourceId}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId,
});

/*** Maps Graph HTTP and OAuth failures into the neutral retry-safe execution vocabulary. */
const mapFailure = (response: FacebookGraphResponse): SocialProviderExecutionDecision => {
  const retryAfterSeconds = getRetryAfterSeconds(response.headers);
  if (response.status === 401 || getGraphErrorCode(response.body) === 190)
    return { state: 'expired', diagnostic: { code: 'facebook-token-expired' } };
  if (response.status === 429 || [4, 17, 32, 613].includes(getGraphErrorCode(response.body) ?? -1))
    return {
      state: 'rate-limited',
      diagnostic: {
        code: 'facebook-rate-limited',
        ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      },
    };
  if (response.status === 403)
    return { state: 'denied', diagnostic: { code: 'facebook-access-denied' } };
  if (response.status === 501)
    return { state: 'unsupported', diagnostic: { code: 'facebook-operation-unsupported' } };
  return { state: 'provider-failed', diagnostic: { code: `facebook-http-${response.status}` } };
};

/*** Reads successful Graph mutation IDs without retaining any raw provider response. */
const getResourceId = (body: unknown): string | null => {
  const record = asFacebookRecord(body);
  return typeof record?.id === 'string'
    ? record.id
    : typeof record?.post_id === 'string'
      ? record.post_id
      : null;
};

/*** Reads Graph's OAuth error code without exposing its message, trace, or token details. */
const getGraphErrorCode = (body: unknown): number | undefined => {
  const error = asFacebookRecord(asFacebookRecord(body)?.error);
  return typeof error?.code === 'number' ? error.code : undefined;
};

/*** Converts a Retry-After response header into a bounded integer delay. */
const getRetryAfterSeconds = (
  headers: Readonly<Record<string, string>> | undefined,
): number | undefined => {
  const value = headers?.['retry-after'] ?? headers?.['Retry-After'];
  const seconds = value === undefined ? Number.NaN : Number(value);
  return Number.isInteger(seconds) && seconds >= 0 ? seconds : undefined;
};

/*** Identifies the only Facebook target shape this adapter may operate on. */
const isFacebookPageTarget = (target: SocialTargetRef): boolean =>
  target.provider === FACEBOOK_PROVIDER &&
  target.accountType === PAGE_ACCOUNT_TYPE &&
  target.destinationType === PAGE_DESTINATION_TYPE;

/*** Identifies success without interpreting or surfacing Graph response payloads. */
const isSuccessful = ({ status }: FacebookGraphResponse): boolean => status >= 200 && status < 300;
