import type {
  SocialActionCommand,
  SocialMediaRef,
  SocialProviderPort,
  SocialReceipt,
  SocialTargetRef,
} from './social.js';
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

/*** A durable Pinterest operation whose exact trusted identity prevents receipt cross-contamination. */
export type PinterestOperation =
  | {
      readonly state: 'started';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
    }
  | {
      readonly state: 'rejected';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
    }
  | {
      readonly state: 'completed';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
      readonly receipt: SocialReceipt;
    };

/*** The result of atomically claiming an exact Pinterest operation identity. */
export type PinterestOperationClaim =
  | { readonly state: 'claimed' }
  | { readonly state: 'existing'; readonly operation: PinterestOperation };

/*** Persists exact Pinterest operation state before any write and receipt state after known outcomes. */
export interface PinterestOperationStore {
  readonly getAsync: (command: SocialActionCommand) => Promise<PinterestOperation | null>;
  readonly claimAsync: (
    operation: Extract<PinterestOperation, { readonly state: 'started' }>,
  ) => Promise<PinterestOperationClaim>;
  readonly saveAsync: (operation: PinterestOperation) => Promise<void>;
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
  readonly operations: PinterestOperationStore;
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
