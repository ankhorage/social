import type { InstagramProfessionalProviderOptions } from '../../../types/instagramProfessional.js';
import type { SocialTargetRef } from '../../../types/social.js';
import type {
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from '../../../types/socialAnalytics.js';
import { instagramProfessionalAccount } from './instagramProfessionalAccount.js';
import { instagramProfessionalResponse } from './instagramProfessionalResponse.js';

/*** Own the eligible Instagram analytics capability and retrieval boundary. */
export const instagramProfessionalAnalytics = {
  getCapabilitiesAsync: async (
    options: InstagramProfessionalProviderOptions,
    query: SocialAnalyticsQuery,
  ): Promise<readonly SocialAnalyticsCapability[]> => {
    const target = analyticsTarget(query);
    const account = await options.account.getAccountAsync(target);
    return query.providerMetricIds.map((providerMetricId) => ({
      provenance: query.provenance,
      metric: { providerMetricId, meaning: providerMetricId, unit: 'count' as const },
      availability:
        instagramProfessionalAccount.isEligibleTarget(target, account) && account.insightsEnabled
          ? { kind: 'supported' as const }
          : { kind: 'unsupported' as const },
    }));
  },
  retrieveAsync: async (
    options: InstagramProfessionalProviderOptions,
    query: SocialAnalyticsQuery,
  ): Promise<readonly SocialAnalyticsRetrieval[]> => {
    const target = analyticsTarget(query);
    const account = await options.account.getAccountAsync(target);
    if (
      !instagramProfessionalAccount.isEligibleTarget(target, account) ||
      !account.insightsEnabled
    ) {
      return unavailableMetrics(query, 'missing-permission');
    }
    const endpoint = query.provenance.contentId ?? query.provenance.accountId;
    const response = await instagramProfessionalResponse.requestAsync(options, {
      target,
      method: 'GET',
      path: `/${endpoint}/insights`,
      query: { metric: query.providerMetricIds.join(',') },
    });
    return response.status >= 200 && response.status < 300
      ? unavailableMetrics(query, 'not-ready')
      : unavailableMetrics(
          query,
          response.status === 429 ? 'provider-unavailable' : 'missing-permission',
        );
  },
} as const;

/*** Preserve the Social target shape when analytics deliberately contains no actor or credential data. */
const analyticsTarget = (query: SocialAnalyticsQuery): SocialTargetRef => ({
  provider: 'instagram',
  accountId: query.provenance.accountId,
  accountType: 'business',
  destinationId: query.provenance.targetId,
  destinationType: 'instagram-account',
});

/*** Return stable unavailable analytics responses rather than exposing provider response bodies. */
const unavailableMetrics = (
  query: SocialAnalyticsQuery,
  reason: 'missing-permission' | 'provider-unavailable' | 'not-ready',
): readonly SocialAnalyticsRetrieval[] =>
  query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: { providerMetricId, meaning: providerMetricId, unit: 'count' },
    window: { startedAt: '', endedAt: '' },
    retrievedAt: '',
    availability: { kind: 'unavailable', reason },
  }));
