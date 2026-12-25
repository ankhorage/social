import { expect, it, mock } from 'bun:test';

import {
  createInstagramProfessionalProvider,
  type InstagramProfessionalAccount,
  type InstagramProfessionalResponse,
  retrieveSocialAnalyticsAsync,
  type SocialAnalyticsQuery,
} from '../../../index.js';

const window = { startedAt: '2026-11-01T00:00:00.000Z', endedAt: '2026-11-08T00:00:00.000Z' };
const provenance = {
  tenantId: 'tenant-1',
  provider: 'instagram',
  accountId: 'ig-1',
  targetId: 'ig-1',
} as const;
const accountQuery: SocialAnalyticsQuery = {
  provenance,
  providerMetricIds: ['reach', 'views', 'saved'],
  window,
};
const mediaQuery: SocialAnalyticsQuery = {
  provenance: { ...provenance, contentId: 'media-1' },
  providerMetricIds: ['likes', 'ig_reels_avg_watch_time', 'shares'],
};

it('retrieves account totals over the window and never turns a missing value into zero', async () => {
  const fixture = createFixture({
    status: 200,
    body: { data: [{ name: 'reach', period: 'day', total_value: { value: 0 } }] },
  });

  const observations = await observeAsync(fixture.provider, accountQuery);

  expect(observations.map(({ availability }) => availability)).toEqual([
    { kind: 'available', value: 0, basis: 'estimated' },
    { kind: 'unavailable', reason: 'provider-unavailable' },
    { kind: 'unsupported' },
  ]);
  expect(observations[0]).toMatchObject({ provenance, window, metric: { unit: 'count' } });
  expect(Date.parse(observations[0]?.retrievedAt ?? '')).not.toBeNaN();
  expect(fixture.transport).toHaveBeenCalledWith(
    expect.objectContaining({
      path: '/ig-1/insights',
      query: {
        metric: 'reach,views',
        period: 'day',
        metric_type: 'total_value',
        since: '1793491200',
        until: '1794096000',
      },
    }),
  );
});

it('retrieves creator media lifetime values with native units as a retrieval-time snapshot', async () => {
  const fixture = createFixture(
    {
      status: 200,
      body: {
        data: [
          { name: 'likes', period: 'lifetime', values: [{ value: 7 }] },
          { name: 'ig_reels_avg_watch_time', period: 'lifetime', values: [{ value: 2860 }] },
        ],
      },
    },
    { accountType: 'creator' },
  );

  const [likes, watchTime, shares] = await observeAsync(fixture.provider, mediaQuery);

  expect(likes?.availability).toEqual({ kind: 'available', value: 7 });
  expect(watchTime?.availability).toEqual({ kind: 'available', value: 2860 });
  expect(watchTime?.metric.unit).toBe('provider-defined');
  expect(shares?.availability).toEqual({ kind: 'unavailable', reason: 'provider-unavailable' });
  expect(likes?.window).toEqual({
    startedAt: likes?.retrievedAt ?? '',
    endedAt: likes?.retrievedAt ?? '',
  });
  expect(fixture.transport).toHaveBeenCalledWith(
    expect.objectContaining({
      path: '/media-1/insights',
      query: { metric: 'likes,ig_reels_avg_watch_time,shares' },
    }),
  );
});

it('never reports a series point as the account total for the window', async () => {
  const fixture = createFixture({
    status: 200,
    body: { data: [{ name: 'views', period: 'day', values: [{ value: 3 }, { value: 9 }] }] },
  });

  const [, views] = await observeAsync(fixture.provider, accountQuery);

  expect(views?.availability).toEqual({ kind: 'unavailable', reason: 'provider-unavailable' });
});

it('does not request account totals without a reporting window', async () => {
  const fixture = createFixture({ status: 200 });

  const [reach] = await observeAsync(fixture.provider, { ...accountQuery, window: undefined });

  expect(reach?.availability).toEqual({ kind: 'unavailable', reason: 'not-ready' });
  expect(fixture.transport).not.toHaveBeenCalled();
});

it('reports the login-specific permission when insights are not granted', async () => {
  const fixture = createFixture(
    { status: 200 },
    { authorizationMode: 'facebook-login', linkedFacebookPageId: 'page-1', insightsEnabled: false },
  );

  const [reach] = await observeAsync(fixture.provider, accountQuery);

  expect(reach?.availability).toEqual({
    kind: 'unavailable',
    reason: 'missing-permission',
    missingScopes: ['instagram_manage_insights'],
  });
  expect(fixture.transport).not.toHaveBeenCalled();
});

it('separates provider permission errors from other provider failures', async () => {
  const denied = createFixture({ status: 400, body: { error: { code: 10 } } });
  const limited = createFixture({ status: 429 });

  expect((await denied.provider.retrieveAsync(accountQuery))[0]?.availability).toMatchObject({
    reason: 'missing-permission',
  });
  expect((await limited.provider.retrieveAsync(accountQuery))[0]?.availability).toEqual({
    kind: 'unavailable',
    reason: 'provider-unavailable',
  });
});

/*** Read observations through the public boundary so provider output is also validated. */
function observeAsync(
  adapter: ReturnType<typeof createInstagramProfessionalProvider>,
  query: SocialAnalyticsQuery,
) {
  return retrieveSocialAnalyticsAsync({
    adapter,
    query,
    observedAt: new Date().toISOString(),
    maximumAgeMs: 60_000,
  });
}

/*** Compose a provider with a host-owned account binding and a no-network transport. */
function createFixture(
  response: InstagramProfessionalResponse,
  account: Partial<InstagramProfessionalAccount> = {},
) {
  const transport = mock(() => Promise.resolve(response));
  const provider = createInstagramProfessionalProvider({
    account: {
      getAccountAsync: () =>
        Promise.resolve({
          authorizationMode: 'instagram-login',
          accountType: 'business',
          instagramAccountId: 'ig-1',
          carouselEnabled: true,
          carouselVideoEnabled: true,
          commentsEnabled: true,
          insightsEnabled: true,
          ...account,
        }),
    },
    mediaSource: { resolveAsync: () => Promise.resolve([]) },
    operations: {
      getAsync: () => Promise.resolve(null),
      claimAsync: () => Promise.resolve(null),
      saveAsync: () => Promise.resolve(),
    },
    transport: { requestAsync: transport },
  });
  return { provider, transport };
}
