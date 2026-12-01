import type { SocialMediaRef, SocialProviderPort, SocialTargetRef } from './social.js';
import type {
  SocialAnalyticsAdapter,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from './socialAnalytics.js';

/*** A host-authenticated Pinterest API v5 request; credentials and OAuth remain host-owned. */
export interface PinterestTransportRequest {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly authorizationRef: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

/*** The redacted provider response returned by the host-owned Pinterest transport. */
export interface PinterestTransportResponse {
  readonly status: number;
  readonly body?: unknown;
  readonly retryAfterSeconds?: number;
}

/*** An authenticated transport supplied by the host rather than an OAuth or SDK implementation. */
export interface PinterestTransport {
  readonly requestAsync: (
    request: PinterestTransportRequest,
  ) => Promise<PinterestTransportResponse>;
}

/*** A host-owned mapping from opaque Social media references to Pinterest-supported media sources. */
export interface PinterestMediaResolverPort {
  readonly resolveAsync: (
    media: SocialMediaRef,
  ) => Promise<
    | { readonly kind: 'image'; readonly url: string }
    | { readonly kind: 'video'; readonly mediaId: string; readonly coverImageUrl: string }
    | { readonly kind: 'unavailable' }
  >;
}

/*** Pinterest access tiers with deliberately conservative public-publication semantics. */
export type PinterestAccessTier = 'trial' | 'standard' | 'unknown';

/*** A Pinterest Board or Board Section returned from the authenticated v5 discovery endpoints. */
export interface PinterestDestination {
  readonly target: SocialTargetRef;
  readonly visibility: 'public' | 'protected' | 'secret' | 'unknown';
  readonly eligibleForPublicPublication: boolean;
}

/*** Options for a Pinterest v5 provider adapter using host-owned authorization and media boundaries. */
export interface PinterestProviderOptions {
  readonly transport: PinterestTransport;
  readonly mediaResolver: PinterestMediaResolverPort;
  readonly accessTier: PinterestAccessTier;
  readonly now: () => string;
}

/*** A Pinterest adapter composes the existing action and analytics ports with provider discovery. */
export interface PinterestProvider extends SocialProviderPort, SocialAnalyticsAdapter {
  readonly discoverDestinationsAsync: (input: {
    readonly accountId: string;
    readonly authorizationRef: string;
  }) => Promise<readonly PinterestDestination[]>;
  readonly retrievePinterestAnalyticsAsync: (input: {
    readonly query: SocialAnalyticsQuery;
    readonly authorizationRef: string;
    readonly window: { readonly startedAt: string; readonly endedAt: string };
  }) => Promise<readonly SocialAnalyticsRetrieval[]>;
}
