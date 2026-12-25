import type {
  PinterestProviderOptions,
  PinterestTransportResponse,
} from '../../../types/pinterest.js';
import type {
  SocialAnalyticsAvailability,
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
  SocialAnalyticsWindow,
} from '../../../types/socialAnalytics.js';
import { readPinterestMetricAvailability } from './readPinterestMetricAvailability.js';

/*** Declares only Pinterest's eligible impression, save, and outbound-click measures. */
export const getPinterestAnalyticsCapabilitiesAsync = (
  query: SocialAnalyticsQuery,
): Promise<readonly SocialAnalyticsCapability[]> =>
  Promise.resolve(
    query.providerMetricIds.map((providerMetricId) => ({
      provenance: query.provenance,
      metric: metric(query, providerMetricId),
      availability: isSupportedMetric(providerMetricId)
        ? { kind: 'supported' as const }
        : { kind: 'unsupported' as const },
    })),
  );

/*** Fails closed when a query lacks the Pinterest reporting window or authorization reference. */
export const unavailablePinterestAnalyticsAsync = (
  query: SocialAnalyticsQuery,
  now: string,
): Promise<readonly SocialAnalyticsRetrieval[]> =>
  Promise.resolve(
    retrievals(query, { startedAt: now, endedAt: now }, now, () =>
      query.window === undefined
        ? { kind: 'unavailable', reason: 'not-ready' }
        : missingPermission(query),
    ),
  );

/*** Retrieves Pinterest account or Pin metrics through the host-authenticated transport. */
export const retrievePinterestAnalyticsAsync = async (
  query: SocialAnalyticsQuery,
  authorizationRef: string,
  window: SocialAnalyticsWindow,
  options: PinterestProviderOptions,
): Promise<readonly SocialAnalyticsRetrieval[]> => {
  const days = reportingDays(window);
  const metricTypes = query.providerMetricIds.filter(isSupportedMetric);
  if (days === undefined || metricTypes.length === 0) {
    const now = options.now();
    return retrievals(query, { startedAt: now, endedAt: now }, now, () => ({
      kind: 'unavailable',
      reason: 'not-ready',
    }));
  }
  const { contentId } = query.provenance;
  const response = await options.transport.requestAsync({
    method: 'GET',
    path:
      contentId === undefined
        ? '/v5/user_account/analytics'
        : `/v5/pins/${encodeURIComponent(contentId)}/analytics`,
    authorizationRef,
    query: {
      start_date: days.startDate,
      end_date: days.endDate,
      metric_types: metricTypes.join(','),
      ...(contentId === undefined ? { content_type: 'ORGANIC' } : {}),
    },
  });
  const observed = {
    startedAt: `${days.startDate}T00:00:00.000Z`,
    endedAt: `${days.endDate}T23:59:59.999Z`,
  };
  return retrievals(query, observed, options.now(), (providerMetricId) =>
    availability(query, providerMetricId, response),
  );
};

/*** Builds one retrieval per requested metric, keeping unsupported metrics explicit. */
const retrievals = (
  query: SocialAnalyticsQuery,
  window: SocialAnalyticsWindow,
  retrievedAt: string,
  read: (providerMetricId: string) => SocialAnalyticsAvailability,
): readonly SocialAnalyticsRetrieval[] =>
  query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: metric(query, providerMetricId),
    window,
    retrievedAt,
    availability: isSupportedMetric(providerMetricId)
      ? read(providerMetricId)
      : { kind: 'unsupported' },
  }));

/*** Names the native metric; only account reads are filtered to organic activity. */
const metric = (query: SocialAnalyticsQuery, providerMetricId: string) => ({
  providerMetricId,
  meaning: `Pinterest ${query.provenance.contentId === undefined ? 'organic' : 'Pin'} ${providerMetricId.toLowerCase()}.`,
  unit: 'count' as const,
});

/*** Restricts requests to the metrics this adapter has declared. */
const isSupportedMetric = (metricId: string): boolean =>
  ['IMPRESSION', 'SAVE', 'OUTBOUND_CLICK'].includes(metricId);

/*** Converts a reporting window to the whole UTC days Pinterest measures. */
const reportingDays = (window: SocialAnalyticsWindow) => {
  const startedAt = Date.parse(window.startedAt);
  const endedAt = Date.parse(window.endedAt);
  return Number.isFinite(startedAt) && Number.isFinite(endedAt) && startedAt <= endedAt
    ? {
        startDate: new Date(startedAt).toISOString().slice(0, 10),
        endDate: new Date(endedAt).toISOString().slice(0, 10),
      }
    : undefined;
};

/*** Maps the provider HTTP outcome before reading any measured value. */
const availability = (
  query: SocialAnalyticsQuery,
  providerMetricId: string,
  response: PinterestTransportResponse,
): SocialAnalyticsAvailability => {
  if (response.status === 401 || response.status === 403) return missingPermission(query);
  return response.status >= 200 && response.status < 300
    ? readPinterestMetricAvailability(response.body, providerMetricId)
    : { kind: 'unavailable', reason: 'provider-unavailable' };
};

/*** Reports the documented read scopes for the requested account or Pin source. */
const missingPermission = (query: SocialAnalyticsQuery): SocialAnalyticsAvailability => ({
  kind: 'unavailable',
  reason: 'missing-permission',
  missingScopes:
    query.provenance.contentId === undefined
      ? ['user_accounts:read']
      : ['boards:read', 'pins:read'],
});
