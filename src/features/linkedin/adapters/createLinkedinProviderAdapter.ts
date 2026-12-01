import type {
  LinkedinProviderAdapter,
  LinkedinProviderAdapterOptions,
  LinkedinTransportResponse,
} from '../../../types/linkedin.js';
import type {
  SocialAction,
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

const provider = 'linkedin';
const organizationRoles = [
  'ADMINISTRATOR',
  'DIRECT_SPONSORED_CONTENT_POSTER',
  'CONTENT_ADMIN',
] as const;

/*** Create a versioned LinkedIn adapter with host-injected authentication, media bytes, and durable receipts. */
export const createLinkedinProviderAdapter = (
  options: LinkedinProviderAdapterOptions,
): LinkedinProviderAdapter => {
  assertApiVersion(options.apiVersion);

  return {
    provider,
    getCapabilityAsync: async (target) => getCapabilityAsync(target, options),
    reconcileAsync: async (command, authorizationRef) =>
      reconcileAsync(command, authorizationRef, options),
    executeAsync: async (command, authorizationRef) =>
      executeAsync(command, authorizationRef, options),
    getCapabilitiesAsync: async (query) => getAnalyticsCapabilitiesAsync(query, options),
    retrieveAsync: async (query) => retrieveAnalyticsAsync(query, options),
  };
};

/*** Reject malformed version input before a provider request can be assembled. */
const assertApiVersion = (apiVersion: string): void => {
  if (!/^20\d{2}(0[1-9]|1[0-2])$/u.test(apiVersion)) {
    throw new Error('LinkedIn API version must use YYYYMM format.');
  }
};

/*** Return a fail-closed capability matrix and verify the organization role on every organization check. */
const getCapabilityAsync = async (
  target: SocialTargetRef,
  options: LinkedinProviderAdapterOptions,
): Promise<SocialProviderCapability | null> => {
  if (!isMatchingTarget(target, options)) {
    return null;
  }
  const organizationAuthorized =
    options.identity.kind !== 'organization' || (await hasOrganizationRoleAsync(options));
  const enabled = options.access.communityManagement === 'confirmed' && organizationAuthorized;
  const writeScope =
    options.identity.kind === 'member' ? 'w_member_social' : 'w_organization_social';

  return {
    provider,
    accountType: target.accountType,
    destinationType: target.destinationType,
    enabled,
    publishingAllowed: enabled,
    actions: [
      { kind: 'publish', requiredScopes: [writeScope] },
      ...(options.access.commentsAndReactions
        ? [
            { kind: 'comment' as const, requiredScopes: [writeScope] },
            { kind: 'react' as const, requiredScopes: [writeScope] },
          ]
        : []),
    ],
    contentTypes: ['text', 'link', 'image', 'video'],
    media: [
      {
        kind: 'image',
        contentTypes: ['image/jpeg', 'image/png', 'image/gif'],
        maxByteLength: 200_000_000,
      },
      {
        kind: 'video',
        contentTypes: ['video/mp4', 'video/quicktime'],
        maxByteLength: 5_000_000_000,
      },
    ],
    maxMediaItems: 1,
  };
};

/*** Verify an approved organization role through the documented Organization Access Control endpoint. */
const hasOrganizationRoleAsync = async (
  options: LinkedinProviderAdapterOptions,
): Promise<boolean> => {
  if (options.identity.kind !== 'organization') {
    return false;
  }
  const response = await options.transport.requestAsync({
    method: 'GET',
    url: `/rest/organizationAcls?q=roleAssignee&state=APPROVED&count=100`,
    headers: getRestHeaders(options),
  });
  return response.status >= 200 && response.status < 300 && hasEligibleRole(response.body, options);
};

/*** Match only approved role records for the exact member and organization identity supplied by the host. */
const hasEligibleRole = (body: unknown, options: LinkedinProviderAdapterOptions): boolean => {
  const { identity } = options;
  if (identity.kind !== 'organization' || !isRecord(body) || !Array.isArray(body.elements)) {
    return false;
  }
  return body.elements.some(
    (element) =>
      isRecord(element) &&
      element.organization === identity.author &&
      element.roleAssignee === identity.member &&
      element.state === 'APPROVED' &&
      typeof element.role === 'string' &&
      organizationRoles.includes(element.role as (typeof organizationRoles)[number]),
  );
};

/*** Reconcile only durable receipts that prove the operation, tenant, actor, authorization, and target. */
const reconcileAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: LinkedinProviderAdapterOptions,
): Promise<SocialReconciliationDecision> => {
  const receipt = await options.receipts.findAsync({
    operationKey: command.operationKey,
    tenantId: command.tenantId,
    actorId: command.actorId,
    authorizationRef,
  });
  if (receipt === null) {
    return { state: 'absent' };
  }
  return isMatchingReceipt(command, authorizationRef, receipt)
    ? { state: 'found', receipt }
    : { state: 'ambiguous', diagnostic: { code: 'receipt-binding-invalid' } };
};

/*** Execute one eligible LinkedIn operation and persist its exact bound receipt before reporting success. */
const executeAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: LinkedinProviderAdapterOptions,
): Promise<SocialProviderExecutionDecision> => {
  try {
    const result = await executeActionAsync(command, options);
    if ('state' in result) {
      return result;
    }
    const receipt = createReceipt(command, authorizationRef, result.resourceId);
    await options.receipts.saveAsync(receipt);
    return { state: 'completed', receipt };
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'linkedin-request-outcome-unknown' } };
  }
};

/*** Dispatch only the LinkedIn operations whose provider payload is represented by the Social action. */
const executeActionAsync = async (
  command: SocialActionCommand,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
  switch (command.action.kind) {
    case 'publish':
      return publishAsync(command, options);
    case 'comment':
      return commentAsync(command, options);
    case 'react':
      return reactAsync(command, options);
    case 'reply':
    case 'repost':
      return { state: 'unsupported', diagnostic: { code: 'linkedin-action-unavailable' } };
  }
};

/*** Register, upload, and publish a supported single-media, link, or text post using the Posts API. */
const publishAsync = async (
  command: SocialActionCommand,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
  const { action } = command;
  if (action.kind !== 'publish' || !isSupportedPublish(action)) {
    return { state: 'unsupported', diagnostic: { code: 'linkedin-publish-shape-unsupported' } };
  }
  const media = action.media?.[0];
  const mediaUrn = media === undefined ? undefined : await uploadMediaAsync(media, options);
  if (mediaUrn !== undefined && typeof mediaUrn !== 'string') {
    return mediaUrn;
  }
  const response = await options.transport.requestAsync({
    method: 'POST',
    url: '/rest/posts',
    headers: { ...getRestHeaders(options), 'Content-Type': 'application/json' },
    body: createPostPayload(action, options.identity.author, mediaUrn),
  });
  const failure = toFailure(response);
  if (failure !== null) {
    return failure;
  }
  const resourceId = getHeader(response.headers, 'x-restli-id');
  return resourceId === undefined
    ? { state: 'ambiguous', diagnostic: { code: 'linkedin-post-receipt-missing' } }
    : { resourceId };
};

/*** Publish an eligible comment through the documented Social Actions resource. */
const commentAsync = async (
  command: SocialActionCommand,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
  if (command.action.kind !== 'comment' || !options.access.commentsAndReactions) {
    return { state: 'unsupported', diagnostic: { code: 'linkedin-comments-unavailable' } };
  }
  const response = await options.transport.requestAsync({
    method: 'POST',
    url: `/rest/socialActions/${encodeURIComponent(command.action.targetId)}/comments`,
    headers: { ...getRestHeaders(options), 'Content-Type': 'application/json' },
    body: { actor: options.identity.author, message: command.action.text },
  });
  return responseToResource(response);
};

/*** Publish an eligible reaction through the documented Social Actions resource. */
const reactAsync = async (
  command: SocialActionCommand,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
  if (command.action.kind !== 'react' || !options.access.commentsAndReactions) {
    return { state: 'unsupported', diagnostic: { code: 'linkedin-reactions-unavailable' } };
  }
  const response = await options.transport.requestAsync({
    method: 'POST',
    url: `/rest/socialActions/${encodeURIComponent(command.action.targetId)}/likes`,
    headers: { ...getRestHeaders(options), 'Content-Type': 'application/json' },
    body: { actor: options.identity.author, reactionType: command.action.reaction },
  });
  return responseToResource(response);
};

/*** Initialize provider-owned media, require exact owner equality, and upload the source through the supplied transport. */
const uploadMediaAsync = async (
  media: NonNullable<Extract<SocialAction, { readonly kind: 'publish' }>['media']>[number],
  options: LinkedinProviderAdapterOptions,
): Promise<string | SocialProviderExecutionDecision> => {
  const source = await options.mediaSource.loadAsync(media.mediaId);
  if (source.owner !== options.identity.author) {
    return { state: 'denied', diagnostic: { code: 'linkedin-media-owner-mismatch' } };
  }
  const initializeResponse = await options.transport.requestAsync({
    method: 'POST',
    url: `/rest/${media.kind === 'image' ? 'images' : 'videos'}?action=initializeUpload`,
    headers: { ...getRestHeaders(options), 'Content-Type': 'application/json' },
    body: {
      initializeUploadRequest: { owner: options.identity.author, fileSizeBytes: media.byteLength },
    },
  });
  const initializeFailure = toFailure(initializeResponse);
  if (initializeFailure !== null) {
    return initializeFailure;
  }
  return media.kind === 'image'
    ? uploadImageAsync(initializeResponse.body, source.bytes, media.contentType, options)
    : uploadVideoAsync(initializeResponse.body, source.bytes, media.contentType, options);
};

/*** Upload a complete initialized image to its single provider-owned upload URL. */
const uploadImageAsync = async (
  body: unknown,
  bytes: Uint8Array,
  contentType: string,
  options: LinkedinProviderAdapterOptions,
): Promise<string | SocialProviderExecutionDecision> => {
  const initialized = parseImageInitialization(body);
  if (initialized === null) {
    return {
      state: 'provider-failed',
      diagnostic: { code: 'linkedin-image-initialization-invalid' },
    };
  }
  const uploadResponse = await options.transport.requestAsync({
    method: 'PUT',
    url: initialized.uploadUrl,
    headers: { 'Content-Type': contentType },
    body: bytes,
  });
  const uploadFailure = toFailure(uploadResponse);
  return uploadFailure === null ? initialized.mediaUrn : uploadFailure;
};

/*** Upload every initialized video part and finalize the provider upload session with returned ETags. */
const uploadVideoAsync = async (
  body: unknown,
  bytes: Uint8Array,
  contentType: string,
  options: LinkedinProviderAdapterOptions,
): Promise<string | SocialProviderExecutionDecision> => {
  const initialized = parseVideoInitialization(body);
  if (initialized === null) {
    return {
      state: 'provider-failed',
      diagnostic: { code: 'linkedin-video-initialization-invalid' },
    };
  }
  const uploadedPartIds = await uploadVideoPartsAsync(
    initialized.instructions,
    bytes,
    contentType,
    options,
  );
  if ('state' in uploadedPartIds) {
    return uploadedPartIds;
  }
  const finalizeResponse = await options.transport.requestAsync({
    method: 'POST',
    url: '/rest/videos?action=finalizeUpload',
    headers: { ...getRestHeaders(options), 'Content-Type': 'application/json' },
    body: {
      finalizeUploadRequest: {
        video: initialized.mediaUrn,
        uploadToken: initialized.uploadToken,
        uploadedPartIds,
      },
    },
  });
  const finalizeFailure = toFailure(finalizeResponse);
  return finalizeFailure === null ? initialized.mediaUrn : finalizeFailure;
};

/*** Upload documented byte ranges and retain only the required ETag values for finalization. */
const uploadVideoPartsAsync = async (
  instructions: readonly LinkedinVideoUploadInstruction[],
  bytes: Uint8Array,
  contentType: string,
  options: LinkedinProviderAdapterOptions,
): Promise<readonly string[] | SocialProviderExecutionDecision> => {
  const uploadedPartIds: string[] = [];
  for (const instruction of instructions) {
    const response = await options.transport.requestAsync({
      method: 'PUT',
      url: instruction.uploadUrl,
      headers: {
        'Content-Type': contentType,
        'Content-Range': `bytes ${instruction.firstByte}-${instruction.lastByte}/${bytes.byteLength}`,
      },
      body: bytes.slice(instruction.firstByte, instruction.lastByte + 1),
    });
    const failure = toFailure(response);
    const etag = getHeader(response.headers, 'etag');
    if (failure !== null) {
      return failure;
    }
    if (etag === undefined) {
      return { state: 'ambiguous', diagnostic: { code: 'linkedin-video-part-etag-missing' } };
    }
    uploadedPartIds.push(etag.replaceAll('"', ''));
  }
  return uploadedPartIds;
};

/*** Parse the single image upload URL and returned provider image URN. */
const parseImageInitialization = (
  body: unknown,
): { readonly uploadUrl: string; readonly mediaUrn: string } | null => {
  if (!isRecord(body) || !isRecord(body.value)) {
    return null;
  }
  const mediaUrn = body.value.image;
  const { uploadUrl } = body.value;
  return typeof mediaUrn === 'string' && typeof uploadUrl === 'string'
    ? { mediaUrn, uploadUrl }
    : null;
};

interface LinkedinVideoUploadInstruction {
  readonly uploadUrl: string;
  readonly firstByte: number;
  readonly lastByte: number;
}

/*** Parse the multipart video instructions and opaque upload token required by the documented finalize action. */
const parseVideoInitialization = (
  body: unknown,
): {
  readonly mediaUrn: string;
  readonly uploadToken: string;
  readonly instructions: readonly LinkedinVideoUploadInstruction[];
} | null => {
  if (!isRecord(body) || !isRecord(body.value)) {
    return null;
  }
  const { video, uploadToken, uploadInstructions } = body.value;
  if (
    typeof video !== 'string' ||
    typeof uploadToken !== 'string' ||
    !Array.isArray(uploadInstructions)
  ) {
    return null;
  }
  const instructions = uploadInstructions.map(parseVideoUploadInstruction);
  return instructions.every(
    (instruction): instruction is LinkedinVideoUploadInstruction => instruction !== null,
  )
    ? { mediaUrn: video, uploadToken, instructions }
    : null;
};

/*** Validate each provider-supplied byte range before slicing source media bytes for upload. */
const parseVideoUploadInstruction = (value: unknown): LinkedinVideoUploadInstruction | null =>
  isRecord(value) &&
  typeof value.uploadUrl === 'string' &&
  typeof value.firstByte === 'number' &&
  typeof value.lastByte === 'number' &&
  Number.isInteger(value.firstByte) &&
  Number.isInteger(value.lastByte) &&
  value.firstByte >= 0 &&
  value.lastByte >= value.firstByte
    ? { uploadUrl: value.uploadUrl, firstByte: value.firstByte, lastByte: value.lastByte }
    : null;

/*** Build the documented Posts payload without URL scraping or unsupported multiple-content combinations. */
const createPostPayload = (
  action: Extract<SocialAction, { readonly kind: 'publish' }>,
  author: string,
  mediaUrn: string | undefined,
): Record<string, unknown> => ({
  author,
  commentary: action.text,
  visibility: 'PUBLIC',
  distribution: {
    feedDistribution: 'MAIN_FEED',
    targetEntities: [],
    thirdPartyDistributionChannels: [],
  },
  ...(action.link === undefined ? {} : { content: { article: { source: action.link } } }),
  ...(mediaUrn === undefined ? {} : { content: { media: { id: mediaUrn } } }),
});

/*** Reject combinations that the Posts API cannot represent as one deterministic payload. */
const isSupportedPublish = (action: Extract<SocialAction, { readonly kind: 'publish' }>): boolean =>
  !(action.link !== undefined && (action.media?.length ?? 0) > 0) &&
  (action.media?.length ?? 0) <= 1;

/*** Convert a successful engagement response into a receipt resource or fail closed when it has no stable identifier. */
const responseToResource = (
  response: LinkedinTransportResponse,
): { readonly resourceId: string } | SocialProviderExecutionDecision => {
  const failure = toFailure(response);
  if (failure !== null) {
    return failure;
  }
  const resourceId = getHeader(response.headers, 'x-restli-id');
  return resourceId === undefined
    ? { state: 'ambiguous', diagnostic: { code: 'linkedin-resource-receipt-missing' } }
    : { resourceId };
};

/*** Translate provider HTTP status and Retry-After into the public redacted Social execution outcome. */
const toFailure = (response: LinkedinTransportResponse): SocialProviderExecutionDecision | null => {
  if (response.status >= 200 && response.status < 300) {
    return null;
  }
  if (response.status === 401) {
    return { state: 'expired', diagnostic: { code: 'linkedin-authorization-expired' } };
  }
  if (response.status === 403) {
    return { state: 'denied', diagnostic: { code: 'linkedin-access-denied' } };
  }
  if (response.status === 429) {
    return {
      state: 'rate-limited',
      diagnostic: {
        code: 'linkedin-rate-limited',
        retryAfterSeconds: getRetryAfter(response.headers),
      },
    };
  }
  return { state: 'provider-failed', diagnostic: { code: 'linkedin-request-failed' } };
};

/*** Return only required non-secret version and protocol headers; authentication stays inside the injected transport. */
const getRestHeaders = (
  options: LinkedinProviderAdapterOptions,
): Readonly<Record<string, string>> => ({
  'Linkedin-Version': options.apiVersion,
  'X-Restli-Protocol-Version': '2.0.0',
});

/*** Match the exact target to the authenticated account and author destination before any provider request. */
const isMatchingTarget = (
  target: SocialTargetRef,
  options: LinkedinProviderAdapterOptions,
): boolean =>
  target.provider === provider &&
  target.accountId === options.identity.author &&
  target.destinationId === options.identity.author &&
  target.accountType === options.identity.kind &&
  target.destinationType === options.identity.kind;

/*** Build a receipt that preserves every authorization and target identity required by the Social boundary. */
const createReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  resourceId: string,
): SocialReceipt => ({
  receiptId: `linkedin:${resourceId}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId,
});

/*** Confirm a stored receipt cannot be reused across a different operation or exact destination. */
const isMatchingReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  receipt: SocialReceipt,
): boolean =>
  receipt.operationKey === command.operationKey &&
  receipt.tenantId === command.tenantId &&
  receipt.actorId === command.actorId &&
  receipt.authorizationRef === authorizationRef &&
  receipt.target.provider === command.target.provider &&
  receipt.target.accountId === command.target.accountId &&
  receipt.target.accountType === command.target.accountType &&
  receipt.target.destinationId === command.target.destinationId &&
  receipt.target.destinationType === command.target.destinationType;

/*** Return explicit unavailable analytics outcomes because Posts API access never implies reader or insights approval. */
const getAnalyticsCapabilitiesAsync = async (
  query: SocialAnalyticsQuery,
  options: LinkedinProviderAdapterOptions,
): Promise<readonly SocialAnalyticsCapability[]> =>
  query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: { providerMetricId, meaning: providerMetricId, unit: 'provider-defined' },
    availability: options.access.analytics
      ? { kind: 'unavailable', reason: 'provider-unavailable' }
      : {
          kind: 'unavailable',
          reason: 'missing-permission',
          missingScopes: getReadScopes(options),
        },
  }));

/*** Return matching explicit unavailable retrievals rather than assuming restricted LinkedIn reader APIs exist. */
const retrieveAnalyticsAsync = async (
  query: SocialAnalyticsQuery,
  options: LinkedinProviderAdapterOptions,
): Promise<readonly SocialAnalyticsRetrieval[]> =>
  query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: { providerMetricId, meaning: providerMetricId, unit: 'provider-defined' },
    window: { startedAt: '1970-01-01T00:00:00.000Z', endedAt: '1970-01-01T00:00:00.000Z' },
    retrievedAt: '1970-01-01T00:00:00.000Z',
    availability: options.access.analytics
      ? { kind: 'unavailable', reason: 'provider-unavailable' }
      : {
          kind: 'unavailable',
          reason: 'missing-permission',
          missingScopes: getReadScopes(options),
        },
  }));

/*** Derive the separate member or organization reader scope without claiming it has been granted. */
const getReadScopes = (options: LinkedinProviderAdapterOptions): readonly string[] => [
  options.identity.kind === 'member' ? 'r_member_social' : 'r_organization_social',
];

/*** Read an HTTP header without normalizing or retaining any provider response body. */
const getHeader = (
  headers: Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined => headers[name] ?? headers[name.toLowerCase()];

/*** Parse the standard Retry-After seconds form into the public retry diagnostic when valid. */
const getRetryAfter = (
  headers: Readonly<Record<string, string | undefined>>,
): number | undefined => {
  const value = getHeader(headers, 'Retry-After');
  return value !== undefined && /^\d+$/u.test(value) ? Number(value) : undefined;
};

/*** Narrow external JSON values without depending on transport-specific response classes. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;
