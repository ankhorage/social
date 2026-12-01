import { expect, it, mock } from 'bun:test';

import {
  createFacebookPagesProvider,
  executeSocialActionAsync,
  type FacebookGraphRequest,
  type SocialActionCommand,
} from '../../../index.js';

const target = {
  provider: 'facebook',
  accountId: 'connection-1',
  accountType: 'page',
  destinationId: 'page-1',
  destinationType: 'page',
} as const;

const command: SocialActionCommand = {
  operationKey: 'operation-1',
  tenantId: 'tenant-1',
  actorId: 'actor-1',
  target,
  action: { kind: 'publish', text: 'A Page post', link: 'https://example.com' },
};

it('discovers only Page targets and publishes a target-bound receipt through the Page feed', async () => {
  const requestAsync = mock((request: FacebookGraphRequest) => {
    if (request.path === '/me/accounts') {
      return Promise.resolve({
        status: 200,
        body: {
          data: [
            { id: 'page-1', name: 'Eligible Page', tasks: ['CREATE_CONTENT', 'MODERATE'] },
            { id: 'page-2', name: 'Read-only Page', tasks: [] },
          ],
        },
      });
    }
    return Promise.resolve({ status: 200, body: { id: 'page-1_post-1' } });
  });
  const saveAsync = mock(() => Promise.resolve());
  const adapter = createFacebookPagesProvider({
    transport: {
      requestAsync,
      uploadMediaAsync: () => Promise.resolve({ status: 200, body: { id: 'media-1' } }),
    },
    receipts: { findByOperationAsync: () => Promise.resolve(null), saveAsync },
  });

  const pages = await adapter.discoverPagesAsync(target.accountId);
  expect(pages).toHaveLength(2);
  expect(pages[0]?.target).toEqual(target);
  expect(pages[1]?.target.destinationId).toBe('page-2');
  expect(pages[1]?.eligible).toBe(false);
  const result = await execute(adapter);
  expect(result.dispatched).toBe(true);
  expect(requestAsync).toHaveBeenCalledWith(
    expect.objectContaining({ path: '/page-1/feed', method: 'POST' }),
  );
  expect(saveAsync).toHaveBeenCalledWith(
    expect.objectContaining({ tenantId: 'tenant-1', actorId: 'actor-1', target }),
  );
});

it('does not execute personal Timeline targets, unsupported reactions, or rate-limited Graph calls', async () => {
  const adapter = createFacebookPagesProvider({
    transport: {
      requestAsync: (request) =>
        request.path === '/me/accounts'
          ? Promise.resolve({
              status: 200,
              body: { data: [{ id: 'page-1', name: 'Page', tasks: ['CREATE_CONTENT'] }] },
            })
          : Promise.resolve({ status: 429, headers: { 'retry-after': '30' } }),
      uploadMediaAsync: () => Promise.resolve({ status: 200, body: { id: 'media-1' } }),
    },
    receipts: {
      findByOperationAsync: () => Promise.resolve(null),
      saveAsync: () => Promise.resolve(),
    },
  });
  const personalTarget = { ...target, accountType: 'user', destinationType: 'timeline' };

  expect(await adapter.provider.getCapabilityAsync(personalTarget)).toBeNull();
  expect(
    await adapter.provider.executeAsync(
      { ...command, action: { kind: 'react', targetId: 'page-1_post-1', reaction: 'love' } },
      'authorization-1',
    ),
  ).toEqual({ state: 'unsupported', diagnostic: { code: 'facebook-operation-unsupported' } });
  expect(await execute(adapter)).toEqual({
    dispatched: false,
    reason: 'rate-limited',
    diagnostic: { code: 'facebook-rate-limited', retryAfterSeconds: 30 },
  });
});

/*** Dispatches an authorized Page publish without leaking host credential material into the test. */
const execute = (adapter: ReturnType<typeof createFacebookPagesProvider>) =>
  executeSocialActionAsync(
    command,
    {
      authorizeAsync: () =>
        Promise.resolve({
          authorized: true,
          authorizationRef: 'authorization-1',
          operationKey: command.operationKey,
          tenantId: command.tenantId,
          actorId: command.actorId,
          target,
          scopes: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
        }),
    },
    { preflightAsync: () => Promise.resolve({ accepted: true }) },
    adapter.provider,
  );
