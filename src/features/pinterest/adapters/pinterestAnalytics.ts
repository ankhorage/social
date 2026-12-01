import type {
  PinterestProviderOptions,
  PinterestTransportResponse,
} from '../../../types/pinterest.js';
import type {
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from '../../../types/socialAnalytics.js';

/*** Declares only Pinterest's eligible organic impression, save, and outbound-click measures. */
export const getPinterestAnalyticsCapabilitiesAsync = (
  query: SocialAnalyticsQuery,
): Promise<readonly SocialAnalyticsCapability[]> =>
  Promise.resolve(
    query.providerMetricIds.map((providerMetricId) => ({
      provenance: query.provenance,
      metric: metric(providerMetricId),
      availability: isOrganicMetric(providerMetricId)
        ? { kind: 'supported' as const }
        : { kind: 'unsupported' as const },
    })),
  );

/*** Fails closed when the provider-neutral analytics port has no Pinterest reporting window or grant. */
export const unavailablePinterestAnalyticsAsync = (
  query: SocialAnalyticsQuery,
  now: string,
): Promise<readonly SocialAnalyticsRetrieval[]> =>
  Promise.resolve(
    query.providerMetricIds.map((providerMetricId) => unavailable(query, providerMetricId, now)),
  );

/*** Retrieves Pinterest account or Pin organic metrics through the host-authenticated transport. */
export const retrievePinterestAnalyticsAsync = async (
  query: SocialAnalyticsQuery,
  authorizationRef: string,
  window: { readonly startedAt: string; readonly endedAt: string },
  options: PinterestProviderOptions,
): Promise<readonly SocialAnalyticsRetrieval[]> => {
  const response = await options.transport.requestAsync({
    method: 'GET',
    path:
      query.provenance.contentId === undefined
        ? '/v5/user_account/analytics'
        : `/v5/pins/${query.provenance.contentId}/analytics`,
    authorizationRef,
    query: {
      start_date: window.startedAt.slice(0, 10),
      end_date: window.endedAt.slice(0, 10),
      metric_types: query.providerMetricIds.filter(isOrganicMetric).join(','),
    },
  });
  return query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: metric(providerMetricId),
    window,
    retrievedAt: options.now(),
    availability: availability(providerMetricId, response),
  }));
};

const unavailable = (
  query: SocialAnalyticsQuery,
  providerMetricId: string,
  now: string,
): SocialAnalyticsRetrieval => ({
  provenance: query.provenance,
  metric: metric(providerMetricId),
  window: { startedAt: now, endedAt: now },
  retrievedAt: now,
  availability: { kind: 'unavailable', reason: 'not-ready' },
});
const metric = (providerMetricId: string) => ({
  providerMetricId,
  meaning: `Pinterest organic ${providerMetricId.toLowerCase()}.`,
  unit: 'count' as const,
});
const isOrganicMetric = (metricId: string): boolean =>
  ['IMPRESSION', 'SAVE', 'OUTBOUND_CLICK'].includes(metricId);
const availability = (metricId: string, response: PinterestTransportResponse) =>
  !isOrganicMetric(metricId)
    ? { kind: 'unsupported' as const }
    : response.status === 401
      ? {
          kind: 'unavailable' as const,
          reason: 'missing-permission' as const,
          missingScopes: ['pins:read'],
        }
      : response.status < 200 || response.status >= 300
        ? { kind: 'unavailable' as const, reason: 'provider-unavailable' as const }
        : { kind: 'available' as const, value: metricValue(response.body, metricId) };
const metricValue = (body: unknown, metricId: string): number => {
  const candidate =
    typeof body === 'object' && body !== null
      ? Object.entries(body as Record<string, unknown>).find(([key]) => key === metricId)?.[1]
      : undefined;
  return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : 0;
};
