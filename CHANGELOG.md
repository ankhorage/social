# @ankhorage/social

## 0.8.0

### Minor Changes

- 4414313: Retrieve provider-native analytics that previously never returned values.

  - `SocialAnalyticsQuery` accepts an optional `window` and opaque `authorizationRef`.
  - Instagram parses supported account and media Insights responses, including for creator accounts, and declares native metric definitions. Unknown metrics are `unsupported`; missing values are `unavailable`.
  - Pinterest `retrieveAsync()` retrieves when the query carries a window and authorization reference, reads values from the v5 `all.summary_metrics` response, filters account reads to organic content, and no longer reports missing values as zero.
  - Available values may carry `basis: 'measured' | 'estimated'` when the provider establishes it. Account totals come only from window totals, never a series point, and Reel watch-time units are `provider-defined`.
  - `authorizationRef` must be resolved server-side and never accepted from a client.

### Patch Changes

- 897fce1: Fix documentation generation for the `authorizationRef` trust note.

## 0.7.0

### Minor Changes

- 7028a30: Add the Pinterest API v5 provider adapter with Board and Section discovery, opaque media mapping, public-publication safeguards, reconciliation, and organic analytics support.

## 0.6.0

### Minor Changes

- eb03e4a: Add the LinkedIn Posts provider adapter with versioned transport, organization role checks, media upload handling, bound receipts, and explicit access restrictions.

### Patch Changes

- 6f48cc6: Synchronize the release toolchain with the corrected published dependencies.

## 0.5.0

### Minor Changes

- bddb2f3: Add the Instagram Professional provider adapter with distinct Instagram Login and Facebook Login capability handling, container publishing, comments, moderation, insights, and durable operation reconciliation.

## 0.4.0

### Minor Changes

- 0790b4b: Add a host-authenticated Facebook Pages provider for Page discovery, publishing, interactions, reconciliation, and eligible organic insights.

### Patch Changes

- 10967b7: Prevent Facebook Pages retries from duplicating provider effects after receipt persistence is uncertain.

## 0.3.0

### Minor Changes

- 20ffa4f: Add a provider-neutral social analytics boundary that preserves provider-native metric provenance, availability, windows, and freshness.

## 0.2.0

### Minor Changes

- c4a32e8: Add provider capability, trusted authorization, media preflight, and reconciliation boundaries for idempotent social effects.

## 0.1.0

### Minor Changes

- daea0bd: Introduce a provider-neutral, authorization-gated social action dispatcher for publishing, commenting, and reacting.

### Patch Changes

- 4254a61: devtools sync
