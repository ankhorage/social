# Public API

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
