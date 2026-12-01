import type {
  InstagramProfessionalAccount,
  InstagramProfessionalOperation,
  InstagramProfessionalProviderOptions,
} from '../../../types/instagramProfessional.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
} from '../../../types/social.js';
import { instagramProfessionalResponse } from './instagramProfessionalResponse.js';

/*** Own the durable Instagram media-container creation and publication lifecycle. */
export const instagramProfessionalPublishing = {
  executeAsync: async (
    options: InstagramProfessionalProviderOptions,
    command: SocialActionCommand,
    authorizationRef: string,
    account: InstagramProfessionalAccount,
    stored: Exclude<
      InstagramProfessionalOperation,
      { readonly state: 'completed' | 'publication-started' }
    > | null,
  ): Promise<SocialProviderExecutionDecision> => {
    const media = command.action.kind === 'publish' ? (command.action.media ?? []) : [];
    const sources = await options.mediaSource.resolveAsync(command, authorizationRef, media);
    if (!hasMatchingHttpsSources(media, sources)) {
      return instagramProfessionalResponse.failed('invalid-media-source');
    }
    const container = await getOrCreateContainerAsync(
      options,
      command,
      authorizationRef,
      account,
      sources,
      stored,
    );
    if ('decision' in container) return container.decision;
    return publishFinishedContainerAsync(options, command, authorizationRef, container.containerId);
  },
} as const;

/*** Publish only after the saved container reaches its documented finished status. */
const publishFinishedContainerAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  containerId: string,
): Promise<SocialProviderExecutionDecision> => {
  const status = await getContainerStatusAsync(options, command, authorizationRef, containerId);
  if (status !== 'FINISHED') {
    return instagramProfessionalResponse.ambiguous(
      instagramProfessionalResponse.containerDiagnostic(status),
    );
  }
  await options.operations.saveAsync({
    state: 'publication-started',
    command,
    authorizationRef,
    containerId,
  });
  const response = await instagramProfessionalResponse.requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.target.accountId}/media_publish`,
    body: { creation_id: containerId },
  });
  const publicationId =
    response.status >= 200 && response.status < 300
      ? instagramProfessionalResponse.getIdentifier(response.body, 'id')
      : null;
  if (publicationId === null) return instagramProfessionalResponse.mapResponse(response);
  const receipt = instagramProfessionalResponse.createReceipt(
    command,
    authorizationRef,
    publicationId,
  );
  try {
    await options.operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
  } catch {
    return instagramProfessionalResponse.ambiguous('receipt-persistence-failed');
  }
  return { state: 'completed', receipt };
};

/*** Create or resume a container while recording every carousel child before the next effect. */
const getOrCreateContainerAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  account: InstagramProfessionalAccount,
  sources: readonly { readonly mediaId: string; readonly url: string }[],
  stored: Exclude<
    InstagramProfessionalOperation,
    { readonly state: 'completed' | 'publication-started' }
  > | null,
): Promise<
  { readonly containerId: string } | { readonly decision: SocialProviderExecutionDecision }
> => {
  if (stored?.state === 'container-created') return { containerId: stored.containerId };
  const childIds = stored?.state === 'creating-children' ? stored.childContainerIds : [];
  const isCarousel = sources.length > 1;
  if (isCarousel && !account.carouselEnabled)
    return { decision: instagramProfessionalResponse.unsupported() };
  const createdChildren = isCarousel
    ? await createCarouselChildrenAsync(options, command, authorizationRef, sources, childIds)
    : [];
  if (createdChildren === null)
    return { decision: instagramProfessionalResponse.failed('container-creation-failed') };
  const body = createContainerBody(command, sources, createdChildren, isCarousel, account);
  if (body === null) return { decision: instagramProfessionalResponse.unsupported() };
  const response = await instagramProfessionalResponse.requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.target.accountId}/media`,
    body,
  });
  const containerId =
    response.status >= 200 && response.status < 300
      ? instagramProfessionalResponse.getIdentifier(response.body, 'id')
      : null;
  if (containerId === null)
    return { decision: instagramProfessionalResponse.mapResponse(response) };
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
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  sources: readonly { readonly mediaId: string; readonly url: string }[],
  existing: readonly string[],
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
    const response = await instagramProfessionalResponse.requestAsync(options, {
      target: command.target,
      authorizationRef,
      method: 'POST',
      path: `/${command.target.accountId}/media`,
      body,
    });
    const childId =
      response.status >= 200 && response.status < 300
        ? instagramProfessionalResponse.getIdentifier(response.body, 'id')
        : null;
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
  const [media] = command.action.media ?? [];
  const [source] = sources;
  if (media === undefined || source === undefined) return null;
  return media.kind === 'image'
    ? { image_url: source.url, ...(caption === undefined ? {} : { caption }) }
    : {
        media_type: 'REELS',
        video_url: source.url,
        share_to_feed: true,
        ...(caption === undefined ? {} : { caption }),
      };
};

/*** Request the documented container status endpoint and return only a redacted lifecycle value. */
const getContainerStatusAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  containerId: string,
): Promise<string> => {
  const response = await instagramProfessionalResponse.requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'GET',
    path: `/${containerId}`,
    query: { fields: 'status_code' },
  });
  return response.status >= 200 && response.status < 300
    ? (instagramProfessionalResponse.getIdentifier(response.body, 'status_code') ?? 'UNKNOWN')
    : 'ERROR';
};

/*** Ensure each opaque media ID resolved to exactly one HTTPS source in the requested order. */
const hasMatchingHttpsSources = (
  media: readonly { readonly mediaId: string }[],
  sources: readonly { readonly mediaId: string; readonly url: string }[],
): boolean =>
  media.length === sources.length &&
  media.every((item, index) => isMatchingHttpsSource(item, sources.at(index)));

/*** Match one requested opaque media ID to its same-position HTTPS provider source. */
const isMatchingHttpsSource = (
  media: { readonly mediaId: string },
  source: { readonly mediaId: string; readonly url: string } | undefined,
): boolean => source?.mediaId === media.mediaId && isHttpsUrl(source.url);

/*** Accept only absolute HTTPS media URLs; media preflight owns all other source validation. */
const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
