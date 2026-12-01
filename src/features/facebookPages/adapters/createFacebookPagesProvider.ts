import type {
  FacebookGraphResponse,
  FacebookPageDiscovery,
  FacebookPagesOperationStore,
  FacebookPagesProvider,
  FacebookPagesTransport,
} from '../../../types/facebookPages.js';
import type {
  SocialActionCommand,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialTargetRef,
} from '../../../types/social.js';
import { asFacebookRecord } from './asFacebookRecord.js';
import { createFacebookPagesAnalyticsAdapter } from './createFacebookPagesAnalyticsAdapter.js';
import { facebookPagesOperations } from './facebookPagesOperations.js';
import { facebookPagesResponse } from './facebookPagesResponse.js';
import { isFacebookPageTarget } from './isFacebookPageTarget.js';

const FACEBOOK_PROVIDER = 'facebook';
const DISCOVERY_FIELDS = 'id,name,tasks';
const PAGE_SCOPES = ['pages_show_list', 'pages_read_engagement'] as const;
const PUBLISH_SCOPES = [...PAGE_SCOPES, 'pages_manage_posts'] as const;

/*** Creates a Facebook Pages-only Graph adapter with host-owned authentication and durable receipts. */
export const createFacebookPagesProvider = (input: {
  readonly transport: FacebookPagesTransport;
  readonly operations: FacebookPagesOperationStore;
}): FacebookPagesProvider => ({
  provider: {
    provider: FACEBOOK_PROVIDER,
    getCapabilityAsync: (target) => getCapabilityAsync(input.transport, target),
    reconcileAsync: (command, authorizationRef) =>
      facebookPagesOperations.reconcileAsync(input.operations, command, authorizationRef),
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
  return facebookPagesResponse.isSuccessful(response) ? getPages(response.body, accountId) : [];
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
    accountType: 'page',
    destinationType: 'page',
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

/*** Executes one currently supported Page operation and persists its exact operation receipt. */
const executeAsync = async (
  input: {
    readonly transport: FacebookPagesTransport;
    readonly operations: FacebookPagesOperationStore;
  },
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<SocialProviderExecutionDecision> => {
  const capability = await getCapabilityAsync(input.transport, command.target);
  if (!capability?.actions.some(({ kind }) => kind === command.action.kind)) {
    return { state: 'unsupported', diagnostic: { code: 'facebook-page-action-unsupported' } };
  }
  return executeWithOperationAsync(input, command, authorizationRef);
};

/*** Starts a durable operation before a Page mutation and blocks an already recorded operation. */
const executeWithOperationAsync = async (
  input: {
    readonly transport: FacebookPagesTransport;
    readonly operations: FacebookPagesOperationStore;
  },
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<SocialProviderExecutionDecision> => {
  const stored = await input.operations.getAsync(command);
  if (stored !== null) {
    const reconciliation = await facebookPagesOperations.reconcileAsync(
      input.operations,
      command,
      authorizationRef,
    );
    return reconciliation.state === 'found'
      ? { state: 'completed', receipt: reconciliation.receipt }
      : {
          state: 'ambiguous',
          ...(reconciliation.state === 'ambiguous' && reconciliation.diagnostic !== undefined
            ? { diagnostic: reconciliation.diagnostic }
            : {}),
        };
  }
  try {
    await input.operations.saveAsync({ state: 'started', command, authorizationRef });
  } catch {
    return {
      state: 'ambiguous',
      diagnostic: { code: 'facebook-operation-start-persistence-failed' },
    };
  }
  return executeStartedOperationAsync(input, command, authorizationRef);
};

/*** Executes an operation that has a durable started record and completes it only after receipt persistence. */
const executeStartedOperationAsync = async (
  input: {
    readonly transport: FacebookPagesTransport;
    readonly operations: FacebookPagesOperationStore;
  },
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<SocialProviderExecutionDecision> => {
  const response = await performActionAsync(input.transport, command, authorizationRef).catch(
    () => null,
  );
  if (response === null) {
    return { state: 'ambiguous', diagnostic: { code: 'facebook-request-outcome-unknown' } };
  }
  if (!facebookPagesResponse.isSuccessful(response)) {
    return facebookPagesOperations.saveRejectedAsync(
      input.operations,
      command,
      authorizationRef,
      response,
      facebookPagesResponse.mapFailure,
    );
  }
  const resourceId = facebookPagesResponse.getResourceId(response.body);
  if (!resourceId)
    return { state: 'ambiguous', diagnostic: { code: 'facebook-response-resource-id-missing' } };
  const receipt = facebookPagesResponse.createReceipt(command, authorizationRef, resourceId);
  try {
    await input.operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
    return { state: 'completed', receipt };
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'facebook-receipt-persistence-failed' } };
  }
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
  if (uploaded.some((response) => !facebookPagesResponse.isSuccessful(response)))
    return (
      uploaded.find((response) => !facebookPagesResponse.isSuccessful(response)) ?? { status: 500 }
    );
  const uploadedIds = uploaded
    .map((response) => facebookPagesResponse.getResourceId(response.body))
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
  return facebookPagesResponse.isSuccessful(response) &&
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
                  accountType: 'page',
                  destinationId: page.id,
                  destinationType: 'page',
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
