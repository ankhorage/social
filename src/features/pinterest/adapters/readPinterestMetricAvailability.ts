import type { SocialAnalyticsAvailability } from '../../../types/socialAnalytics.js';

const reportedStatuses = ['READY', 'ESTIMATE'];
const precedingSourceStatuses = ['BEFORE_PIN_CREATED', 'BEFORE_BUSINESS_CREATED'];

/*** Reads one summary metric from an unsplit Pinterest v5 analytics response without inventing zeros. */
export const readPinterestMetricAvailability = (
  body: unknown,
  providerMetricId: string,
): SocialAnalyticsAvailability => {
  const report = record(record(body).all);
  const statuses = (Array.isArray(report.daily_metrics) ? report.daily_metrics : []).map(
    (day) => record(day).data_status,
  );
  if (statuses.includes('PROCESSING')) return { kind: 'unavailable', reason: 'not-ready' };
  const value = new Map(Object.entries(record(report.summary_metrics))).get(providerMetricId);
  return isCovered(statuses) && typeof value === 'number' && Number.isFinite(value)
    ? { kind: 'available', value, basis: statuses.includes('ESTIMATE') ? 'estimated' : 'measured' }
    : { kind: 'unavailable', reason: 'provider-unavailable' };
};

/*** Requires reported days, tolerating only days before the measured source existed. */
const isCovered = (statuses: readonly unknown[]): boolean =>
  statuses.some((status) => reportedStatuses.includes(String(status))) &&
  statuses.every((status) =>
    [...reportedStatuses, ...precedingSourceStatuses].includes(String(status)),
  );

/*** Narrows opaque provider data before reading documented response fields. */
const record = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
