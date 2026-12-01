import { expect, it, mock } from 'bun:test';

import { createPinterestProvider } from '../../../index.js';
import type {
  PinterestOperation,
  PinterestOperationStore,
  PinterestTransportRequest,
} from '../../../types/pinterest.js';
import type { SocialActionCommand } from '../../../types/social.js';

const command: SocialActionCommand = {
  operationKey: 'operation-1',
  tenantId: 'tenant-1',
  actorId: 'actor-1',
  target: {
    provider: 'pinterest',
    accountId: 'account-1',
    accountType: 'pinterest-user',
    destinationId: 'board-1/section-1',
    destinationType: 'board-section',
  },
  action: {
    kind: 'publish',
    text: 'Description',
    link: 'https://example.test',
    media: [{ mediaId: 'image-1', kind: 'image', contentType: 'image/jpeg', byteLength: 10 }],
  },
};

/*** Creates a deterministic durable operation boundary that atomically retains each test operation. */
const createOperations = (): PinterestOperationStore => {
  let operation: PinterestOperation | null = null;
  return {
    getAsync: () => Promise.resolve(operation),
    claimAsync: (candidate) => {
      if (operation !== null) return Promise.resolve({ state: 'existing' as const, operation });
      operation = candidate;
      return Promise.resolve({ state: 'claimed' as const });
    },
    saveAsync: (next) => {
      operation = next;
      return Promise.resolve();
    },
  };
};

it('creates an image Pin only for Standard access on its exact public Board and Section', async () => {
  const requestAsync = mock((request: PinterestTransportRequest) =>
    Promise.resolve(
      request.path === '/v5/boards/board-1'
        ? { status: 200, body: { privacy: 'public' } }
        : request.path === '/v5/boards/board-1/sections/section-1'
          ? { status: 200, body: { id: 'section-1' } }
          : { status: 201, body: { id: 'pin-1', link: 'https://www.pinterest.test/pin-1' } },
    ),
  );
  const provider = createPinterestProvider({
    accessTier: 'standard',
    now: () => '2026-12-01T00:00:00.000Z',
    transport: { requestAsync },
    mediaResolver: {
      resolveAsync: () => Promise.resolve({ kind: 'image', url: 'https://media.test/image.jpg' }),
    },
    operations: createOperations(),
  });
  expect(await provider.executeAsync(command, 'authorization-1')).toMatchObject({
    state: 'completed',
    receipt: { target: command.target, resourceId: 'pin-1' },
  });
  expect(requestAsync.mock.calls[2]?.[0]).toMatchObject({
    path: '/v5/pins',
    body: {
      board_id: 'board-1',
      board_section_id: 'section-1',
      description: 'Description',
      media_source: { source_type: 'image_url', url: 'https://media.test/image.jpg' },
    },
  });
});

it('does not claim public publication for Trial access', async () => {
  const requestAsync = mock(() => Promise.resolve({ status: 200, body: { privacy: 'public' } }));
  const provider = createPinterestProvider({
    accessTier: 'trial',
    now: () => '2026-12-01T00:00:00.000Z',
    transport: { requestAsync },
    operations: createOperations(),
    mediaResolver: { resolveAsync: () => Promise.resolve({ kind: 'unavailable' }) },
  });
  expect(await provider.executeAsync(command, 'authorization-1')).toEqual({
    state: 'unsupported',
    diagnostic: { code: 'pinterest-trial-private-publication' },
  });
  expect(requestAsync).not.toHaveBeenCalled();
});

it('persists a known rate-limit rejection without manufacturing a receipt', async () => {
  const requestAsync = mock((request: PinterestTransportRequest) =>
    Promise.resolve(
      request.path === '/v5/boards/board-1'
        ? { status: 200, body: { privacy: 'public' } }
        : request.path === '/v5/boards/board-1/sections/section-1'
          ? { status: 200, body: { id: 'section-1' } }
          : { status: 429, retryAfterSeconds: 60 },
    ),
  );
  const provider = createPinterestProvider({
    accessTier: 'standard',
    now: () => '2026-12-01T00:00:00.000Z',
    transport: { requestAsync },
    operations: createOperations(),
    mediaResolver: {
      resolveAsync: () => Promise.resolve({ kind: 'image', url: 'https://media.test/image.jpg' }),
    },
  });
  expect(await provider.executeAsync(command, 'authorization-1')).toEqual({
    state: 'rate-limited',
    diagnostic: { code: 'pinterest-rate-limited', retryAfterSeconds: 60 },
  });
});

it('never accepts a provider Pin as reconciliation proof without a matching durable receipt', async () => {
  const operations: PinterestOperationStore = {
    getAsync: () =>
      Promise.resolve({
        state: 'completed',
        command: { ...command, actorId: 'other-actor' },
        authorizationRef: 'authorization-1',
        receipt: {
          receiptId: 'pin-other',
          operationKey: command.operationKey,
          tenantId: command.tenantId,
          actorId: 'other-actor',
          authorizationRef: 'authorization-1',
          target: command.target,
        },
      }),
    claimAsync: () => Promise.resolve({ state: 'claimed' }),
    saveAsync: () => Promise.resolve(),
  };
  const requestAsync = mock(() => Promise.resolve({ status: 200, body: { id: 'unrelated-pin' } }));
  const provider = createPinterestProvider({
    accessTier: 'standard',
    now: () => '2026-12-01T00:00:00.000Z',
    transport: { requestAsync },
    operations,
    mediaResolver: { resolveAsync: () => Promise.resolve({ kind: 'unavailable' }) },
  });
  expect(await provider.reconcileAsync(command, 'authorization-1')).toEqual({
    state: 'ambiguous',
    diagnostic: { code: 'pinterest-operation-binding-invalid' },
  });
  expect(requestAsync).not.toHaveBeenCalled();
});
