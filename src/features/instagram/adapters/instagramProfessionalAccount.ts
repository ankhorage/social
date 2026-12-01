import type {
  InstagramProfessionalAccount,
  InstagramProfessionalProviderOptions,
} from '../../../types/instagramProfessional.js';
import type {
  SocialActionCommand,
  SocialProviderCapability,
  SocialTargetRef,
} from '../../../types/social.js';

const imageMaximumBytes = 8 * 1024 * 1024;
const reelMaximumBytes = 1024 * 1024 * 1024;
const maximumCaptionLength = 2200;
const maximumCarouselItems = 10;

/*** Own Instagram account eligibility, capability declaration, and media preflight policy. */
export const instagramProfessionalAccount = {
  getCapabilityAsync: async (
    options: InstagramProfessionalProviderOptions,
    target: SocialTargetRef,
  ): Promise<SocialProviderCapability | null> => {
    const account = await options.account.getAccountAsync(target);
    return isEligibleTarget(target, account) ? createCapability(account) : null;
  },
  isEligibleTarget: (
    target: SocialTargetRef,
    account: InstagramProfessionalAccount | null,
  ): account is InstagramProfessionalAccount => isEligibleTarget(target, account),
  isSupportedAction: (
    command: SocialActionCommand,
    account: InstagramProfessionalAccount,
  ): boolean => isSupportedAction(command, account),
  hasEligibleMedia: (
    command: SocialActionCommand,
    account: InstagramProfessionalAccount,
  ): boolean => hasEligibleMedia(command, account),
} as const;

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

/*** Accept only non-blank textual identifiers and values. */
const hasText = (value: string): boolean => value.trim().length > 0;
