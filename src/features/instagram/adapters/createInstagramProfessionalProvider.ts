import type {
  InstagramProfessionalAccount,
  InstagramProfessionalModerationCommand,
  InstagramProfessionalOperation,
  InstagramProfessionalProvider,
  InstagramProfessionalProviderOptions,
  InstagramProfessionalRequest,
  InstagramProfessionalResponse,
} from '../../../types/instagramProfessional.js';
import type {
  SocialActionCommand,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';
import type {
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from '../../../types/socialAnalytics.js';

const imageMaximumBytes = 8 * 1024 * 1024;
const reelMaximumBytes = 1024 * 1024 * 1024;
const maximumCaptionLength = 2200;
const maximumCarouselItems = 10;

/*** Create an Instagram Professional adapter using only trusted host-owned authorization and transport ports. */
export const createInstagramProfessionalProvider = (
  options: InstagramProfessionalProviderOptions,
): InstagramProfessionalProvider => ({
  provider: 'instagram',
  getCapabilityAsync: async (target) => {
    const account = await options.account.getAccountAsync(target);
    return isEligibleTarget(target, account) ? createCapability(account) : null;
  },
  reconcileAsync: async (command, authorizationRef) =>
    reconcileAsync(command, authorizationRef, options),
  executeAsync: async (command, authorizationRef) =>
    executeAsync(command, authorizationRef, options),
  moderateCommentAsync: async (command, authorizationRef) =>
    moderateCommentAsync(command, authorizationRef, options),
  getCapabilitiesAsync: async (query) => getAnalyticsCapabilitiesAsync(query, options),
  retrieveAsync: async (query) => retrieveAnalyticsAsync(query, options),
});

/*** Return an existing receipt or block a retry while a known container is unfinished or publication is uncertain. */
const reconcileAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: InstagramProfessionalProviderOptions,
): Promise<SocialReconciliationDecision> => {
  const operation = await options.operations.getAsync(command);
  if (operation === null || !isMatchingOperation(command, authorizationRef, operation)) {
    return operation === null ? { state: 'absent' } : ambiguous('operation-binding-invalid');
  }
  if (operation.state === 'completed') {
    return { state: 'found', receipt: operation.receipt };
  }
  if (
    operation.state === 'publication-started' ||
    operation.state === 'creating-children' ||
    operation.state === 'comment-started'
  ) {
    return ambiguous(
      operation.state === 'comment-started'
        ? 'comment-outcome-unknown'
        : operation.state === 'publication-started'
          ? 'publication-outcome-unknown'
          : 'container-creation-pending',
    );
  }
  const status = await getContainerStatusAsync(
    command.target,
    authorizationRef,
    operation.containerId,
    options,
  );
  return status === 'FINISHED' ? { state: 'absent' } : ambiguous(containerDiagnostic(status));
};

/*** Create or resume a documented media container flow without retrying an uncertain publication. */
const executeAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: InstagramProfessionalProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  const account = await options.account.getAccountAsync(command.target);
  if (
    !isEligibleTarget(command.target, account) ||
    !isSupportedAction(command, account) ||
    !hasEligibleMedia(command, account)
  ) {
    return unsupported();
  }
  const stored = await options.operations.getAsync(command);
  if (stored !== null && !isMatchingOperation(command, authorizationRef, stored)) {
    return failed('operation-binding-invalid');
  }
  if (stored?.state === 'completed') {
    return { state: 'completed', receipt: stored.receipt };
  }
  if (stored?.state === 'publication-started') {
    return ambiguous('publication-outcome-unknown');
  }
  if (stored?.state === 'comment-started' && command.action.kind === 'publish') {
    return ambiguous('operation-kind-invalid');
  }
  if (command.action.kind === 'publish') {
    return executePublishAsync(command, authorizationRef, account, stored, options);
  }
  return executeCommentAsync(command, authorizationRef, stored, options);
};

/*** Create a single, Reel, or eligible carousel container and publish it after a finished status. */
const executePublishAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  account: InstagramProfessionalAccount,
  stored: Exclude<
    InstagramProfessionalOperation,
    { readonly state: 'completed' | 'publication-started' }
  > | null,
  options: InstagramProfessionalProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  const media = command.action.kind === 'publish' ? (command.action.media ?? []) : [];
  const sources = await options.mediaSource.resolveAsync(command, authorizationRef, media);
  if (!hasMatchingHttpsSources(media, sources)) {
    return failed('invalid-media-source');
  }
  const container = await getOrCreateContainerAsync(
    command,
    authorizationRef,
    account,
    sources,
    stored,
    options,
  );
  if ('decision' in container) {
    return container.decision;
  }
  const status = await getContainerStatusAsync(
    command.target,
    authorizationRef,
    container.containerId,
    options,
  );
  if (status !== 'FINISHED') {
    return ambiguous(containerDiagnostic(status));
  }
  await options.operations.saveAsync({
    state: 'publication-started',
    command,
    authorizationRef,
    containerId: container.containerId,
  });
  const response = await requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.target.accountId}/media_publish`,
    body: { creation_id: container.containerId },
  });
  const publicationId =
    response.status >= 200 && response.status < 300 ? getIdentifier(response.body, 'id') : null;
  if (publicationId === null) {
    return mapResponse(response);
  }
  const receipt = createReceipt(command, authorizationRef, publicationId);
  try {
    await options.operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
  } catch {
    return ambiguous('receipt-persistence-failed');
  }
  return { state: 'completed', receipt };
};

/*** Create one documented comment or reply; unsupported reactions and reposts never reach Instagram. */
const executeCommentAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  stored: InstagramProfessionalOperation | null,
  options: InstagramProfessionalProviderOptions,
): Promise<SocialProviderExecutionDecision> => {
  if (command.action.kind !== 'comment' && command.action.kind !== 'reply') {
    return unsupported();
  }
  const claim = await claimCommentAsync(command, authorizationRef, stored, options);
  if ('decision' in claim) return claim.decision;
  const suffix = command.action.kind === 'reply' ? '/replies' : '/comments';
  const response = await requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.action.targetId}${suffix}`,
    body: { message: command.action.text },
  });
  const commentId =
    response.status >= 200 && response.status < 300 ? getIdentifier(response.body, 'id') : null;
  if (commentId === null) {
    return mapResponse(response);
  }
  const receipt = createReceipt(command, authorizationRef, commentId);
  try {
    await options.operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
  } catch {
    return ambiguous('receipt-persistence-failed');
  }
  return { state: 'completed', receipt };
};

/*** Atomically retain the exact comment operation before its first provider mutation. */
const claimCommentAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  stored: InstagramProfessionalOperation | null,
  options: InstagramProfessionalProviderOptions,
): Promise<{ readonly decision: SocialProviderExecutionDecision } | { readonly claimed: true }> => {
  if (stored !== null)
    return { decision: storedCommentDecision(command, authorizationRef, stored) };
  try {
    const existing = await options.operations.claimAsync({
      state: 'comment-started',
      command,
      authorizationRef,
    });
    return existing === null
      ? { claimed: true }
      : { decision: storedCommentDecision(command, authorizationRef, existing) };
  } catch {
    return { decision: ambiguous('comment-operation-start-persistence-failed') };
  }
};

/*** Refuse a second comment mutation unless the retained operation proves its exact completed receipt. */
const storedCommentDecision = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: InstagramProfessionalOperation,
): SocialProviderExecutionDecision =>
  !isMatchingOperation(command, authorizationRef, operation)
    ? failed('operation-binding-invalid')
    : operation.state === 'completed'
      ? { state: 'completed', receipt: operation.receipt }
      : ambiguous('comment-outcome-unknown');

/*** Perform only documented hide or delete moderation through the same trusted binding boundary. */
const moderateCommentAsync = async (
  command: InstagramProfessionalModerationCommand,
  authorizationRef: string,
  options: InstagramProfessionalProviderOptions,
): Promise<{
  readonly receipt?: SocialReceipt;
  readonly diagnostic?: { readonly code: string };
}> => {
  const account = await options.account.getAccountAsync(command.target);
  if (
    !isEligibleTarget(command.target, account) ||
    !account.commentsEnabled ||
    !hasText(command.commentId)
  ) {
    return { diagnostic: { code: 'unsupported-moderation' } };
  }
  const response = await requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: command.action === 'delete' ? 'DELETE' : 'POST',
    path: `/${command.commentId}`,
    body: command.action === 'hide' ? { hide: true } : undefined,
  });
  if (response.status < 200 || response.status >= 300) {
    return { diagnostic: { code: diagnosticCode(response) } };
  }
  return {
    receipt: {
      receiptId: `instagram:moderation:${command.commentId}:${command.action}`,
      operationKey: command.operationKey,
      tenantId: command.tenantId,
      actorId: command.actorId,
      authorizationRef,
      target: command.target,
      resourceId: command.commentId,
    },
  };
};

/*** Create the provider capability matrix for one eligible professional account and its exact login mode. */
const createCapability = (account: InstagramProfessionalAccount): SocialProviderCapability => ({
  provider: 'instagram',
  accountType: account.accountType,
  destinationType: 'instagram-account',
  enabled: true,
  publishingAllowed: true,
  actions: [
    { kind: 'publish', requiredScopes: publishingScopes(account) },
    ...(account.commentsEnabled
      ? [
          { kind: 'comment' as const, requiredScopes: commentScopes(account) },
          { kind: 'reply' as const, requiredScopes: commentScopes(account) },
        ]
      : []),
  ],
  contentTypes: ['image', 'video', ...(account.carouselEnabled ? ['carousel' as const] : [])],
  media: [
    { kind: 'image', contentTypes: ['image/jpeg', 'image/png'], maxByteLength: imageMaximumBytes },
    {
      kind: 'video',
      contentTypes: ['video/mp4', 'video/quicktime'],
      maxByteLength: reelMaximumBytes,
    },
  ],
  maxTextLength: maximumCaptionLength,
  maxMediaItems: account.carouselEnabled ? maximumCarouselItems : 1,
});

/*** Create or resume container creation while recording every carousel child before the next effect. */
const getOrCreateContainerAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  account: InstagramProfessionalAccount,
  sources: readonly { readonly mediaId: string; readonly url: string }[],
  stored: Exclude<
    InstagramProfessionalOperation,
    { readonly state: 'completed' | 'publication-started' }
  > | null,
  options: InstagramProfessionalProviderOptions,
): Promise<
  { readonly containerId: string } | { readonly decision: SocialProviderExecutionDecision }
> => {
  if (stored?.state === 'container-created') return { containerId: stored.containerId };
  const childIds = stored?.state === 'creating-children' ? stored.childContainerIds : [];
  const isCarousel = sources.length > 1;
  if (isCarousel && !account.carouselEnabled) return { decision: unsupported() };
  const createdChildren = isCarousel
    ? await createCarouselChildrenAsync(command, authorizationRef, sources, childIds, options)
    : [];
  if (createdChildren === null) return { decision: failed('container-creation-failed') };
  const body = createContainerBody(command, sources, createdChildren, isCarousel, account);
  if (body === null) return { decision: unsupported() };
  const response = await requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.target.accountId}/media`,
    body,
  });
  const containerId =
    response.status >= 200 && response.status < 300 ? getIdentifier(response.body, 'id') : null;
  if (containerId === null) return { decision: mapResponse(response) };
  await options.operations.saveAsync({
    state: 'container-created',
    command,
    authorizationRef,
    containerId,
  });
  return { containerId };
};

/*** Persist each carousel child container ID so a recovery never recreates a completed child. */
const createCarouselChildrenAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  sources: readonly { readonly mediaId: string; readonly url: string }[],
  existing: readonly string[],
  options: InstagramProfessionalProviderOptions,
): Promise<readonly string[] | null> => {
  const remaining = sources.slice(existing.length);
  const result = [...existing];
  for (const source of remaining) {
    const media =
      command.action.kind === 'publish' ? command.action.media?.[result.length] : undefined;
    if (media === undefined) return null;
    const body: Readonly<Record<string, string | boolean>> =
      media.kind === 'image'
        ? { image_url: source.url, is_carousel_item: true }
        : { video_url: source.url, media_type: 'VIDEO', is_carousel_item: true };
    const response = await requestAsync(options, {
      target: command.target,
      authorizationRef,
      method: 'POST',
      path: `/${command.target.accountId}/media`,
      body,
    });
    const childId =
      response.status >= 200 && response.status < 300 ? getIdentifier(response.body, 'id') : null;
    if (childId === null) return null;
    result.push(childId);
    await options.operations.saveAsync({
      state: 'creating-children',
      command,
      authorizationRef,
      childContainerIds: result,
    });
  }
  return result;
};

/*** Produce the official container payload without accepting unsupported text-only or mixed carousel media. */
const createContainerBody = (
  command: SocialActionCommand,
  sources: readonly { readonly mediaId: string; readonly url: string }[],
  childIds: readonly string[],
  isCarousel: boolean,
  account: InstagramProfessionalAccount,
): Readonly<Record<string, string | boolean>> | null => {
  if (command.action.kind !== 'publish' || sources.length === 0) return null;
  const caption = command.action.text;
  if (isCarousel) {
    const media = command.action.media ?? [];
    if (media.some((item) => item.kind === 'video') && !account.carouselVideoEnabled) return null;
    return {
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      ...(caption === undefined ? {} : { caption }),
    };
  }
  const media = command.action.media?.[0];
  const source = sources[0];
  if (media === undefined || source === undefined) return null;
  if (media.kind === 'image')
    return { image_url: source.url, ...(caption === undefined ? {} : { caption }) };
  return {
    media_type: 'REELS',
    video_url: source.url,
    share_to_feed: true,
    ...(caption === undefined ? {} : { caption }),
  };
};

/*** Request the documented container status endpoint and return only a redacted lifecycle value. */
const getContainerStatusAsync = async (
  target: SocialTargetRef,
  authorizationRef: string,
  containerId: string,
  options: InstagramProfessionalProviderOptions,
): Promise<string> => {
  const response = await requestAsync(options, {
    target,
    authorizationRef,
    method: 'GET',
    path: `/${containerId}`,
    query: { fields: 'status_code' },
  });
  return response.status >= 200 && response.status < 300
    ? (getIdentifier(response.body, 'status_code') ?? 'UNKNOWN')
    : 'ERROR';
};

/*** Retrieve provider-native insight availability only for eligible accounts and requested metrics. */
const getAnalyticsCapabilitiesAsync = async (
  query: SocialAnalyticsQuery,
  options: InstagramProfessionalProviderOptions,
): Promise<readonly SocialAnalyticsCapability[]> => {
  const target = analyticsTarget(query);
  const account = await options.account.getAccountAsync(target);
  return query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: { providerMetricId, meaning: providerMetricId, unit: 'count' as const },
    availability:
      isEligibleTarget(target, account) && account.insightsEnabled
        ? { kind: 'supported' as const }
        : { kind: 'unsupported' as const },
  }));
};

/*** Read documented account or media insight metrics through the host-authenticated transport. */
const retrieveAnalyticsAsync = async (
  query: SocialAnalyticsQuery,
  options: InstagramProfessionalProviderOptions,
): Promise<readonly SocialAnalyticsRetrieval[]> => {
  const target = analyticsTarget(query);
  const account = await options.account.getAccountAsync(target);
  if (!isEligibleTarget(target, account) || !account.insightsEnabled)
    return query.providerMetricIds.map((providerMetricId) =>
      unavailableMetric(query, providerMetricId, 'missing-permission'),
    );
  const endpoint = query.provenance.contentId ?? query.provenance.accountId;
  const response = await requestAsync(options, {
    target,
    method: 'GET',
    path: `/${endpoint}/insights`,
    query: { metric: query.providerMetricIds.join(',') },
  });
  if (response.status < 200 || response.status >= 300)
    return query.providerMetricIds.map((providerMetricId) =>
      unavailableMetric(
        query,
        providerMetricId,
        response.status === 429 ? 'provider-unavailable' : 'missing-permission',
      ),
    );
  return query.providerMetricIds.map((providerMetricId) =>
    unavailableMetric(query, providerMetricId, 'not-ready'),
  );
};

/*** Preserve the Social target shape when analytics deliberately contains no actor or credential data. */
const analyticsTarget = (query: SocialAnalyticsQuery): SocialTargetRef => ({
  provider: 'instagram',
  accountId: query.provenance.accountId,
  accountType: 'business',
  destinationId: query.provenance.targetId,
  destinationType: 'instagram-account',
});

/*** Return a stable unavailable analytics response rather than exposing provider response bodies. */
const unavailableMetric = (
  query: SocialAnalyticsQuery,
  providerMetricId: string,
  reason: 'missing-permission' | 'provider-unavailable' | 'not-ready',
): SocialAnalyticsRetrieval => ({
  provenance: query.provenance,
  metric: { providerMetricId, meaning: providerMetricId, unit: 'count' },
  window: { startedAt: '', endedAt: '' },
  retrievedAt: '',
  availability: { kind: 'unavailable', reason },
});

/*** Invoke the injected transport without ever handling tokens, OAuth grants, or base URLs. */
const requestAsync = (
  options: InstagramProfessionalProviderOptions,
  request: InstagramProfessionalRequest,
): Promise<InstagramProfessionalResponse> => options.transport.requestAsync(request);

/*** Validate the professional account and exact Instagram destination binding, including Facebook Login's Page requirement. */
const isEligibleTarget = (
  target: SocialTargetRef,
  account: InstagramProfessionalAccount | null,
): account is InstagramProfessionalAccount =>
  account !== null &&
  target.provider === 'instagram' &&
  (target.accountType === 'business' || target.accountType === 'creator') &&
  target.accountType === account.accountType &&
  target.destinationType === 'instagram-account' &&
  target.accountId === account.instagramAccountId &&
  target.destinationId === account.instagramAccountId &&
  (account.authorizationMode === 'instagram-login' || hasText(account.linkedFacebookPageId ?? ''));

/*** Restrict the adapter to Instagram publishing and supported comment operations. */
const isSupportedAction = (
  command: SocialActionCommand,
  account: InstagramProfessionalAccount,
): boolean =>
  command.action.kind === 'publish'
    ? (command.action.media?.length ?? 0) > 0
    : (command.action.kind === 'comment' || command.action.kind === 'reply') &&
      account.commentsEnabled;

/*** Enforce documented image, Reel, carousel-count, and carousel-video eligibility before transport use. */
const hasEligibleMedia = (
  command: SocialActionCommand,
  account: InstagramProfessionalAccount,
): boolean => {
  if (command.action.kind !== 'publish') return true;
  const media = command.action.media ?? [];
  return (
    media.length > 0 &&
    media.length <= maximumCarouselItems &&
    (media.length === 1 || account.carouselEnabled) &&
    media.every((item) =>
      item.kind === 'image'
        ? (item.contentType === 'image/jpeg' || item.contentType === 'image/png') &&
          item.byteLength <= imageMaximumBytes
        : (item.contentType === 'video/mp4' || item.contentType === 'video/quicktime') &&
          item.byteLength <= reelMaximumBytes &&
          (media.length === 1 || account.carouselVideoEnabled),
    )
  );
};

/*** Ensure a stored stage cannot be reused across tenant, actor, target, operation, or authorization boundaries. */
const isMatchingOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: InstagramProfessionalOperation,
): boolean =>
  operation.authorizationRef === authorizationRef &&
  operation.command.operationKey === command.operationKey &&
  operation.command.tenantId === command.tenantId &&
  operation.command.actorId === command.actorId &&
  isSameTarget(operation.command.target, command.target);

/*** Ensure each opaque media ID resolved to exactly one HTTPS source in the requested order. */
const hasMatchingHttpsSources = (
  media: readonly { readonly mediaId: string }[],
  sources: readonly { readonly mediaId: string; readonly url: string }[],
): boolean =>
  media.length === sources.length &&
  media.every(
    (item, index) =>
      item.mediaId === sources[index]?.mediaId && isHttpsUrl(sources[index]?.url ?? ''),
  );

/*** Build an exact operation-bound receipt after a provider returns a stable resource identifier. */
const createReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  resourceId: string,
): SocialReceipt => ({
  receiptId: `instagram:${resourceId}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId,
});

/*** Translate provider HTTP outcomes to Social's typed, redacted failure vocabulary. */
const mapResponse = (response: InstagramProfessionalResponse): SocialProviderExecutionDecision =>
  response.status === 401
    ? { state: 'expired', diagnostic: { code: diagnosticCode(response) } }
    : response.status === 403
      ? { state: 'denied', diagnostic: { code: diagnosticCode(response) } }
      : response.status === 429
        ? {
            state: 'rate-limited',
            diagnostic: { code: diagnosticCode(response), retryAfterSeconds: retryAfter(response) },
          }
        : failed(diagnosticCode(response));

/*** Map a stored or remote uncertainty to a retry-safe, no-second-effect decision. */
const ambiguous = (
  code: string,
): { readonly state: 'ambiguous'; readonly diagnostic: { readonly code: string } } => ({
  state: 'ambiguous',
  diagnostic: { code },
});

/*** Map a redacted provider failure without returning response text, credentials, or raw errors. */
const failed = (
  code: string,
): { readonly state: 'provider-failed'; readonly diagnostic: { readonly code: string } } => ({
  state: 'provider-failed',
  diagnostic: { code },
});

/*** Return the standard unsupported result without invoking an unapproved provider endpoint. */
const unsupported = (): { readonly state: 'unsupported' } => ({ state: 'unsupported' });

/*** Convert a container lifecycle value to a stable diagnostic code. */
const containerDiagnostic = (status: string): string => `container-${status.toLowerCase()}`;

/*** Extract one string field from an opaque provider JSON response. */
const getIdentifier = (body: unknown, key: string): string | null =>
  typeof body === 'object' &&
  body !== null &&
  key in body &&
  typeof body[key as keyof typeof body] === 'string' &&
  hasText(body[key as keyof typeof body])
    ? body[key as keyof typeof body]
    : null;

/*** Construct a redacted provider code from the HTTP status only. */
const diagnosticCode = (response: InstagramProfessionalResponse): string =>
  `instagram-http-${response.status}`;

/*** Respect a numeric Retry-After response header when Meta provides one. */
const retryAfter = (response: InstagramProfessionalResponse): number | undefined => {
  const value = response.headers?.['retry-after'];
  return value === undefined || !/^\d+$/.test(value) ? undefined : Number(value);
};

/*** Compare every target component before accepting a persisted operation stage. */
const isSameTarget = (left: SocialTargetRef, right: SocialTargetRef): boolean =>
  left.provider === right.provider &&
  left.accountId === right.accountId &&
  left.accountType === right.accountType &&
  left.destinationId === right.destinationId &&
  left.destinationType === right.destinationType;

/*** Accept only non-blank textual identifiers and values. */
const hasText = (value: string): boolean => value.trim().length > 0;

/*** Accept only absolute HTTPS media URLs; media preflight owns all other source validation. */
const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/*** Return the documented scopes for the selected, non-interchangeable login mode. */
const publishingScopes = (account: InstagramProfessionalAccount): readonly string[] =>
  account.authorizationMode === 'instagram-login'
    ? ['instagram_business_basic', 'instagram_business_content_publishing']
    : ['instagram_basic', 'instagram_content_publish', 'pages_show_list'];

/*** Return comment scopes for the selected, non-interchangeable login mode. */
const commentScopes = (account: InstagramProfessionalAccount): readonly string[] =>
  account.authorizationMode === 'instagram-login'
    ? ['instagram_business_basic', 'instagram_business_manage_comments']
    : ['instagram_basic', 'instagram_manage_comments'];
