import type { SocialAnalyticsMetricDefinition } from '../../../types/socialAnalytics.js';

type Definition = Pick<SocialAnalyticsMetricDefinition, 'meaning' | 'unit'>;

/*** Account metrics are requested as `period=day` totals over the reporting window. */
const accountMetrics = new Map<string, Definition>([
  ['reach', count('Estimated unique accounts that saw the account content, including in ads.')],
  ['views', count('Times the account content was played or displayed.')],
  [
    'accounts_engaged',
    count('Estimated accounts that interacted with the content, including ads.'),
  ],
  ['total_interactions', count('Interactions on the account content.')],
  ['likes', count('Likes on the account content.')],
  ['comments', count('Comments on the account content.')],
  ['shares', count('Shares of the account content.')],
  ['saves', count('Saves of the account content.')],
  ['replies', count('Replies to the account stories.')],
]);

/*** Media metrics are lifetime totals; not every media product type offers every metric. */
const mediaMetrics = new Map<string, Definition>([
  ['reach', count('Estimated lifetime unique accounts that saw the media.')],
  ['views', count('Lifetime times the media was played or displayed.')],
  ['total_interactions', count('Lifetime interactions on the media.')],
  ['likes', count('Lifetime likes on the media.')],
  ['comments', count('Lifetime comments on the media.')],
  ['shares', count('Lifetime shares of the media.')],
  ['saved', count('Lifetime saves of the media.')],
  ['follows', count('Lifetime follows from the media.')],
  ['profile_visits', count('Lifetime profile visits from the media.')],
  ['ig_reels_avg_watch_time', unestablishedUnit('Lifetime average time spent playing the Reel.')],
  ['ig_reels_video_view_total_time', unestablishedUnit('Lifetime total time the Reel was played.')],
]);

/*** Meta documents these values as estimates at both source levels. */
const estimatedMetrics: ReadonlySet<string> = new Set(['reach', 'accounts_engaged']);

/*** Own the provider-native Instagram metric catalog for account and media sources. */
export const instagramProfessionalMetrics = {
  isEstimated: (providerMetricId: string): boolean => estimatedMetrics.has(providerMetricId),
  isSupported: (providerMetricId: string, contentId: string | undefined): boolean =>
    catalog(contentId).has(providerMetricId),
  define: (
    providerMetricId: string,
    contentId: string | undefined,
  ): SocialAnalyticsMetricDefinition => ({
    providerMetricId,
    ...(catalog(contentId).get(providerMetricId) ?? {
      meaning: 'Unsupported Instagram metric',
      unit: 'provider-defined',
    }),
  }),
} as const;

/*** Select the catalog that matches the requested source level. */
const catalog = (contentId: string | undefined): ReadonlyMap<string, Definition> =>
  contentId === undefined ? accountMetrics : mediaMetrics;

/*** Define a native Instagram count. */
function count(meaning: string): Definition {
  return { meaning, unit: 'count' };
}

/*** Define a native Instagram metric whose unit Meta's references do not reliably establish. */
function unestablishedUnit(meaning: string): Definition {
  return { meaning, unit: 'provider-defined' };
}
