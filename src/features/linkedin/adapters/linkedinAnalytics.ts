import type { LinkedinProviderAdapterOptions } from '../../../types/linkedin.js';
import type {
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from '../../../types/socialAnalytics.js';

/*** Returns explicit unavailable LinkedIn reader and analytics results without assuming approval. */
export const linkedinAnalytics = {
  getCapabilitiesAsync: (
    query: SocialAnalyticsQuery,
    options: LinkedinProviderAdapterOptions,
  ): Promise<readonly SocialAnalyticsCapability[]> =>
    Promise.resolve(
      query.providerMetricIds.map((providerMetricId) => ({
        provenance: query.provenance,
        metric: { providerMetricId, meaning: providerMetricId, unit: 'provider-defined' },
        availability: unavailable(options),
      })),
    ),
  retrieveAsync: (
    query: SocialAnalyticsQuery,
    options: LinkedinProviderAdapterOptions,
  ): Promise<readonly SocialAnalyticsRetrieval[]> =>
    Promise.resolve(
      query.providerMetricIds.map((providerMetricId) => ({
        provenance: query.provenance,
        metric: { providerMetricId, meaning: providerMetricId, unit: 'provider-defined' },
        window: { startedAt: '1970-01-01T00:00:00.000Z', endedAt: '1970-01-01T00:00:00.000Z' },
        retrievedAt: '1970-01-01T00:00:00.000Z',
        availability: unavailable(options),
      })),
    ),
} as const;

/*** Keeps reader access unavailable unless its separately approved scope is known to the host. */
const unavailable = (options: LinkedinProviderAdapterOptions) =>
  options.access.analytics
    ? { kind: 'unavailable' as const, reason: 'provider-unavailable' as const }
    : {
        kind: 'unavailable' as const,
        reason: 'missing-permission' as const,
        missingScopes: [
          options.identity.kind === 'member' ? 'r_member_social' : 'r_organization_social',
        ],
      };
