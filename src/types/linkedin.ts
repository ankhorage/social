import type { SocialProviderPort, SocialReceipt } from './social.js';
import type { SocialAnalyticsAdapter } from './socialAnalytics.js';

/*** A transport authenticated by the host; it never accepts or exposes OAuth tokens. */
export interface LinkedinAuthenticatedTransport {
  readonly requestAsync: (request: LinkedinTransportRequest) => Promise<LinkedinTransportResponse>;
}

/*** One versioned REST or upload request issued through the authenticated host transport. */
export interface LinkedinTransportRequest {
  readonly method: 'GET' | 'POST' | 'PUT';
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

/*** The redacted portion of a LinkedIn REST response needed by this adapter. */
export interface LinkedinTransportResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body?: unknown;
}

/*** The media boundary supplies bytes only after it has validated the opaque Social media reference. */
export interface LinkedinMediaSource {
  readonly loadAsync: (
    mediaId: string,
  ) => Promise<{ readonly owner: string; readonly bytes: Uint8Array }>;
}

/*** Durable provider-owned receipt storage, keyed and validated by the exact Social operation. */
export interface LinkedinReceiptStore {
  readonly findAsync: (input: {
    readonly operationKey: string;
    readonly tenantId: string;
    readonly actorId: string;
    readonly authorizationRef: string;
  }) => Promise<SocialReceipt | null>;
  readonly saveAsync: (receipt: SocialReceipt) => Promise<void>;
}

/*** Approved LinkedIn product access known by the host at execution time. */
export interface LinkedinAccess {
  readonly communityManagement: 'confirmed' | 'unconfirmed';
  readonly commentsAndReactions: boolean;
  readonly analytics: boolean;
}

/*** A LinkedIn account identity whose authenticated authorization is injected by the host transport. */
export type LinkedinIdentity =
  | { readonly kind: 'member'; readonly author: `urn:li:person:${string}` }
  | {
      readonly kind: 'organization';
      readonly author: `urn:li:organization:${string}`;
      readonly member: `urn:li:person:${string}`;
    };

/*** Construction input for the LinkedIn Posts, media, engagement, and restricted-read adapter. */
export interface LinkedinProviderAdapterOptions {
  readonly apiVersion: string;
  readonly identity: LinkedinIdentity;
  readonly access: LinkedinAccess;
  readonly transport: LinkedinAuthenticatedTransport;
  readonly mediaSource: LinkedinMediaSource;
  readonly receipts: LinkedinReceiptStore;
}

/*** A provider adapter that also exposes explicit unavailable outcomes for LinkedIn analytics reads. */
export type LinkedinProviderAdapter = SocialProviderPort & SocialAnalyticsAdapter;
