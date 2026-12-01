# Public API

## executeSocialActionAsync

Kind: `value`
Module: `src/features/actions/application/executeSocialActionAsync.ts`
Source: `src/features/actions/application/executeSocialActionAsync.ts:10:14`

Validate and execute a social action through an explicit provider boundary.

### Signatures

- `(command: SocialActionCommand, authorization: SocialAuthorizationPort, provider: SocialProviderPort) => Promise<SocialExecutionDecision>`
  - authorization: `SocialAuthorizationPort`
  - command: `SocialActionCommand`
  - provider: `SocialProviderPort`
  - returns: `Promise<SocialExecutionDecision>`

## SocialAction

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:2:1`

Provider-neutral social operations; provider-specific payloads belong in adapters.

## SocialActionCommand

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:8:1`

One idempotent social operation dispatched to an explicitly selected provider.

### Members

| Name             | Kind     | Type           | Required | Description |
| ---------------- | -------- | -------------- | -------- | ----------- |
| action           | property | `SocialAction` | yes      |             |
| authorizationRef | property | `string`       | yes      |             |
| idempotencyKey   | property | `string`       | yes      |             |
| provider         | property | `string`       | yes      |             |

## SocialAuthorizationDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:35:1`

Authorization result that reveals no credential or provider-specific authorization details.

## SocialAuthorizationPort

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:30:1`

Trusted host boundary for verifying an opaque authorization reference before social effects.

### Members

| Name        | Kind     | Type                                                                     | Required | Description |
| ----------- | -------- | ------------------------------------------------------------------------ | -------- | ----------- |
| verifyAsync | property | `(command: SocialActionCommand) => Promise<SocialAuthorizationDecision>` | yes      |             |

## SocialExecutionDecision

Kind: `unknown`
Module: `src/types/social.ts`
Source: `src/types/social.ts:39:1`

The dispatch decision does not conceal provider execution errors or imply a durable receipt.

## SocialProviderPort

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:23:1`

Provider adapter contract; adapters own authorization and enforce platform rules.

### Members

| Name             | Kind     | Type                                                       | Required | Description |
| ---------------- | -------- | ---------------------------------------------------------- | -------- | ----------- |
| executeAsync     | property | `(command: SocialActionCommand) => Promise<SocialReceipt>` | yes      |             |
| provider         | property | `string`                                                   | yes      |             |
| supportedActions | property | `readonly ("publish" \| "comment" \| "react")[]`           | yes      |             |

## SocialReceipt

Kind: `type`
Module: `src/types/social.ts`
Source: `src/types/social.ts:16:1`

Receipt supplied by the provider adapter; persistence and deduplication stay adapter-owned.

### Members

| Name        | Kind     | Type                  | Required | Description |
| ----------- | -------- | --------------------- | -------- | ----------- |
| receiptId   | property | `string`              | yes      |             |
| resourceId  | property | `string \| undefined` | no       |             |
| resourceUrl | property | `string \| undefined` | no       |             |
