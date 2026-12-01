import type {
  SocialActionCommand,
  SocialDiagnostic,
  SocialMediaRef,
  SocialProviderPort,
  SocialReceipt,
  SocialTargetRef,
} from './social.js';
import type { SocialAnalyticsAdapter } from './socialAnalytics.js';

/*** The two separate official grants supported by the Instagram Professional API. */
export type InstagramProfessionalAuthorizationMode = 'instagram-login' | 'facebook-login';

/*** Provider-verified account facts supplied by the host-owned authorization boundary. */
export interface InstagramProfessionalAccount {
  readonly authorizationMode: InstagramProfessionalAuthorizationMode;
  readonly accountType: 'business' | 'creator';
  readonly instagramAccountId: string;
  readonly linkedFacebookPageId?: string;
  readonly carouselEnabled: boolean;
  readonly carouselVideoEnabled: boolean;
  readonly commentsEnabled: boolean;
  readonly insightsEnabled: boolean;
}

/*** Resolve the professional account binding without exposing credentials to Social. */
export interface InstagramProfessionalAccountPort {
  readonly getAccountAsync: (
    target: SocialTargetRef,
  ) => Promise<InstagramProfessionalAccount | null>;
}

/*** A resolved, HTTPS-only media source that the host has authorized for one operation. */
export interface InstagramProfessionalMediaSource {
  readonly mediaId: string;
  readonly url: string;
}

/*** Resolve opaque Social media IDs to provider-acceptable sources without uploading media. */
export interface InstagramProfessionalMediaSourcePort {
  readonly resolveAsync: (
    command: SocialActionCommand,
    authorizationRef: string,
    media: readonly SocialMediaRef[],
  ) => Promise<readonly InstagramProfessionalMediaSource[]>;
}

/*** One redacted request sent through the host's authenticated Instagram transport. */
export interface InstagramProfessionalRequest {
  readonly target: SocialTargetRef;
  readonly authorizationRef?: string;
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: Readonly<Record<string, string | boolean>>;
}

/*** The minimal provider response surface required by the adapter. */
export interface InstagramProfessionalResponse {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string | undefined>>;
  readonly body?: unknown;
}

/*** An injected authenticated transport; it owns credentials, base hosts, and network I/O. */
export interface InstagramProfessionalTransport {
  readonly requestAsync: (
    request: InstagramProfessionalRequest,
  ) => Promise<InstagramProfessionalResponse>;
}

/*** A durable adapter-owned operation stage used to prevent duplicate provider effects. */
export type InstagramProfessionalOperation =
  | {
      readonly state: 'comment-started';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
    }
  | {
      readonly state: 'creating-children';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
      readonly childContainerIds: readonly string[];
    }
  | {
      readonly state: 'container-created' | 'publication-started';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
      readonly containerId: string;
    }
  | {
      readonly state: 'completed';
      readonly command: SocialActionCommand;
      readonly authorizationRef: string;
      readonly receipt: SocialReceipt;
    };

/*** Persist and retrieve adapter operation stages using the complete Social command identity. */
export interface InstagramProfessionalOperationStore {
  readonly getAsync: (
    command: SocialActionCommand,
  ) => Promise<InstagramProfessionalOperation | null>;
  readonly saveAsync: (operation: InstagramProfessionalOperation) => Promise<void>;
  readonly claimAsync: (
    operation: InstagramProfessionalOperation,
  ) => Promise<InstagramProfessionalOperation | null>;
}

/*** A moderation command intentionally limited to documented Instagram comment actions. */
export interface InstagramProfessionalModerationCommand {
  readonly operationKey: string;
  readonly tenantId: string;
  readonly actorId: string;
  readonly target: SocialTargetRef;
  readonly commentId: string;
  readonly action: 'hide' | 'delete';
}

/*** The public Instagram adapter combines Social execution with its eligible analytics reader. */
export interface InstagramProfessionalProvider extends SocialAnalyticsAdapter {
  readonly provider: 'instagram';
  readonly getCapabilityAsync: SocialProviderPort['getCapabilityAsync'];
  readonly reconcileAsync: SocialProviderPort['reconcileAsync'];
  readonly executeAsync: SocialProviderPort['executeAsync'];
  readonly moderateCommentAsync: (
    command: InstagramProfessionalModerationCommand,
    authorizationRef: string,
  ) => Promise<{ readonly receipt?: SocialReceipt; readonly diagnostic?: SocialDiagnostic }>;
}

/*** Dependencies deliberately supplied by the trusted host that composes the provider adapter. */
export interface InstagramProfessionalProviderOptions {
  readonly account: InstagramProfessionalAccountPort;
  readonly mediaSource: InstagramProfessionalMediaSourcePort;
  readonly operations: InstagramProfessionalOperationStore;
  readonly transport: InstagramProfessionalTransport;
}
