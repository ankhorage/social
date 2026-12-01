import type { FacebookPagesTransport } from '../../../types/facebookPages.js';
import type {
  SocialAnalyticsAdapter,
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
} from '../../../types/socialAnalytics.js';
import { asFacebookRecord } from './asFacebookRecord.js';

const metrics = new Map([
  ['page_impressions', { meaning: 'Organic Page impressions', unit: 'count' as const }],
  ['page_engaged_users', { meaning: 'Organic Page engaged users', unit: 'count' as const }],
  ['post_impressions', { meaning: 'Organic post impressions', unit: 'count' as const }],
  ['post_engaged_users', { meaning: 'Organic post engaged users', unit: 'count' as const }],
]);

/*** Creates the Facebook-native adapter for eligible organic Page and post insights. */
export const createFacebookPagesAnalyticsAdapter = (
  transport: FacebookPagesTransport,
): SocialAnalyticsAdapter => ({
  getCapabilitiesAsync: (query) => Promise.resolve(getCapabilities(query)),
  retrieveAsync: (query) => retrieveAsync(transport, query),
});

/*** Declares native organic metrics and marks every other provider metric unsupported. */
const getCapabilities = (query: SocialAnalyticsQuery): readonly SocialAnalyticsCapability[] =>
  query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: { providerMetricId, ...getMetric(providerMetricId) },
    availability: metrics.has(providerMetricId)
      ? { kind: 'supported' as const }
      : { kind: 'unsupported' as const },
  }));

/*** Retrieves Page or post organic insight values while preserving native metric names. */
const retrieveAsync = async (
  transport: FacebookPagesTransport,
  query: SocialAnalyticsQuery,
): Promise<readonly SocialAnalyticsRetrieval[]> => {
  const targetId = query.provenance.contentId ?? query.provenance.targetId;
  const response = await transport.requestAsync({
    accountId: query.provenance.accountId,
    method: 'GET',
    path: `/${targetId}/insights`,
    query: { metric: query.providerMetricIds.join(',') },
  });
  const values = getInsightValues(response.body);
  const retrievedAt = new Date().toISOString();
  return query.providerMetricIds.map((providerMetricId) => {
    const value = values.get(providerMetricId);
    return {
      provenance: query.provenance,
      metric: { providerMetricId, ...getMetric(providerMetricId) },
      window: { startedAt: retrievedAt, endedAt: retrievedAt },
      retrievedAt,
      availability: !metrics.has(providerMetricId)
        ? { kind: 'unsupported' as const }
        : value === undefined
          ? { kind: 'unavailable' as const, reason: 'provider-unavailable' as const }
          : { kind: 'available' as const, value },
    };
  });
};

/*** Supplies native metric meaning only for the explicitly supported organic Graph metrics. */
const getMetric = (providerMetricId: string) =>
  metrics.get(providerMetricId) ?? {
    meaning: 'Unsupported Facebook metric',
    unit: 'provider-defined' as const,
  };

/*** Extracts latest finite native metric values from a Graph insights response. */
const getInsightValues = (body: unknown): ReadonlyMap<string, number> => {
  const data = asFacebookRecord(body)?.data;
  return new Map(
    (Array.isArray(data) ? data : []).flatMap((entry) => {
      const metric = asFacebookRecord(entry);
      const values = Array.isArray(metric?.values) ? metric.values : [];
      const value = asFacebookRecord(values.at(-1))?.value;
      return typeof metric?.name === 'string' && typeof value === 'number' && Number.isFinite(value)
        ? [[metric.name, value] as const]
        : [];
    }),
  );
};
