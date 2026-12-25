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
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';
import { isEligiblePinterestDestinationAsync } from './isEligiblePinterestDestinationAsync.js';
import {
  getPinterestAnalyticsCapabilitiesAsync,
  retrievePinterestAnalyticsAsync,
  unavailablePinterestAnalyticsAsync,
} from './pinterestAnalytics.js';
import { pinterestOperations } from './pinterestOperations.js';
import { pinterestResponse } from './pinterestResponse.js';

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
  retrieveAsync: (query) =>
    query.window !== undefined && query.authorizationRef !== undefined
      ? retrievePinterestAnalyticsAsync(query, query.authorizationRef, query.window, options)
      : unavailablePinterestAnalyticsAsync(query, options.now()),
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

/*** Reconciles only durable exact operation state; Pinterest Pins never prove receipt ownership. */
const reconcileAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<SocialReconciliationDecision> =>
  pinterestOperations.reconcileAsync(options.operations, command, authorizationRef);

/*** Creates a new Pin or saves an existing Pin after validating exact Board and Section visibility. */
const executeAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  if (!isPinterestTarget(command.target)) return unsupported('pinterest-target-invalid');
  if (options.accessTier !== 'standard')
    return unsupported(
      options.accessTier === 'trial'
        ? 'pinterest-trial-private-publication'
        : 'pinterest-board-ineligible',
    );
  const eligibleDestination = await isEligiblePinterestDestinationAsync(
    command.target,
    authorizationRef,
    options,
  );
  if (!eligibleDestination) return unsupported('pinterest-board-ineligible');
  const request = await createRequestAsync(command, authorizationRef, options);
  if ('decision' in request && request.decision !== undefined) return request.decision;
  return executeWithOperationAsync(command, authorizationRef, request.request, options);
};

/*** Claims a durable operation atomically before the one Pinterest mutation it can authorize. */
const executeWithOperationAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  request: {
    readonly method: 'POST';
    readonly path: string;
    readonly authorizationRef: string;
    readonly body: unknown;
  },
  options: PinterestProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  const claim = await options.operations
    .claimAsync({ state: 'started', command, authorizationRef })
    .catch(() => null);
  if (claim === null)
    return {
      state: 'ambiguous',
      diagnostic: { code: 'pinterest-operation-start-persistence-failed' },
    };
  if (claim.state === 'existing') {
    const reconciliation = await reconcileAsync(command, authorizationRef, options);
    return reconciliation.state === 'found'
      ? { state: 'completed', receipt: reconciliation.receipt }
      : {
          state: 'ambiguous',
          ...(reconciliation.state === 'ambiguous' && reconciliation.diagnostic !== undefined
            ? { diagnostic: reconciliation.diagnostic }
            : {}),
        };
  }
  return executeStartedOperationAsync(command, authorizationRef, request, options);
};

/*** Performs a claimed mutation and persists its authoritative receipt before reporting completion. */
const executeStartedOperationAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  request: {
    readonly method: 'POST';
    readonly path: string;
    readonly authorizationRef: string;
    readonly body: unknown;
  },
  options: PinterestProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  const response = await options.transport.requestAsync(request).catch(() => null);
  if (response === null)
    return { state: 'ambiguous', diagnostic: { code: 'pinterest-request-outcome-unknown' } };
  if (!isSuccess(response)) {
    return pinterestOperations.saveRejectedAsync(
      options.operations,
      command,
      authorizationRef,
      response.status,
      pinterestResponse.failure(response),
    );
  }
  const resourceId = text(record(response.body).id);
  if (resourceId.length === 0)
    return { state: 'ambiguous', diagnostic: { code: 'pinterest-response-resource-id-missing' } };
  const completed = pinterestResponse.createReceipt(
    command,
    authorizationRef,
    response.body,
    options.accessTier,
  );
  try {
    await options.operations.saveAsync({
      state: 'completed',
      command,
      authorizationRef,
      receipt: completed,
    });
    return { state: 'completed', receipt: completed };
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'pinterest-receipt-persistence-failed' } };
  }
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
const unsupported = (code: string): SocialProviderExecutionDecision => ({
  state: 'unsupported',
  diagnostic: { code },
});
const isSuccess = (response: PinterestTransportResponse): boolean =>
  response.status >= 200 && response.status < 300;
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
