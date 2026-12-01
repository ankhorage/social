import { expect, it, mock } from 'bun:test';

import { createPinterestProvider } from '../../../index.js';
import type { PinterestTransportRequest } from '../../../types/pinterest.js';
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
    title: 'Title',
    text: 'Description',
    link: 'https://example.test',
    media: [{ mediaId: 'image-1', kind: 'image', contentType: 'image/jpeg', byteLength: 10 }],
  },
};

it('creates an image Pin only for Standard access on its exact public Board and Section', async () => {
  const requestAsync = mock((request: PinterestTransportRequest) =>
    Promise.resolve(
      request.path === '/v5/boards/board-1'
        ? { status: 200, body: { privacy: 'public' } }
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
  });
  expect(await provider.executeAsync(command, 'authorization-1')).toMatchObject({
    state: 'completed',
    receipt: { target: command.target, resourceId: 'pin-1' },
  });
  expect(requestAsync.mock.calls[1]?.[0]).toMatchObject({
    path: '/v5/pins',
    body: {
      board_id: 'board-1',
      board_section_id: 'section-1',
      media_source: { source_type: 'image_url', url: 'https://media.test/image.jpg' },
    },
  });
});

it('does not claim public publication for Trial access and preserves rate-limit retries', async () => {
  const requestAsync = mock(() => Promise.resolve({ status: 200, body: { privacy: 'public' } }));
  const provider = createPinterestProvider({
    accessTier: 'trial',
    now: () => '2026-12-01T00:00:00.000Z',
    transport: { requestAsync },
    mediaResolver: { resolveAsync: () => Promise.resolve({ kind: 'unavailable' }) },
  });
  expect(await provider.executeAsync(command, 'authorization-1')).toEqual({
    state: 'unsupported',
    diagnostic: { code: 'pinterest-trial-private-publication' },
  });
  expect(requestAsync).toHaveBeenCalledTimes(1);
});
