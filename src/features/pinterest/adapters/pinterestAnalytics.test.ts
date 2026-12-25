import { expect, it, mock } from 'bun:test';

import {
  createPinterestProvider,
  type PinterestTransportResponse,
  retrieveSocialAnalyticsAsync,
  type SocialAnalyticsQuery,
} from '../../../index.js';

const query: SocialAnalyticsQuery = {
  provenance: {
    tenantId: 'tenant-1',
    provider: 'pinterest',
    accountId: 'account-1',
    targetId: 'board-1',
  },
  providerMetricIds: ['IMPRESSION', 'SAVE', 'PIN_CLICK'],
  window: { startedAt: '2026-11-01T12:00:00.000Z', endedAt: '2026-11-07T12:00:00.000Z' },
  authorizationRef: 'authorization-1',
};
const now = '2026-11-10T00:00:00.000Z';

it('retrieves organic account values through the neutral port without inventing zeros', async () => {
  const fixture = createFixture({
    status: 200,
    body: {
      all: { daily_metrics: [{ data_status: 'READY' }], summary_metrics: { IMPRESSION: 240 } },
    },
  });

  const observations = await retrieveSocialAnalyticsAsync({
    adapter: fixture.provider,
    query,
    observedAt: now,
    maximumAgeMs: 0,
  });

  expect(observations.map(({ availability }) => availability)).toEqual([
    { kind: 'available', value: 240, basis: 'measured' },
    { kind: 'unavailable', reason: 'provider-unavailable' },
    { kind: 'unsupported' },
  ]);
  expect(observations[0]).toMatchObject({
    window: { startedAt: '2026-11-01T00:00:00.000Z', endedAt: '2026-11-07T23:59:59.999Z' },
    retrievedAt: now,
  });
  expect(fixture.transport).toHaveBeenCalledWith({
    method: 'GET',
    path: '/v5/user_account/analytics',
    authorizationRef: 'authorization-1',
    query: {
      start_date: '2026-11-01',
      end_date: '2026-11-07',
      metric_types: 'IMPRESSION,SAVE',
      content_type: 'ORGANIC',
    },
  });
});

it('withholds values Pinterest has not measured', async () => {
  for (const [status, reason] of [
    ['PROCESSING', 'not-ready'],
    ['BEFORE_DATA_RETENTION_PERIOD', 'provider-unavailable'],
  ] as const) {
    const fixture = createFixture({
      status: 200,
      body: { all: { daily_metrics: [{ data_status: status }], summary_metrics: { SAVE: 0 } } },
    });

    expect((await fixture.provider.retrieveAsync(query))[1]?.availability).toEqual({
      kind: 'unavailable',
      reason,
    });
  }
});

it('marks totals as estimated and withholds totals without day statuses', async () => {
  const summary_metrics = { IMPRESSION: 12 };
  const estimated = createFixture({
    status: 200,
    body: {
      all: {
        daily_metrics: [{ data_status: 'READY' }, { data_status: 'ESTIMATE' }],
        summary_metrics,
      },
    },
  });
  const unstated = createFixture({ status: 200, body: { all: { summary_metrics } } });

  expect((await estimated.provider.retrieveAsync(query))[0]?.availability).toEqual({
    kind: 'available',
    value: 12,
    basis: 'estimated',
  });
  expect((await unstated.provider.retrieveAsync(query))[0]?.availability).toEqual({
    kind: 'unavailable',
    reason: 'provider-unavailable',
  });
});

it('reports Pin read scopes and requires both a window and an authorization reference', async () => {
  const fixture = createFixture({ status: 403 });
  const pin = { ...query, provenance: { ...query.provenance, contentId: 'pin-1' } };

  expect((await fixture.provider.retrieveAsync(pin))[0]?.availability).toEqual({
    kind: 'unavailable',
    reason: 'missing-permission',
    missingScopes: ['boards:read', 'pins:read'],
  });
  expect(
    (await fixture.provider.retrieveAsync({ ...pin, window: undefined }))[0]?.availability,
  ).toEqual({ kind: 'unavailable', reason: 'not-ready' });
  expect(
    (await fixture.provider.retrieveAsync({ ...pin, authorizationRef: undefined }))[0]
      ?.availability,
  ).toMatchObject({ reason: 'missing-permission' });
  expect(fixture.transport).toHaveBeenCalledTimes(1);
});

/*** Compose a Pinterest provider with a deterministic clock and a no-network transport. */
function createFixture(response: PinterestTransportResponse) {
  const transport = mock(() => Promise.resolve(response));
  const provider = createPinterestProvider({
    transport: { requestAsync: transport },
    mediaResolver: { resolveAsync: () => Promise.resolve({ kind: 'unavailable' }) },
    operations: {
      getAsync: () => Promise.resolve(null),
      claimAsync: () => Promise.resolve({ state: 'claimed' }),
      saveAsync: () => Promise.resolve(),
    },
    accessTier: 'standard',
    now: () => now,
  });
  return { provider, transport };
}
