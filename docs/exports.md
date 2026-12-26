# Public API

## areSocialAnalyticsObservationsComparable

Kind: `value`
Module: `src/features/analytics/domain/areSocialAnalyticsObservationsComparable.ts`
Source: `src/features/analytics/domain/areSocialAnalyticsObservationsComparable.ts:4:14`

Determines whether two observations have the same tenant-scoped source, provider-native metric definition, and measurement window.

### Signatures

- `(left: SocialAnalyticsObservation, right: SocialAnalyticsObservation) => boolean`
  - left: `SocialAnalyticsObservation`
  - right: `SocialAnalyticsObservation`
  - returns: `boolean`

## createFacebookPagesProvider

Kind: `value`
Module: `src/features/facebookPages/adapters/createFacebookPagesProvider.ts`
Source: `src/features/facebookPages/adapters/createFacebookPagesProvider.ts:26:14`

Creates a Facebook Pages-only Graph adapter with host-owned authentication and durable receipts.

### Signatures

- `(input: { readonly transport: FacebookPagesTransport; readonly operations: FacebookPagesOperationStore; }) => FacebookPagesProvider`
  - input: `{ readonly transport: FacebookPagesTransport; readonly operations: FacebookPagesOperationStore; }`
  - returns: `FacebookPagesProvider`

## createInstagramProfessionalProvider

Kind: `value`
Module: `src/features/instagram/adapters/createInstagramProfessionalProvider.ts`
Source: `src/features/instagram/adapters/createInstagramProfessionalProvider.ts:10:14`

Create an Instagram Professional adapter using only trusted host-owned authorization and transport ports.

### Signatures

- `(options: InstagramProfessionalProviderOptions) => InstagramProfessionalProvider`
  - options: `InstagramProfessionalProviderOptions`
  - returns: `InstagramProfessionalProvider`

## createLinkedinProviderAdapter

Kind: `value`
Module: `src/features/linkedin/adapters/createLinkedinProviderAdapter.ts`
Source: `src/features/linkedin/adapters/createLinkedinProviderAdapter.ts:17:14`

Creates a versioned LinkedIn adapter with host-owned authentication and durable operations.

### Signatures

- `(options: LinkedinProviderAdapterOptions) => LinkedinProviderAdapter`
  - options: `LinkedinProviderAdapterOptions`
  - returns: `LinkedinProviderAdapter`

## createPinterestProvider

Kind: `value`
Module: `src/features/pinterest/adapters/createPinterestProvider.ts`
Source: `src/features/pinterest/adapters/createPinterestProvider.ts:24:14`

Creates a Pinterest API v5 adapter without implementing OAuth, durable storage, or media upload.

### Signatures

- `(options: PinterestProviderOptions) => PinterestProvider`
  - options: `PinterestProviderOptions`
  - returns: `PinterestProvider`

## executeSocialActionAsync

Kind: `value`
Module: `src/features/actions/application/executeSocialActionAsync.ts`
Source: `src/features/actions/application/executeSocialActionAsync.ts:18:14`

Preflight, authorize, reconcile, and execute one provider-neutral social effect.

### Signatures

- `(command: SocialActionCommand, authorization: SocialAuthorizationPort, mediaPreflight: SocialMediaPreflightPort, provider: SocialProviderPort) => Promise<SocialExecutionDecision>`
  - authorization: `SocialAuthorizationPort`
  - command: `SocialActionCommand`
  - mediaPreflight: `SocialMediaPreflightPort`
  - provider: `SocialProviderPort`
  - returns: `Promise<SocialExecutionDecision>`

## FacebookGraphRequest

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:16:1`

A Graph request whose account binding is resolved only by the trusted host transport.

### Members

| Name             | Kind     | Type                                            | Required | Description |
| ---------------- | -------- | ----------------------------------------------- | -------- | ----------- |
| accountId        | property | `string`                                        | yes      |             |
| authorizationRef | property | `string \| undefined`                           | no       |             |
| form             | property | `Readonly<Record<string, string>> \| undefined` | no       |             |
| method           | property | `"GET" \| "POST"`                               | yes      |             |
| path             | property | `string`                                        | yes      |             |
| query            | property | `Readonly<Record<string, string>> \| undefined` | no       |             |
| target           | property | `SocialTargetRef \| undefined`                  | no       |             |

## FacebookGraphResponse

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:27:1`

A redacted Graph response available to a provider adapter.

### Members

| Name    | Kind     | Type                                            | Required | Description |
| ------- | -------- | ----------------------------------------------- | -------- | ----------- |
| body    | property | `unknown`                                       | no       |             |
| headers | property | `Readonly<Record<string, string>> \| undefined` | no       |             |
| status  | property | `number`                                        | yes      |             |

## FacebookPageDiscovery

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:68:1`

One discovered Facebook Page and its current task eligibility.

### Members

| Name     | Kind     | Type                | Required | Description |
| -------- | -------- | ------------------- | -------- | ----------- |
| eligible | property | `boolean`           | yes      |             |
| name     | property | `string`            | yes      |             |
| target   | property | `SocialTargetRef`   | yes      |             |
| tasks    | property | `readonly string[]` | yes      |             |

## FacebookPagesMediaUpload

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:34:1`

An opaque media handoff performed by the host's authenticated media transport.

### Members

| Name             | Kind     | Type                 | Required | Description |
| ---------------- | -------- | -------------------- | -------- | ----------- |
| authorizationRef | property | `string`             | yes      |             |
| contentType      | property | `string`             | yes      |             |
| kind             | property | `"image" \| "video"` | yes      |             |
| mediaId          | property | `string`             | yes      |             |
| target           | property | `SocialTargetRef`    | yes      |             |

## FacebookPagesOperation

Kind: `unknown`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:43:1`

A durable Facebook operation record that prevents a missing receipt from authorizing another effect.

## FacebookPagesOperationStore

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:62:1`

Stores exact Facebook operation state at the provider boundary before an external effect begins.

### Members

| Name      | Kind     | Type                                                                        | Required | Description |
| --------- | -------- | --------------------------------------------------------------------------- | -------- | ----------- |
| getAsync  | property | `(command: SocialActionCommand) => Promise<FacebookPagesOperation \| null>` | yes      |             |
| saveAsync | property | `(operation: FacebookPagesOperation) => Promise<void>`                      | yes      |             |

## FacebookPagesProvider

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:76:1`

The public Facebook Pages provider bundle.

### Members

| Name               | Kind     | Type                                                                                                                                                                             | Required | Description |
| ------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| analytics          | property | `SocialAnalyticsAdapter`                                                                                                                                                         | yes      |             |
| discoverPagesAsync | property | `(accountId: string) => Promise<readonly FacebookPageDiscovery[]>`                                                                                                               | yes      |             |
| lookupPostAsync    | property | `(input: { readonly target: SocialTargetRef; readonly authorizationRef: string; readonly postId: string; }) => Promise<{ readonly id: string; readonly url?: string; } \| null>` | yes      |             |
| provider           | property | `SocialProviderPort`                                                                                                                                                             | yes      |             |

## FacebookPagesTransport

Kind: `type`
Module: `src/types/facebookPages.ts`
Source: `src/types/facebookPages.ts:10:1`

A host-owned authenticated Graph API boundary. It never exposes a token to Social.

### Members

| Name             | Kind     | Type                                                                  | Required | Description |
| ---------------- | -------- | --------------------------------------------------------------------- | -------- | ----------- |
| requestAsync     | property | `(request: FacebookGraphRequest) => Promise<FacebookGraphResponse>`   | yes      |             |
| uploadMediaAsync | property | `(input: FacebookPagesMediaUpload) => Promise<FacebookGraphResponse>` | yes      |             |

## getSocialAnalyticsCapabilitiesAsync

Kind: `value`
Module: `src/features/analytics/domain/getSocialAnalyticsCapabilitiesAsync.ts`
Source: `src/features/analytics/domain/getSocialAnalyticsCapabilitiesAsync.ts:7:14`

Gets the provider-native metric capabilities for a tenant-scoped source.

### Signatures

- `(input: { adapter: { getCapabilitiesAsync: (query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>; }; query: SocialAnalyticsQuery; }) => Promise<readonly SocialAnalyticsCapability[]>`
  - input: `{ adapter: { getCapabilitiesAsync: (query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>; }; query: SocialAnalyticsQuery; }`
  - returns: `Promise<readonly SocialAnalyticsCapability[]>`

## InstagramProfessionalAccount

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:15:1`

Provider-verified account facts supplied by the host-owned authorization boundary.

### Members

| Name                 | Kind     | Type                                     | Required | Description |
| -------------------- | -------- | ---------------------------------------- | -------- | ----------- |
| accountType          | property | `"business" \| "creator"`                | yes      |             |
| authorizationMode    | property | `InstagramProfessionalAuthorizationMode` | yes      |             |
| carouselEnabled      | property | `boolean`                                | yes      |             |
| carouselVideoEnabled | property | `boolean`                                | yes      |             |
| commentsEnabled      | property | `boolean`                                | yes      |             |
| insightsEnabled      | property | `boolean`                                | yes      |             |
| instagramAccountId   | property | `string`                                 | yes      |             |
| linkedFacebookPageId | property | `string \| undefined`                    | no       |             |

## InstagramProfessionalAccountPort

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:27:1`

Resolve the professional account binding without exposing credentials to Social.

### Members

| Name            | Kind     | Type                                                                         | Required | Description |
| --------------- | -------- | ---------------------------------------------------------------------------- | -------- | ----------- |
| getAccountAsync | property | `(target: SocialTargetRef) => Promise<InstagramProfessionalAccount \| null>` | yes      |             |

## InstagramProfessionalAuthorizationMode

Kind: `unknown`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:12:1`

The two separate official grants supported by the Instagram Professional API.

## InstagramProfessionalMediaSource

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:34:1`

A resolved, HTTPS-only media source that the host has authorized for one operation.

### Members

| Name    | Kind     | Type     | Required | Description |
| ------- | -------- | -------- | -------- | ----------- |
| mediaId | property | `string` | yes      |             |
| url     | property | `string` | yes      |             |

## InstagramProfessionalMediaSourcePort

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:40:1`

Resolve opaque Social media IDs to provider-acceptable sources without uploading media.

### Members

| Name         | Kind     | Type                                                                                                                                                 | Required | Description |
| ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| resolveAsync | property | `(command: SocialActionCommand, authorizationRef: string, media: readonly SocialMediaRef[]) => Promise<readonly InstagramProfessionalMediaSource[]>` | yes      |             |

## InstagramProfessionalModerationCommand

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:110:1`

A moderation command intentionally limited to documented Instagram comment actions.

### Members

| Name         | Kind     | Type                 | Required | Description |
| ------------ | -------- | -------------------- | -------- | ----------- |
| action       | property | `"hide" \| "delete"` | yes      |             |
| actorId      | property | `string`             | yes      |             |
| commentId    | property | `string`             | yes      |             |
| operationKey | property | `string`             | yes      |             |
| target       | property | `SocialTargetRef`    | yes      |             |
| tenantId     | property | `string`             | yes      |             |

## InstagramProfessionalOperation

Kind: `unknown`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:73:1`

A durable adapter-owned operation stage used to prevent duplicate provider effects.

## InstagramProfessionalOperationStore

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:99:1`

Persist and retrieve adapter operation stages using the complete Social command identity.

### Members

| Name       | Kind     | Type                                                                                             | Required | Description |
| ---------- | -------- | ------------------------------------------------------------------------------------------------ | -------- | ----------- |
| claimAsync | property | `(operation: InstagramProfessionalOperation) => Promise<InstagramProfessionalOperation \| null>` | yes      |             |
| getAsync   | property | `(command: SocialActionCommand) => Promise<InstagramProfessionalOperation \| null>`              | yes      |             |
| saveAsync  | property | `(operation: InstagramProfessionalOperation) => Promise<void>`                                   | yes      |             |

## InstagramProfessionalProvider

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:120:1`

The public Instagram adapter combines Social execution with its eligible analytics reader.

### Members

| Name                 | Kind     | Type                                                                                                                                                                    | Required | Description |
| -------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| executeAsync         | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<import("./social.js").SocialProviderExecutionDecision>`                                            | yes      |             |
| getCapabilitiesAsync | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>`                                                                                        | yes      |             |
| getCapabilityAsync   | property | `(target: SocialTargetRef) => Promise<import("./social.js").SocialProviderCapability \| null>`                                                                          | yes      |             |
| moderateCommentAsync | property | `(command: InstagramProfessionalModerationCommand, authorizationRef: string) => Promise<{ readonly receipt?: SocialReceipt; readonly diagnostic?: SocialDiagnostic; }>` | yes      |             |
| provider             | property | `"instagram"`                                                                                                                                                           | yes      |             |
| reconcileAsync       | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<import("./social.js").SocialReconciliationDecision>`                                               | yes      |             |
| retrieveAsync        | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsRetrieval[]>`                                                                                         | yes      |             |

## InstagramProfessionalProviderOptions

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:132:1`

Dependencies deliberately supplied by the trusted host that composes the provider adapter.

### Members

| Name        | Kind     | Type                                   | Required | Description |
| ----------- | -------- | -------------------------------------- | -------- | ----------- |
| account     | property | `InstagramProfessionalAccountPort`     | yes      |             |
| mediaSource | property | `InstagramProfessionalMediaSourcePort` | yes      |             |
| operations  | property | `InstagramProfessionalOperationStore`  | yes      |             |
| transport   | property | `InstagramProfessionalTransport`       | yes      |             |

## InstagramProfessionalRequest

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:49:1`

One redacted request sent through the host's authenticated Instagram transport.

### Members

| Name             | Kind     | Type                                                       | Required | Description |
| ---------------- | -------- | ---------------------------------------------------------- | -------- | ----------- |
| authorizationRef | property | `string \| undefined`                                      | no       |             |
| body             | property | `Readonly<Record<string, string \| boolean>> \| undefined` | no       |             |
| method           | property | `"GET" \| "POST" \| "DELETE"`                              | yes      |             |
| path             | property | `string`                                                   | yes      |             |
| query            | property | `Readonly<Record<string, string>> \| undefined`            | no       |             |
| target           | property | `SocialTargetRef`                                          | yes      |             |

## InstagramProfessionalResponse

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:59:1`

The minimal provider response surface required by the adapter.

### Members

| Name    | Kind     | Type                                                         | Required | Description |
| ------- | -------- | ------------------------------------------------------------ | -------- | ----------- |
| body    | property | `unknown`                                                    | no       |             |
| headers | property | `Readonly<Record<string, string \| undefined>> \| undefined` | no       |             |
| status  | property | `number`                                                     | yes      |             |

## InstagramProfessionalTransport

Kind: `type`
Module: `src/types/instagramProfessional.ts`
Source: `src/types/instagramProfessional.ts:66:1`

An injected authenticated transport; it owns credentials, base hosts, and network I/O.

### Members

| Name         | Kind     | Type                                                                                | Required | Description |
| ------------ | -------- | ----------------------------------------------------------------------------------- | -------- | ----------- |
| requestAsync | property | `(request: InstagramProfessionalRequest) => Promise<InstagramProfessionalResponse>` | yes      |             |

## LinkedinAccess

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:62:1`

Approved LinkedIn product access known by the host at execution time.

### Members

| Name                 | Kind     | Type                           | Required | Description |
| -------------------- | -------- | ------------------------------ | -------- | ----------- |
| analytics            | property | `boolean`                      | yes      |             |
| commentsAndReactions | property | `boolean`                      | yes      |             |
| communityManagement  | property | `"confirmed" \| "unconfirmed"` | yes      |             |

## LinkedinAuthenticatedTransport

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:5:1`

A transport authenticated by the host; it never accepts or exposes OAuth tokens.

### Members

| Name         | Kind     | Type                                                                        | Required | Description |
| ------------ | -------- | --------------------------------------------------------------------------- | -------- | ----------- |
| requestAsync | property | `(request: LinkedinTransportRequest) => Promise<LinkedinTransportResponse>` | yes      |             |

## LinkedinIdentity

Kind: `unknown`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:69:1`

A LinkedIn account identity whose authenticated authorization is injected by the host transport.

## LinkedinMediaSource

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:25:1`

The media boundary supplies bytes only after it has validated the opaque Social media reference.

### Members

| Name      | Kind     | Type                                                                                    | Required | Description |
| --------- | -------- | --------------------------------------------------------------------------------------- | -------- | ----------- |
| loadAsync | property | `(mediaId: string) => Promise<{ readonly owner: string; readonly bytes: Uint8Array; }>` | yes      |             |

## LinkedinOperation

Kind: `unknown`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:32:1`

A durable LinkedIn operation whose exact trusted binding prevents duplicate provider effects.

## LinkedinOperationStore

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:51:1`

Atomically claims and persists exact LinkedIn operation state before any external effect.

### Members

| Name       | Kind     | Type                                                                                                                                                                                  | Required | Description |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| claimAsync | property | `(operation: Extract<LinkedinOperation, { readonly state: "started"; }>) => Promise<{ readonly state: "claimed"; } \| { readonly state: "existing"; operation: LinkedinOperation; }>` | yes      |             |
| getAsync   | property | `(command: SocialActionCommand) => Promise<LinkedinOperation \| null>`                                                                                                                | yes      |             |
| saveAsync  | property | `(operation: LinkedinOperation) => Promise<void>`                                                                                                                                     | yes      |             |

## LinkedinProviderAdapter

Kind: `unknown`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:88:1`

A provider adapter that also exposes explicit unavailable outcomes for LinkedIn analytics reads.

## LinkedinProviderAdapterOptions

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:78:1`

Construction input for the LinkedIn Posts, media, engagement, and restricted-read adapter.

### Members

| Name        | Kind     | Type                             | Required | Description |
| ----------- | -------- | -------------------------------- | -------- | ----------- |
| access      | property | `LinkedinAccess`                 | yes      |             |
| apiVersion  | property | `string`                         | yes      |             |
| identity    | property | `LinkedinIdentity`               | yes      |             |
| mediaSource | property | `LinkedinMediaSource`            | yes      |             |
| operations  | property | `LinkedinOperationStore`         | yes      |             |
| transport   | property | `LinkedinAuthenticatedTransport` | yes      |             |

## LinkedinTransportRequest

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:10:1`

One versioned REST or upload request issued through the authenticated host transport.

### Members

| Name    | Kind     | Type                               | Required | Description |
| ------- | -------- | ---------------------------------- | -------- | ----------- |
| body    | property | `unknown`                          | no       |             |
| headers | property | `Readonly<Record<string, string>>` | yes      |             |
| method  | property | `"GET" \| "POST" \| "PUT"`         | yes      |             |
| url     | property | `string`                           | yes      |             |

## LinkedinTransportResponse

Kind: `type`
Module: `src/types/linkedin.ts`
Source: `src/types/linkedin.ts:18:1`

The redacted portion of a LinkedIn REST response needed by this adapter.

### Members

| Name    | Kind     | Type                                            | Required | Description |
| ------- | -------- | ----------------------------------------------- | -------- | ----------- |
| body    | property | `unknown`                                       | no       |             |
| headers | property | `Readonly<Record<string, string \| undefined>>` | yes      |             |
| status  | property | `number`                                        | yes      |             |

## PinterestAccessTier

Kind: `unknown`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:82:1`

Pinterest access tiers with deliberately conservative public-publication semantics.

## PinterestDestination

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:85:1`

A Pinterest Board or Board Section returned from the authenticated v5 discovery endpoints.

### Members

| Name                         | Kind     | Type                                               | Required | Description |
| ---------------------------- | -------- | -------------------------------------------------- | -------- | ----------- |
| eligibleForPublicPublication | property | `boolean`                                          | yes      |             |
| target                       | property | `SocialTargetRef`                                  | yes      |             |
| visibility                   | property | `"public" \| "protected" \| "secret" \| "unknown"` | yes      |             |

## PinterestMediaResolverPort

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:38:1`

A host-owned mapping from opaque Social media references to Pinterest-supported media sources.

### Members

| Name         | Kind     | Type                                                                                                                                                                                                                  | Required | Description |
| ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| resolveAsync | property | `(media: SocialMediaRef) => Promise<{ readonly kind: "image"; readonly url: string; } \| { readonly kind: "video"; readonly mediaId: string; readonly coverImageUrl: string; } \| { readonly kind: "unavailable"; }>` | yes      |             |

## PinterestOperation

Kind: `unknown`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:49:1`

A durable Pinterest operation whose exact trusted identity prevents receipt cross-contamination.

## PinterestOperationClaim

Kind: `unknown`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:68:1`

The result of atomically claiming an exact Pinterest operation identity.

## PinterestOperationStore

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:73:1`

Persists exact Pinterest operation state before any write and receipt state after known outcomes.

### Members

| Name       | Kind     | Type                                                                                                           | Required | Description |
| ---------- | -------- | -------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| claimAsync | property | `(operation: Extract<PinterestOperation, { readonly state: "started"; }>) => Promise<PinterestOperationClaim>` | yes      |             |
| getAsync   | property | `(command: SocialActionCommand) => Promise<PinterestOperation \| null>`                                        | yes      |             |
| saveAsync  | property | `(operation: PinterestOperation) => Promise<void>`                                                             | yes      |             |

## PinterestProvider

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:101:1`

A Pinterest adapter composes the existing action and analytics ports with provider discovery.

### Members

| Name                            | Kind     | Type                                                                                                                                                                                                                | Required | Description |
| ------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| discoverDestinationsAsync       | property | `(input: { readonly accountId: string; readonly authorizationRef: string; }) => Promise<readonly PinterestDestination[]>`                                                                                           | yes      |             |
| executeAsync                    | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<SocialProviderExecutionDecision>`                                                                                                              | yes      |             |
| getCapabilitiesAsync            | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>`                                                                                                                                    | yes      |             |
| getCapabilityAsync              | property | `(target: SocialTargetRef) => Promise<SocialProviderCapability \| null>`                                                                                                                                            | yes      |             |
| provider                        | property | `string`                                                                                                                                                                                                            | yes      |             |
| reconcileAsync                  | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<SocialReconciliationDecision>`                                                                                                                 | yes      |             |
| retrieveAsync                   | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsRetrieval[]>`                                                                                                                                     | yes      |             |
| retrievePinterestAnalyticsAsync | property | `(input: { readonly query: SocialAnalyticsQuery; readonly authorizationRef: string; readonly window: { readonly startedAt: string; readonly endedAt: string; }; }) => Promise<readonly SocialAnalyticsRetrieval[]>` | yes      |             |

## PinterestProviderOptions

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:92:1`

Options for a Pinterest v5 provider adapter using host-owned authorization and media boundaries.

### Members

| Name          | Kind     | Type                         | Required | Description |
| ------------- | -------- | ---------------------------- | -------- | ----------- |
| accessTier    | property | `PinterestAccessTier`        | yes      |             |
| mediaResolver | property | `PinterestMediaResolverPort` | yes      |             |
| now           | property | `() => string`               | yes      |             |
| operations    | property | `PinterestOperationStore`    | yes      |             |
| transport     | property | `PinterestTransport`         | yes      |             |

## PinterestTransport

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:31:1`

An authenticated transport supplied by the host rather than an OAuth or SDK implementation.

### Members

| Name         | Kind     | Type                                                                          | Required | Description |
| ------------ | -------- | ----------------------------------------------------------------------------- | -------- | ----------- |
| requestAsync | property | `(request: PinterestTransportRequest) => Promise<PinterestTransportResponse>` | yes      |             |

## PinterestTransportRequest

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:15:1`

A host-authenticated Pinterest API v5 request; credentials and OAuth remain host-owned.

### Members

| Name             | Kind     | Type                                            | Required | Description |
| ---------------- | -------- | ----------------------------------------------- | -------- | ----------- |
| authorizationRef | property | `string`                                        | yes      |             |
| body             | property | `unknown`                                       | no       |             |
| method           | property | `"GET" \| "POST"`                               | yes      |             |
| path             | property | `string`                                        | yes      |             |
| query            | property | `Readonly<Record<string, string>> \| undefined` | no       |             |

## PinterestTransportResponse

Kind: `type`
Module: `src/types/pinterest.ts`
Source: `src/types/pinterest.ts:24:1`

The redacted provider response returned by the host-owned Pinterest transport.

### Members

| Name              | Kind     | Type                  | Required | Description |
| ----------------- | -------- | --------------------- | -------- | ----------- |
| body              | property | `unknown`             | no       |             |
| retryAfterSeconds | property | `number \| undefined` | no       |             |
| status            | property | `number`              | yes      |             |

## retrieveSocialAnalyticsAsync

Kind: `value`
Module: `src/features/analytics/domain/retrieveSocialAnalyticsAsync.ts`
Source: `src/features/analytics/domain/retrieveSocialAnalyticsAsync.ts:11:14`

Retrieves tenant-scoped provider-native observations without converting unlike provider metrics.

### Signatures

- `(input: SocialAnalyticsReadInput) => Promise<readonly SocialAnalyticsObservation[]>`
  - input: `SocialAnalyticsReadInput`
  - returns: `Promise<readonly SocialAnalyticsObservation[]>`

## SocialAction

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:19:1`

Provider-neutral social operations; provider-specific payloads belong in adapters.

## SocialActionCapability

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:43:1`

The scopes currently required for one provider action.

### Members

| Name           | Kind     | Type                                                       | Required | Description |
| -------------- | -------- | ---------------------------------------------------------- | -------- | ----------- |
| kind           | property | `"publish" \| "comment" \| "reply" \| "react" \| "repost"` | yes      |             |
| requiredScopes | property | `readonly string[]`                                        | yes      |             |

## SocialActionCommand

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:31:1`

One stable social effect that must be authorized and reconciled against its exact target.

### Members

| Name         | Kind     | Type              | Required | Description |
| ------------ | -------- | ----------------- | -------- | ----------- |
| action       | property | `SocialAction`    | yes      |             |
| actorId      | property | `string`          | yes      |             |
| operationKey | property | `string`          | yes      |             |
| target       | property | `SocialTargetRef` | yes      |             |
| tenantId     | property | `string`          | yes      |             |

## SocialAnalyticsAdapter

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:75:1`

### Members

| Name                 | Kind     | Type                                                                             | Required | Description |
| -------------------- | -------- | -------------------------------------------------------------------------------- | -------- | ----------- |
| getCapabilitiesAsync | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>` | yes      |             |
| retrieveAsync        | property | `(query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsRetrieval[]>`  | yes      |             |

## SocialAnalyticsAvailability

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:25:1`

## SocialAnalyticsCapability

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:39:1`

### Members

| Name         | Kind     | Type                                                                                                                                                                                                   | Required | Description |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------- |
| availability | property | `{ kind: "supported"; } \| { kind: "unsupported"; } \| { kind: "unavailable"; reason: "hidden" \| "missing-permission" \| "provider-unavailable" \| "not-ready"; missingScopes?: readonly string[]; }` | yes      |             |
| metric       | property | `SocialAnalyticsMetricDefinition`                                                                                                                                                                      | yes      |             |
| provenance   | property | `SocialAnalyticsProvenance`                                                                                                                                                                            | yes      |             |

## SocialAnalyticsFreshness

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:55:1`

## SocialAnalyticsMetricDefinition

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:19:1`

### Members

| Name             | Kind     | Type                  | Required | Description |
| ---------------- | -------- | --------------------- | -------- | ----------- |
| meaning          | property | `string`              | yes      |             |
| providerMetricId | property | `string`              | yes      |             |
| unit             | property | `SocialAnalyticsUnit` | yes      |             |

## SocialAnalyticsObservation

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:57:1`

## SocialAnalyticsProvenance

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:6:1`

### Members

| Name      | Kind     | Type                      | Required | Description |
| --------- | -------- | ------------------------- | -------- | ----------- |
| accountId | property | `string`                  | yes      |             |
| contentId | property | `string \| undefined`     | no       |             |
| provider  | property | `SocialAnalyticsProvider` | yes      |             |
| targetId  | property | `string`                  | yes      |             |
| tenantId  | property | `string`                  | yes      |             |

## SocialAnalyticsProvider

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:1:1`

## SocialAnalyticsQuery

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:61:1`

### Members

| Name             | Kind     | Type                  | Required | Description                                                                                   |
| ---------------- | -------- | --------------------- | -------- | --------------------------------------------------------------------------------------------- |
| authorizationRef | property | `string \| undefined` | no       | Opaque host-owned grant reference for providers that require one to read; never a credential. |

Resolve it server-side from trusted authorization bound to this tenant and account. Never
accept it from a client. |
| provenance | property | `SocialAnalyticsProvenance` | yes | |
| providerMetricIds | property | `readonly string[]` | yes | |
| window | property | `SocialAnalyticsWindow \| undefined` | no | Requested reporting window, for providers that measure over a caller-selected period. |

## SocialAnalyticsReadInput

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:82:1`

### Members

| Name         | Kind     | Type                     | Required | Description |
| ------------ | -------- | ------------------------ | -------- | ----------- |
| adapter      | property | `SocialAnalyticsAdapter` | yes      |             |
| maximumAgeMs | property | `number`                 | yes      |             |
| observedAt   | property | `string`                 | yes      |             |
| query        | property | `SocialAnalyticsQuery`   | yes      |             |

## SocialAnalyticsRetrieval

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:47:1`

### Members

| Name         | Kind     | Type                              | Required | Description |
| ------------ | -------- | --------------------------------- | -------- | ----------- |
| availability | property | `SocialAnalyticsAvailability`     | yes      |             |
| metric       | property | `SocialAnalyticsMetricDefinition` | yes      |             |
| provenance   | property | `SocialAnalyticsProvenance`       | yes      |             |
| retrievedAt  | property | `string`                          | yes      |             |
| window       | property | `SocialAnalyticsWindow`           | yes      |             |

## SocialAnalyticsUnit

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:3:1`

## SocialAnalyticsWindow

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:14:1`

### Members

| Name      | Kind     | Type     | Required | Description |
| --------- | -------- | -------- | -------- | ----------- |
| endedAt   | property | `string` | yes      |             |
| startedAt | property | `string` | yes      |             |

## SocialAuthorizationDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:76:1`

A trusted decision that proves authorization for exactly one operation and target.

## SocialAuthorizationPort

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:93:1`

A current authorization check owned by the host and trusted by Social.

### Members

| Name           | Kind     | Type                                                                     | Required | Description |
| -------------- | -------- | ------------------------------------------------------------------------ | -------- | ----------- |
| authorizeAsync | property | `(command: SocialActionCommand) => Promise<SocialAuthorizationDecision>` | yes      |             |

## SocialContentType

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:40:1`

A provider-declared content class used by capability preflight.

## SocialDiagnostic

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:70:1`

A diagnostic intentionally limited to a stable code and optional retry delay.

### Members

| Name              | Kind     | Type                  | Required | Description |
| ----------------- | -------- | --------------------- | -------- | ----------- |
| code              | property | `string`              | yes      |             |
| retryAfterSeconds | property | `number \| undefined` | no       |             |

## SocialExecutionDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:152:1`

The dispatch decision never exposes provider response bodies or implies exactly-once delivery.

## SocialMediaCapability

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:49:1`

Supported media shape and maximum bytes for one provider capability.

### Members

| Name          | Kind     | Type                 | Required | Description |
| ------------- | -------- | -------------------- | -------- | ----------- |
| contentTypes  | property | `readonly string[]`  | yes      |             |
| kind          | property | `"image" \| "video"` | yes      |             |
| maxByteLength | property | `number`             | yes      |             |

## SocialMediaPreflightPort

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:98:1`

An outer media boundary that validates media references without accepting URLs or blobs.

### Members

| Name           | Kind     | Type                                                                                                                                                                                 | Required | Description |
| -------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------- |
| preflightAsync | property | `(command: SocialActionCommand, media: readonly SocialMediaRef[]) => Promise<{ readonly accepted: true; } \| { readonly accepted: false; readonly diagnostic?: SocialDiagnostic; }>` | yes      |             |

## SocialMediaRef

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:11:1`

A media reference accepted only after an outer media boundary has validated its source.

### Members

| Name        | Kind     | Type                 | Required | Description |
| ----------- | -------- | -------------------- | -------- | ----------- |
| byteLength  | property | `number`             | yes      |             |
| contentType | property | `string`             | yes      |             |
| kind        | property | `"image" \| "video"` | yes      |             |
| mediaId     | property | `string`             | yes      |             |

## SocialProviderCapability

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:56:1`

Current provider capability for one account type and destination type.

### Members

| Name              | Kind     | Type                                | Required | Description |
| ----------------- | -------- | ----------------------------------- | -------- | ----------- |
| accountType       | property | `string`                            | yes      |             |
| actions           | property | `readonly SocialActionCapability[]` | yes      |             |
| contentTypes      | property | `readonly SocialContentType[]`      | yes      |             |
| destinationType   | property | `string`                            | yes      |             |
| enabled           | property | `boolean`                           | yes      |             |
| maxMediaItems     | property | `number \| undefined`               | no       |             |
| maxTextLength     | property | `number \| undefined`               | no       |             |
| media             | property | `readonly SocialMediaCapability[]`  | yes      |             |
| provider          | property | `string`                            | yes      |             |
| publishingAllowed | property | `boolean`                           | yes      |             |

## SocialProviderExecutionDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:127:1`

One provider execution outcome, with ambiguity deliberately distinct from failure.

## SocialProviderPort

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:136:1`

Provider adapter contract; adapters own concrete capability discovery, reconciliation, and execution.

### Members

| Name               | Kind     | Type                                                                                                   | Required | Description |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------ | -------- | ----------- |
| executeAsync       | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<SocialProviderExecutionDecision>` | yes      |             |
| getCapabilityAsync | property | `(target: SocialTargetRef) => Promise<SocialProviderCapability \| null>`                               | yes      |             |
| provider           | property | `string`                                                                                               | yes      |             |
| reconcileAsync     | property | `(command: SocialActionCommand, authorizationRef: string) => Promise<SocialReconciliationDecision>`    | yes      |             |

## SocialReceipt

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:109:1`

A receipt whose operation and target identity are stable across execution and reconciliation.

### Members

| Name             | Kind     | Type                  | Required | Description |
| ---------------- | -------- | --------------------- | -------- | ----------- |
| actorId          | property | `string`              | yes      |             |
| authorizationRef | property | `string`              | yes      |             |
| operationKey     | property | `string`              | yes      |             |
| receiptId        | property | `string`              | yes      |             |
| resourceId       | property | `string \| undefined` | no       |             |
| resourceUrl      | property | `string \| undefined` | no       |             |
| target           | property | `SocialTargetRef`     | yes      |             |
| tenantId         | property | `string`              | yes      |             |

## SocialReconciliationDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:121:1`

Durable reconciliation state owned by the concrete provider adapter.

## SocialTargetRef

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:2:1`

A provider account and destination that must be bound by authorization and receipts.

### Members

| Name            | Kind     | Type     | Required | Description |
| --------------- | -------- | -------- | -------- | ----------- |
| accountId       | property | `string` | yes      |             |
| accountType     | property | `string` | yes      |             |
| destinationId   | property | `string` | yes      |             |
| destinationType | property | `string` | yes      |             |
| provider        | property | `string` | yes      |             |
