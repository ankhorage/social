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

## getSocialAnalyticsCapabilitiesAsync

Kind: `value`
Module: `src/features/analytics/domain/getSocialAnalyticsCapabilitiesAsync.ts`
Source: `src/features/analytics/domain/getSocialAnalyticsCapabilitiesAsync.ts:7:14`

Gets the provider-native metric capabilities for a tenant-scoped source.

### Signatures

- `(input: { adapter: { getCapabilitiesAsync: (query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>; }; query: SocialAnalyticsQuery; }) => Promise<readonly SocialAnalyticsCapability[]>`
  - input: `{ adapter: { getCapabilitiesAsync: (query: SocialAnalyticsQuery) => Promise<readonly SocialAnalyticsCapability[]>; }; query: SocialAnalyticsQuery; }`
  - returns: `Promise<readonly SocialAnalyticsCapability[]>`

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
Source: `src/types/socialAnalytics.ts:61:1`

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
Source: `src/types/socialAnalytics.ts:34:1`

### Members

| Name         | Kind     | Type                                                                                                                                                                                                   | Required | Description |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------- |
| availability | property | `{ kind: "supported"; } \| { kind: "unsupported"; } \| { kind: "unavailable"; reason: "hidden" \| "missing-permission" \| "provider-unavailable" \| "not-ready"; missingScopes?: readonly string[]; }` | yes      |             |
| metric       | property | `SocialAnalyticsMetricDefinition`                                                                                                                                                                      | yes      |             |
| provenance   | property | `SocialAnalyticsProvenance`                                                                                                                                                                            | yes      |             |

## SocialAnalyticsFreshness

Kind: `unknown`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:50:1`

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
Source: `src/types/socialAnalytics.ts:52:1`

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
Source: `src/types/socialAnalytics.ts:56:1`

### Members

| Name              | Kind     | Type                        | Required | Description |
| ----------------- | -------- | --------------------------- | -------- | ----------- |
| provenance        | property | `SocialAnalyticsProvenance` | yes      |             |
| providerMetricIds | property | `readonly string[]`         | yes      |             |

## SocialAnalyticsReadInput

Kind: `type`
Module: `src/types/socialAnalytics.ts`
Source: `src/types/socialAnalytics.ts:68:1`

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
Source: `src/types/socialAnalytics.ts:42:1`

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
