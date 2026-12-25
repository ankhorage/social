---
'@ankhorage/social': minor
---

Retrieve provider-native analytics that previously never returned values.

- `SocialAnalyticsQuery` accepts an optional `window` and opaque `authorizationRef`.
- Instagram parses supported account and media Insights responses, including for creator accounts, and declares native metric definitions. Unknown metrics are `unsupported`; missing values are `unavailable`.
- Pinterest `retrieveAsync()` retrieves when the query carries a window and authorization reference, reads values from the v5 `all.summary_metrics` response, filters account reads to organic content, and no longer reports missing values as zero.
- Available values may carry `basis: 'measured' | 'estimated'` when the provider establishes it. Account totals come only from window totals, never a series point, and Reel watch-time units are `provider-defined`.
- `authorizationRef` must be resolved server-side and never accepted from a client.
