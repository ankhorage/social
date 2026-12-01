import type { SocialProviderPort, SocialReceipt, SocialTargetRef } from './social.js';
import type { SocialAnalyticsAdapter } from './socialAnalytics.js';

/*** A host-owned authenticated Graph API boundary. It never exposes a token to Social. */
export interface FacebookPagesTransport {
  readonly requestAsync: (request: FacebookGraphRequest) => Promise<FacebookGraphResponse>;
  readonly uploadMediaAsync: (input: FacebookPagesMediaUpload) => Promise<FacebookGraphResponse>;
}

/*** A Graph request whose account binding is resolved only by the trusted host transport. */
export interface FacebookGraphRequest {
  readonly accountId: string;
  readonly target?: SocialTargetRef;
  readonly authorizationRef?: string;
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly form?: Readonly<Record<string, string>>;
}

/*** A redacted Graph response available to a provider adapter. */
export interface FacebookGraphResponse {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

/*** An opaque media handoff performed by the host's authenticated media transport. */
export interface FacebookPagesMediaUpload {
  readonly target: SocialTargetRef;
  readonly authorizationRef: string;
  readonly mediaId: string;
  readonly kind: 'image' | 'video';
  readonly contentType: string;
}

/*** Durable provider receipt persistence, deliberately outside Social's neutral dispatch layer. */
export interface FacebookPagesReceiptPort {
  readonly findByOperationAsync: (input: {
    readonly operationKey: string;
    readonly tenantId: string;
    readonly actorId: string;
    readonly target: SocialTargetRef;
    readonly authorizationRef: string;
  }) => Promise<SocialReceipt | null>;
  readonly saveAsync: (receipt: SocialReceipt) => Promise<void>;
}

/*** One discovered Facebook Page and its current task eligibility. */
export interface FacebookPageDiscovery {
  readonly target: SocialTargetRef;
  readonly name: string;
  readonly tasks: readonly string[];
  readonly eligible: boolean;
}

/*** The public Facebook Pages provider bundle. */
export interface FacebookPagesProvider {
  readonly provider: SocialProviderPort;
  readonly analytics: SocialAnalyticsAdapter;
  readonly discoverPagesAsync: (accountId: string) => Promise<readonly FacebookPageDiscovery[]>;
  readonly lookupPostAsync: (input: {
    readonly target: SocialTargetRef;
    readonly authorizationRef: string;
    readonly postId: string;
  }) => Promise<{ readonly id: string; readonly url?: string } | null>;
}
