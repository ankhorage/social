import type {
  PinterestDestination,
  PinterestProvider,
  PinterestProviderOptions,
  PinterestTransportResponse,
} from '../../../types/pinterest.js';
import type {
  SocialActionCommand,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';
import {
  getPinterestAnalyticsCapabilitiesAsync,
  retrievePinterestAnalyticsAsync,
  unavailablePinterestAnalyticsAsync,
} from './pinterestAnalytics.js';

/*** Creates a Pinterest API v5 adapter without implementing OAuth, durable storage, or media upload. */
export const createPinterestProvider = (options: PinterestProviderOptions): PinterestProvider => ({
  provider: 'pinterest',
  getCapabilityAsync: (target) => getCapability(target, options.accessTier),
  reconcileAsync: async (command, authorizationRef) =>
    reconcileAsync(command, authorizationRef, options),
  executeAsync: async (command, authorizationRef) =>
    executeAsync(command, authorizationRef, options),
  discoverDestinationsAsync: async ({ accountId, authorizationRef }) =>
    discoverDestinationsAsync(accountId, authorizationRef, options),
  getCapabilitiesAsync: getPinterestAnalyticsCapabilitiesAsync,
  retrieveAsync: (query) => unavailablePinterestAnalyticsAsync(query, options.now()),
  retrievePinterestAnalyticsAsync: async ({ query, authorizationRef, window }) =>
    retrievePinterestAnalyticsAsync(query, authorizationRef, window, options),
});

/*** Declares the only Pinterest actions Social can map to documented v5 operations. */
const getCapability = (
  target: SocialTargetRef,
  accessTier: PinterestProviderOptions['accessTier'],
): Promise<SocialProviderCapability | null> =>
  Promise.resolve(
    isPinterestTarget(target)
      ? {
          provider: 'pinterest',
          accountType: 'pinterest-user',
          destinationType: target.destinationType,
          enabled: accessTier !== 'unknown',
          publishingAllowed: accessTier !== 'unknown',
          actions: [
            { kind: 'publish', requiredScopes: ['boards:read', 'pins:write'] },
            { kind: 'repost', requiredScopes: ['boards:read', 'pins:write', 'pins:read'] },
          ],
          contentTypes: ['text', 'image', 'video', 'link'],
          media: [
            { kind: 'image', contentTypes: ['image/jpeg', 'image/png'], maxByteLength: 32_000_000 },
            { kind: 'video', contentTypes: ['video/mp4'], maxByteLength: 2_000_000_000 },
          ],
          maxMediaItems: 1,
        }
      : null,
  );

/*** Lists Boards and their Sections using only the currently authenticated Pinterest account. */
const discoverDestinationsAsync = async (
  accountId: string,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<readonly PinterestDestination[]> => {
  const boards = await options.transport.requestAsync({
    method: 'GET',
    path: '/v5/boards',
    authorizationRef,
  });
  if (!isSuccess(boards)) return [];
  const records = getData(boards.body);
  const boardDestinations = records.map((board) => toBoardDestination(board, accountId));
  const sectionDestinations = await Promise.all(
    boardDestinations.map(async (board) => {
      const sections = await options.transport.requestAsync({
        method: 'GET',
        path: `/v5/boards/${board.target.destinationId}/sections`,
        authorizationRef,
      });
      return isSuccess(sections)
        ? getData(sections.body).map((section) => toSectionDestination(board, section))
        : [];
    }),
  );
  return [...boardDestinations, ...sectionDestinations.flat()];
};

/*** Reconciles only a provider-visible operation key; unknown writes remain explicitly ambiguous. */
const reconcileAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<SocialReconciliationDecision> => {
  const response = await options.transport.requestAsync({
    method: 'GET',
    path: '/v5/pins',
    authorizationRef,
    query: { board_id: getBoardId(command.target), 'metadata.operation_key': command.operationKey },
  });
  if (response.status === 429) return { state: 'ambiguous', diagnostic: rateLimit(response) };
  if (!isSuccess(response))
    return { state: 'ambiguous', diagnostic: { code: 'pinterest-reconciliation-unavailable' } };
  const [pin] = getData(response.body);
  return pin === undefined
    ? { state: 'absent' }
    : { state: 'found', receipt: receipt(command, authorizationRef, pin, options.accessTier) };
};

/*** Creates a new Pin or saves an existing Pin after validating exact Board and Section visibility. */
const executeAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  if (!isPinterestTarget(command.target)) return unsupported('pinterest-target-invalid');
  const board = await options.transport.requestAsync({
    method: 'GET',
    path: `/v5/boards/${getBoardId(command.target)}`,
    authorizationRef,
  });
  if (!isSuccess(board) || !isPublicBoard(board.body) || options.accessTier !== 'standard')
    return unsupported(
      options.accessTier === 'trial'
        ? 'pinterest-trial-private-publication'
        : 'pinterest-board-ineligible',
    );
  const request = await createRequestAsync(command, authorizationRef, options);
  if ('decision' in request && request.decision !== undefined) return request.decision;
  const response = await options.transport.requestAsync(request.request);
  return response.status === 429
    ? { state: 'rate-limited', diagnostic: rateLimit(response) }
    : response.status === 401
      ? { state: 'expired', diagnostic: { code: 'pinterest-authorization-expired' } }
      : response.status >= 500
        ? { state: 'ambiguous', diagnostic: { code: 'pinterest-write-ambiguous' } }
        : isSuccess(response)
          ? {
              state: 'completed',
              receipt: receipt(command, authorizationRef, response.body, options.accessTier),
            }
          : { state: 'provider-failed', diagnostic: { code: 'pinterest-write-rejected' } };
};

/*** Maps opaque preflighted media into the exact Pinterest v5 create-Pin payload. */
const createRequestAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: PinterestProviderOptions,
) => {
  if (command.action.kind === 'repost')
    return {
      request: {
        method: 'POST' as const,
        path: `/v5/pins/${command.action.targetId}/save`,
        authorizationRef,
        body: destinationBody(command.target),
      },
    };
  if (command.action.kind !== 'publish' || command.action.media?.length !== 1)
    return { decision: unsupported('pinterest-single-media-pin-required') };
  const [mediaReference] = command.action.media;
  if (mediaReference === undefined)
    return { decision: unsupported('pinterest-single-media-pin-required') };
  const media = await options.mediaResolver.resolveAsync(mediaReference);
  if (media.kind === 'unavailable') return { decision: unsupported('pinterest-media-unavailable') };
  return {
    request: {
      method: 'POST' as const,
      path: '/v5/pins',
      authorizationRef,
      body: {
        ...destinationBody(command.target),
        title: command.action.title,
        description: command.action.text,
        link: command.action.link,
        media_source:
          media.kind === 'image'
            ? { source_type: 'image_url', url: media.url }
            : {
                source_type: 'video_id',
                media_id: media.mediaId,
                cover_image_url: media.coverImageUrl,
              },
        metadata: { operation_key: command.operationKey },
      },
    },
  };
};

const isPinterestTarget = (target: SocialTargetRef): boolean =>
  target.provider === 'pinterest' &&
  target.accountType === 'pinterest-user' &&
  (target.destinationType === 'board' || target.destinationType === 'board-section') &&
  getBoardId(target).length > 0;
const getBoardId = (target: SocialTargetRef): string =>
  target.destinationType === 'board'
    ? target.destinationId
    : (target.destinationId.split('/')[0] ?? '');
const getSectionId = (target: SocialTargetRef): string | undefined =>
  target.destinationType === 'board-section' ? target.destinationId.split('/')[1] : undefined;
const destinationBody = (target: SocialTargetRef): Record<string, string> => {
  const sectionId = getSectionId(target);
  return {
    board_id: getBoardId(target),
    ...(sectionId === undefined ? {} : { board_section_id: sectionId }),
  };
};
const toBoardDestination = (
  board: Record<string, unknown>,
  accountId: string,
): PinterestDestination => ({
  target: {
    provider: 'pinterest',
    accountId,
    accountType: 'pinterest-user',
    destinationId: text(board.id),
    destinationType: 'board',
  },
  visibility: visibility(board.privacy),
  eligibleForPublicPublication: visibility(board.privacy) === 'public',
});
const toSectionDestination = (
  board: PinterestDestination,
  section: Record<string, unknown>,
): PinterestDestination => ({
  ...board,
  target: {
    ...board.target,
    destinationId: `${board.target.destinationId}/${text(section.id)}`,
    destinationType: 'board-section',
  },
});
const receipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  pin: unknown,
  accessTier: PinterestProviderOptions['accessTier'],
): SocialReceipt => ({
  receiptId: text(record(pin).id),
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId: text(record(pin).id),
  ...(accessTier === 'standard' && text(record(pin).link).length > 0
    ? { resourceUrl: text(record(pin).link) }
    : {}),
});
const unsupported = (code: string): SocialProviderExecutionDecision => ({
  state: 'unsupported',
  diagnostic: { code },
});
const rateLimit = (response: PinterestTransportResponse) => ({
  code: 'pinterest-rate-limited',
  ...(response.retryAfterSeconds === undefined
    ? {}
    : { retryAfterSeconds: response.retryAfterSeconds }),
});
const isSuccess = (response: PinterestTransportResponse): boolean =>
  response.status >= 200 && response.status < 300;
const isPublicBoard = (body: unknown): boolean => visibility(record(body).privacy) === 'public';
const visibility = (value: unknown): PinterestDestination['visibility'] =>
  value === 'public' || value === 'protected' || value === 'secret' ? value : 'unknown';
const getData = (body: unknown): readonly Record<string, unknown>[] => {
  const { items } = record(body);
  return Array.isArray(items)
    ? items.filter(
        (value): value is Record<string, unknown> => typeof value === 'object' && value !== null,
      )
    : [];
};
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
