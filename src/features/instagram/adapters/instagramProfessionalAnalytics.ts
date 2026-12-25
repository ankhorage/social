import type {
  InstagramProfessionalAccount,
  InstagramProfessionalProviderOptions,
} from '../../../types/instagramProfessional.js';
import type { SocialTargetRef } from '../../../types/social.js';
import type {
  SocialAnalyticsAvailability,
  SocialAnalyticsCapability,
  SocialAnalyticsQuery,
  SocialAnalyticsRetrieval,
  SocialAnalyticsWindow,
} from '../../../types/socialAnalytics.js';
import { instagramProfessionalAccount } from './instagramProfessionalAccount.js';
import { instagramProfessionalMetrics } from './instagramProfessionalMetrics.js';
import { instagramProfessionalResponse } from './instagramProfessionalResponse.js';
import { readInstagramInsightAvailability } from './readInstagramInsightAvailability.js';

/*** Own the eligible Instagram analytics capability and retrieval boundary. */
export const instagramProfessionalAnalytics = {
  getCapabilitiesAsync: async (
    options: InstagramProfessionalProviderOptions,
    query: SocialAnalyticsQuery,
  ): Promise<readonly SocialAnalyticsCapability[]> => {
    const access = await accessAsync(options, query);
    return query.providerMetricIds.map((providerMetricId) => ({
      provenance: query.provenance,
      metric: instagramProfessionalMetrics.define(providerMetricId, query.provenance.contentId),
      availability: !isSupported(query, providerMetricId)
        ? { kind: 'unsupported' }
        : access.permitted
          ? { kind: 'supported' }
          : missingPermission(access.scope),
    }));
  },
  retrieveAsync: async (
    options: InstagramProfessionalProviderOptions,
    query: SocialAnalyticsQuery,
  ): Promise<readonly SocialAnalyticsRetrieval[]> => {
    const access = await accessAsync(options, query);
    if (!access.permitted) return retrievals(query, () => missingPermission(access.scope));
    const metrics = query.providerMetricIds.filter((id) => isSupported(query, id));
    const parameters = requestParameters(query, metrics);
    if (parameters === undefined) {
      return retrievals(query, () => ({ kind: 'unavailable', reason: 'not-ready' }));
    }
    const source = query.provenance.contentId ?? query.provenance.accountId;
    const response = await instagramProfessionalResponse.requestAsync(options, {
      target: access.target,
      ...(query.authorizationRef === undefined ? {} : { authorizationRef: query.authorizationRef }),
      method: 'GET',
      path: `/${encodeURIComponent(source)}/insights`,
      query: parameters,
    });
    const level = query.provenance.contentId === undefined ? 'account' : 'media';
    return retrievals(query, (providerMetricId) =>
      readInstagramInsightAvailability(response, providerMetricId, access.scope, level),
    );
  },
} as const;

/*** Resolve the bound professional account, whether business or creator, and its insights grant. */
const accessAsync = async (
  options: InstagramProfessionalProviderOptions,
  query: SocialAnalyticsQuery,
) => {
  const requested: SocialTargetRef = {
    provider: 'instagram',
    accountId: query.provenance.accountId,
    accountType: 'business',
    destinationId: query.provenance.targetId,
    destinationType: 'instagram-account',
  };
  const account = await options.account.getAccountAsync(requested);
  const target = { ...requested, accountType: account?.accountType ?? requested.accountType };
  return {
    target,
    scope: insightsScope(account),
    permitted:
      instagramProfessionalAccount.isEligibleTarget(target, account) && account.insightsEnabled,
  };
};

/*** Name the documented insights permission for the account's login mode. */
const insightsScope = (account: InstagramProfessionalAccount | null): string =>
  account?.authorizationMode === 'facebook-login'
    ? 'instagram_manage_insights'
    : 'instagram_business_manage_insights';

/*** Build an explicit permission gap for the selected login mode. */
const missingPermission = (scope: string) => ({
  kind: 'unavailable' as const,
  reason: 'missing-permission' as const,
  missingScopes: [scope],
});

/*** Check a metric against the catalog for the requested account or media source. */
const isSupported = (query: SocialAnalyticsQuery, providerMetricId: string): boolean =>
  instagramProfessionalMetrics.isSupported(providerMetricId, query.provenance.contentId);

/*** Build Meta parameters, or nothing when no metric or required account window exists. */
const requestParameters = (
  query: SocialAnalyticsQuery,
  metrics: readonly string[],
): Readonly<Record<string, string>> | undefined => {
  if (metrics.length === 0) return undefined;
  const metric = metrics.join(',');
  if (query.provenance.contentId !== undefined) return { metric };
  const window = accountWindow(query);
  return window === undefined
    ? undefined
    : {
        metric,
        period: 'day',
        metric_type: 'total_value',
        since: unixSeconds(window.startedAt),
        until: unixSeconds(window.endedAt),
      };
};

/*** Accept only an ordered, parseable reporting window for account totals. */
const accountWindow = (query: SocialAnalyticsQuery): SocialAnalyticsWindow | undefined =>
  query.window !== undefined &&
  Date.parse(query.window.startedAt) < Date.parse(query.window.endedAt)
    ? query.window
    : undefined;

/*** Convert an ISO timestamp to the Unix seconds Meta expects. */
const unixSeconds = (timestamp: string): string => String(Math.floor(Date.parse(timestamp) / 1000));

/*** Preserve source identity; account totals keep their window and media totals are snapshots. */
const retrievals = (
  query: SocialAnalyticsQuery,
  read: (providerMetricId: string) => SocialAnalyticsAvailability,
): readonly SocialAnalyticsRetrieval[] => {
  const retrievedAt = new Date().toISOString();
  const requested = query.provenance.contentId === undefined ? accountWindow(query) : undefined;
  return query.providerMetricIds.map((providerMetricId) => ({
    provenance: query.provenance,
    metric: instagramProfessionalMetrics.define(providerMetricId, query.provenance.contentId),
    window: requested ?? { startedAt: retrievedAt, endedAt: retrievedAt },
    retrievedAt,
    availability: isSupported(query, providerMetricId)
      ? read(providerMetricId)
      : { kind: 'unsupported' },
  }));
};
