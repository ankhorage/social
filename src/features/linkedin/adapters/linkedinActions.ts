import type {
  LinkedinProviderAdapterOptions,
  LinkedinTransportResponse,
} from '../../../types/linkedin.js';
import type {
  SocialAction,
  SocialActionCommand,
  SocialProviderExecutionDecision,
} from '../../../types/social.js';
import { linkedinResponse } from './linkedinResponse.js';

/*** Executes the supported LinkedIn Posts and Social Actions API mutations. */
export const linkedinActions = {
  executeAsync: (
    command: SocialActionCommand,
    options: LinkedinProviderAdapterOptions,
  ): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
    if (command.action.kind === 'publish') return publishAsync(command.action, options);
    if (command.action.kind === 'comment')
      return engagementAsync(
        'comments',
        command.action.targetId,
        { actor: options.identity.author, message: command.action.text },
        options,
      );
    if (command.action.kind === 'react')
      return engagementAsync(
        'likes',
        command.action.targetId,
        { actor: options.identity.author, reactionType: command.action.reaction },
        options,
      );
    return Promise.resolve({
      state: 'unsupported',
      diagnostic: { code: 'linkedin-action-unavailable' },
    });
  },
} as const;

/*** Registers host-owned media when needed, then publishes one supported text, link, image, or video post. */
const publishAsync = async (
  action: Extract<SocialAction, { readonly kind: 'publish' }>,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> => {
  if (
    (action.link !== undefined && (action.media?.length ?? 0) > 0) ||
    (action.media?.length ?? 0) > 1
  )
    return { state: 'unsupported', diagnostic: { code: 'linkedin-publish-shape-unsupported' } };
  const mediaUrn =
    action.media?.[0] === undefined ? undefined : await uploadMediaAsync(action.media[0], options);
  if (typeof mediaUrn !== 'string' && mediaUrn !== undefined) return mediaUrn;
  const response = await options.transport.requestAsync({
    method: 'POST',
    url: '/rest/posts',
    headers: jsonHeaders(options),
    body: {
      author: options.identity.author,
      commentary: action.text,
      visibility: 'PUBLIC',
      distribution: {
        feedDistribution: 'MAIN_FEED',
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      ...(action.link === undefined ? {} : { content: { article: { source: action.link } } }),
      ...(mediaUrn === undefined ? {} : { content: { media: { id: mediaUrn } } }),
    },
  });
  return resource(response);
};

/*** Enforces Community Management access before engagement writes. */
const engagementAsync = async (
  kind: 'comments' | 'likes',
  targetId: string,
  body: unknown,
  options: LinkedinProviderAdapterOptions,
): Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision> =>
  options.access.commentsAndReactions
    ? resource(
        await options.transport.requestAsync({
          method: 'POST',
          url: `/rest/socialActions/${encodeURIComponent(targetId)}/${kind}`,
          headers: jsonHeaders(options),
          body,
        }),
      )
    : { state: 'unsupported', diagnostic: { code: `linkedin-${kind}-unavailable` } };

/*** Initializes and uploads one provider-owned image or video through the injected authenticated transport. */
const uploadMediaAsync = async (
  media: NonNullable<Extract<SocialAction, { readonly kind: 'publish' }>['media']>[number],
  options: LinkedinProviderAdapterOptions,
): Promise<string | SocialProviderExecutionDecision> => {
  const source = await options.mediaSource.loadAsync(media.mediaId);
  if (source.owner !== options.identity.author)
    return { state: 'denied', diagnostic: { code: 'linkedin-media-owner-mismatch' } };
  const response = await options.transport.requestAsync({
    method: 'POST',
    url: `/rest/${media.kind === 'image' ? 'images' : 'videos'}?action=initializeUpload`,
    headers: jsonHeaders(options),
    body: {
      initializeUploadRequest: { owner: options.identity.author, fileSizeBytes: media.byteLength },
    },
  });
  const failure = linkedinResponse.toFailure(response);
  if (failure !== null) return failure;
  const initialization = getMediaInitialization(response.body, media.kind);
  if (initialization === null)
    return {
      state: 'provider-failed',
      diagnostic: { code: 'linkedin-media-initialization-invalid' },
    };
  const upload = await options.transport.requestAsync({
    method: 'PUT',
    url: initialization.uploadUrl,
    headers: { 'Content-Type': media.contentType },
    body: source.bytes,
  });
  return linkedinResponse.toFailure(upload) ?? initialization.mediaUrn;
};

/*** Narrows a provider media initialization response to the exact selected media kind. */
const getMediaInitialization = (
  body: unknown,
  kind: 'image' | 'video',
): { readonly mediaUrn: string; readonly uploadUrl: string } | null => {
  if (
    typeof body !== 'object' ||
    body === null ||
    !('value' in body) ||
    typeof body.value !== 'object' ||
    body.value === null ||
    !('uploadUrl' in body.value)
  )
    return null;
  const mediaUrn =
    kind === 'image' && 'image' in body.value
      ? body.value.image
      : kind === 'video' && 'video' in body.value
        ? body.value.video
        : undefined;
  return typeof mediaUrn === 'string' && typeof body.value.uploadUrl === 'string'
    ? { mediaUrn, uploadUrl: body.value.uploadUrl }
    : null;
};

/*** Converts a successful response into a stable provider resource identifier. */
const resource = (
  response: LinkedinTransportResponse,
): { readonly resourceId: string } | SocialProviderExecutionDecision => {
  const failure = linkedinResponse.toFailure(response);
  const resourceId = linkedinResponse.getHeader(response.headers, 'x-restli-id');
  return (
    failure ??
    (resourceId === undefined
      ? { state: 'ambiguous', diagnostic: { code: 'linkedin-resource-receipt-missing' } }
      : { resourceId })
  );
};

/*** Builds required non-secret version and protocol headers. */
const jsonHeaders = (
  options: LinkedinProviderAdapterOptions,
): Readonly<Record<string, string>> => ({
  'Linkedin-Version': options.apiVersion,
  'X-Restli-Protocol-Version': '2.0.0',
  'Content-Type': 'application/json',
});
