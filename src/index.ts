/*** Provider-neutral social action dispatch, independent from OAuth and Flow orchestration. */
export { executeSocialActionAsync } from './features/actions/application/executeSocialActionAsync.js';
export { areSocialAnalyticsObservationsComparable } from './features/analytics/domain/areSocialAnalyticsObservationsComparable.js';
export { getSocialAnalyticsCapabilitiesAsync } from './features/analytics/domain/getSocialAnalyticsCapabilitiesAsync.js';
export { retrieveSocialAnalyticsAsync } from './features/analytics/domain/retrieveSocialAnalyticsAsync.js';
export { createFacebookPagesProvider } from './features/facebookPages/adapters/createFacebookPagesProvider.js';
export { createInstagramProfessionalProvider } from './features/instagram/adapters/createInstagramProfessionalProvider.js';
export { createLinkedinProviderAdapter } from './features/linkedin/adapters/createLinkedinProviderAdapter.js';
export { createPinterestProvider } from './features/pinterest/adapters/createPinterestProvider.js';
export type {
  FacebookGraphRequest,
  FacebookGraphResponse,
  FacebookPageDiscovery,
  FacebookPagesMediaUpload,
  FacebookPagesOperation,
  FacebookPagesOperationStore,
  FacebookPagesProvider,
  FacebookPagesTransport,
} from './types/facebookPages.js';
export type {
  PinterestAccessTier,
  PinterestDestination,
  PinterestMediaResolverPort,
  PinterestOperation,
  PinterestOperationClaim,
  PinterestOperationStore,
  PinterestProvider,
  PinterestProviderOptions,
  PinterestTransport,
  PinterestTransportRequest,
  PinterestTransportResponse,
} from './types/pinterest.js';
export type {
  InstagramProfessionalAccount,
  InstagramProfessionalAccountPort,
  InstagramProfessionalAuthorizationMode,
  InstagramProfessionalMediaSource,
  InstagramProfessionalMediaSourcePort,
  InstagramProfessionalModerationCommand,
  InstagramProfessionalOperation,
  InstagramProfessionalOperationStore,
  InstagramProfessionalProvider,
  InstagramProfessionalProviderOptions,
  InstagramProfessionalRequest,
  InstagramProfessionalResponse,
  InstagramProfessionalTransport,
} from './types/instagramProfessional.js';
export type {
  LinkedinAccess,
  LinkedinAuthenticatedTransport,
  LinkedinIdentity,
  LinkedinMediaSource,
  LinkedinOperation,
  LinkedinOperationStore,
  LinkedinProviderAdapter,
  LinkedinProviderAdapterOptions,
  LinkedinTransportRequest,
  LinkedinTransportResponse,
} from './types/linkedin.js';
export type {
  SocialAction,
  SocialActionCapability,
  SocialActionCommand,
  SocialAuthorizationDecision,
  SocialAuthorizationPort,
  SocialContentType,
  SocialDiagnostic,
  SocialExecutionDecision,
  SocialMediaCapability,
  SocialMediaPreflightPort,
  SocialMediaRef,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialProviderPort,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from './types/social.js';
export type {
  SocialAnalyticsAdapter,
  SocialAnalyticsAvailability,
  SocialAnalyticsCapability,
  SocialAnalyticsFreshness,
  SocialAnalyticsMetricDefinition,
  SocialAnalyticsObservation,
  SocialAnalyticsProvenance,
  SocialAnalyticsProvider,
  SocialAnalyticsQuery,
  SocialAnalyticsReadInput,
  SocialAnalyticsRetrieval,
  SocialAnalyticsUnit,
  SocialAnalyticsWindow,
} from './types/socialAnalytics.js';
