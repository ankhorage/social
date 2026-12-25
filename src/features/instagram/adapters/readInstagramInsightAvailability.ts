import type { InstagramProfessionalResponse } from '../../../types/instagramProfessional.js';
import type { SocialAnalyticsAvailability } from '../../../types/socialAnalytics.js';

/*** Read one metric from a Meta Insights response without exposing provider bodies or inventing zeros. */
export const readInstagramInsightAvailability = (
  response: InstagramProfessionalResponse,
  providerMetricId: string,
  missingScope: string,
): SocialAnalyticsAvailability => {
  if (isPermissionFailure(response)) {
    return { kind: 'unavailable', reason: 'missing-permission', missingScopes: [missingScope] };
  }
  const value =
    response.status >= 200 && response.status < 300
      ? insightValue(response.body, providerMetricId)
      : undefined;
  return value === undefined
    ? { kind: 'unavailable', reason: 'provider-unavailable' }
    : { kind: 'available', value };
};

/*** Recognize HTTP and Graph error codes that mean the grant cannot read insights. */
const isPermissionFailure = (response: InstagramProfessionalResponse): boolean => {
  if (response.status === 401 || response.status === 403) return true;
  const { code } = record(record(response.body).error);
  return typeof code === 'number' && (code === 10 || code === 190 || (code >= 200 && code < 300));
};

/*** Read `total_value.value` or the latest `values[].value` for the exactly named metric. */
const insightValue = (body: unknown, providerMetricId: string): number | undefined => {
  const { data } = record(body);
  const entry = record(
    (Array.isArray(data) ? data : []).find((item) => record(item).name === providerMetricId),
  );
  const series = Array.isArray(entry.values) ? entry.values : [];
  const { value } = record(entry.total_value ?? series.at(-1));
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

/*** Narrow opaque provider data before reading documented response fields. */
const record = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
