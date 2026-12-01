import { expect, it, mock } from 'bun:test';

import {
  createInstagramProfessionalProvider,
  type InstagramProfessionalOperation,
  type InstagramProfessionalProviderOptions,
  type SocialActionCommand,
} from '../../../index.js';

const target = {
  provider: 'instagram',
  accountId: 'ig-1',
  accountType: 'business',
  destinationId: 'ig-1',
  destinationType: 'instagram-account',
} as const;

const command: SocialActionCommand = {
  operationKey: 'flow-1:node-1',
  tenantId: 'tenant-1',
  actorId: 'actor-1',
  target,
  action: {
    kind: 'publish',
    text: 'caption',
    media: [{ mediaId: 'media-1', kind: 'image', contentType: 'image/jpeg', byteLength: 1024 }],
  },
};

it('uses the Instagram Login publishing grant without requiring a Facebook Page', async () => {
  const provider = createProvider();

  expect((await provider.getCapabilityAsync(target))?.actions[0]).toEqual({
    kind: 'publish',
    requiredScopes: ['instagram_business_basic', 'instagram_business_content_publishing'],
  });
});

it('requires a linked Facebook Page only for Facebook Login and exposes its distinct grant', async () => {
  const withoutPage = createProvider({
    authorizationMode: 'facebook-login',
    linkedFacebookPageId: undefined,
  });
  const withPage = createProvider({
    authorizationMode: 'facebook-login',
    linkedFacebookPageId: 'page-1',
  });

  expect(await withoutPage.getCapabilityAsync(target)).toBeNull();
  expect((await withPage.getCapabilityAsync(target))?.actions[0]).toEqual({
    kind: 'publish',
    requiredScopes: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'],
  });
});

it('creates, checks, publishes, and durably records an exact image operation receipt', async () => {
  const fixture = createProviderFixture([
    { status: 200, body: { id: 'container-1' } },
    { status: 200, body: { status_code: 'FINISHED' } },
    { status: 200, body: { id: 'media-1' } },
  ]);

  expect(await fixture.provider.executeAsync(command, 'authorization-1')).toMatchObject({
    state: 'completed',
    receipt: {
      operationKey: command.operationKey,
      tenantId: command.tenantId,
      actorId: command.actorId,
      authorizationRef: 'authorization-1',
      target,
      resourceId: 'media-1',
    },
  });
  expect(fixture.transport).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      method: 'POST',
      path: '/ig-1/media',
      body: { image_url: 'https://media.example/image.jpg', caption: 'caption' },
    }),
  );
  expect(fixture.transport).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      method: 'GET',
      path: '/container-1',
      query: { fields: 'status_code' },
    }),
  );
  expect(fixture.transport).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({
      method: 'POST',
      path: '/ig-1/media_publish',
      body: { creation_id: 'container-1' },
    }),
  );
  expect(fixture.operations.at(-1)).toMatchObject({
    state: 'completed',
    receipt: { resourceId: 'media-1' },
  });
});

it('returns ambiguity for a pending container and never issues a publication request', async () => {
  const fixture = createProviderFixture([{ status: 200, body: { status_code: 'IN_PROGRESS' } }], {
    state: 'container-created',
    command,
    authorizationRef: 'authorization-1',
    containerId: 'container-1',
  });

  expect(await fixture.provider.reconcileAsync(command, 'authorization-1')).toEqual({
    state: 'ambiguous',
    diagnostic: { code: 'container-in_progress' },
  });
  expect(fixture.transport).toHaveBeenCalledTimes(1);
});

it('fails closed for invalid media before resolving a source or invoking Instagram', async () => {
  const fixture = createProviderFixture([]);
  const invalid: SocialActionCommand = {
    ...command,
    action: {
      kind: 'publish',
      media: [{ mediaId: 'media-1', kind: 'image', contentType: 'image/gif', byteLength: 1024 }],
    },
  };

  expect(await fixture.provider.executeAsync(invalid, 'authorization-1')).toEqual({
    state: 'unsupported',
  });
  expect(fixture.resolveMedia).not.toHaveBeenCalled();
  expect(fixture.transport).not.toHaveBeenCalled();
});

it('maps Meta rate limits to a redacted retry-safe decision', async () => {
  const fixture = createProviderFixture([{ status: 429, headers: { 'retry-after': '60' } }]);

  expect(await fixture.provider.executeAsync(command, 'authorization-1')).toEqual({
    state: 'rate-limited',
    diagnostic: { code: 'instagram-http-429', retryAfterSeconds: 60 },
  });
});

it('rejects persisted operations from another tenant before any provider request', async () => {
  const fixture = createProviderFixture([], {
    state: 'container-created',
    command: { ...command, tenantId: 'tenant-2' },
    authorizationRef: 'authorization-1',
    containerId: 'container-1',
  });

  expect(await fixture.provider.executeAsync(command, 'authorization-1')).toEqual({
    state: 'provider-failed',
    diagnostic: { code: 'operation-binding-invalid' },
  });
  expect(fixture.transport).not.toHaveBeenCalled();
});

it('publishes a documented comment and limits moderation to hide or delete', async () => {
  const fixture = createProviderFixture([
    { status: 200, body: { id: 'comment-2' } },
    { status: 200, body: { success: true } },
  ]);
  const comment: SocialActionCommand = {
    ...command,
    action: { kind: 'comment', targetId: 'media-1', text: 'thanks' },
  };

  expect(await fixture.provider.executeAsync(comment, 'authorization-1')).toMatchObject({
    state: 'completed',
    receipt: { resourceId: 'comment-2' },
  });
  expect(
    await fixture.provider.moderateCommentAsync(
      {
        operationKey: 'flow-1:node-2',
        tenantId: 'tenant-1',
        actorId: 'actor-1',
        target,
        commentId: 'comment-1',
        action: 'hide',
      },
      'authorization-1',
    ),
  ).toMatchObject({ receipt: { resourceId: 'comment-1' } });
  expect(fixture.transport).toHaveBeenLastCalledWith(
    expect.objectContaining({ method: 'POST', path: '/comment-1', body: { hide: true } }),
  );
  expect(fixture.operations[0]).toMatchObject({ state: 'comment-started', command: comment });
});

it('blocks retries after a claimed comment has an uncertain provider outcome', async () => {
  const comment: SocialActionCommand = {
    ...command,
    action: { kind: 'comment', targetId: 'media-1', text: 'thanks' },
  };
  const fixture = createProviderFixture([], {
    state: 'comment-started',
    command: comment,
    authorizationRef: 'authorization-1',
  });

  expect(await fixture.provider.executeAsync(comment, 'authorization-1')).toEqual({
    state: 'ambiguous',
    diagnostic: { code: 'comment-outcome-unknown' },
  });
  expect(fixture.transport).not.toHaveBeenCalled();
});

/*** Create a provider fixture with a host-owned account binding and deterministic no-network transport. */
function createProvider(
  overrides: Partial<{
    authorizationMode: 'instagram-login' | 'facebook-login';
    linkedFacebookPageId: string | undefined;
  }> = {},
) {
  return createProviderFixture([], overrides).provider;
}

/*** Create a complete adapter fixture that models only injected trusted boundaries. */
function createProviderFixture(
  responses: readonly {
    readonly status: number;
    readonly body?: unknown;
    readonly headers?: Readonly<Record<string, string>>;
  }[],
  stored:
    | InstagramProfessionalOperation
    | null
    | Partial<{
        authorizationMode: 'instagram-login' | 'facebook-login';
        linkedFacebookPageId: string | undefined;
      }> = null,
) {
  const operations: InstagramProfessionalOperation[] = [];
  const initial = isOperation(stored) ? stored : null;
  const accountOverrides = isOperation(stored) || stored === null ? {} : stored;
  const transport = mock(() =>
    Promise.resolve(responses[transport.mock.calls.length - 1] ?? { status: 500 }),
  );
  const resolveMedia = mock(() =>
    Promise.resolve([{ mediaId: 'media-1', url: 'https://media.example/image.jpg' }]),
  );
  return createFixture({ accountOverrides, initial, operations, resolveMedia, transport });
}

/*** Compose deterministic host-owned fixture ports around the requested operation storage state. */
function createFixture(input: {
  readonly accountOverrides: Partial<{
    authorizationMode: 'instagram-login' | 'facebook-login';
    linkedFacebookPageId: string | undefined;
  }>;
  readonly initial: InstagramProfessionalOperation | null;
  readonly operations: InstagramProfessionalOperation[];
  readonly resolveMedia: ReturnType<typeof mock>;
  readonly transport: ReturnType<typeof mock>;
}) {
  const options: InstagramProfessionalProviderOptions = {
    account: {
      getAccountAsync: () =>
        Promise.resolve({
          authorizationMode: 'instagram-login',
          accountType: 'business',
          instagramAccountId: 'ig-1',
          linkedFacebookPageId: undefined,
          carouselEnabled: true,
          carouselVideoEnabled: true,
          commentsEnabled: true,
          insightsEnabled: true,
          ...input.accountOverrides,
        }),
    },
    mediaSource: { resolveAsync: input.resolveMedia },
    operations: {
      getAsync: () => Promise.resolve(input.initial ?? input.operations.at(-1) ?? null),
      claimAsync: (operation) => {
        const existing = input.initial ?? input.operations.at(-1) ?? null;
        if (existing !== null) return Promise.resolve(existing);
        input.operations.push(operation);
        return Promise.resolve(null);
      },
      saveAsync: (operation) => {
        input.operations.push(operation);
        return Promise.resolve();
      },
    },
    transport: { requestAsync: input.transport },
  };
  return {
    provider: createInstagramProfessionalProvider(options),
    operations: input.operations,
    resolveMedia: input.resolveMedia,
    transport: input.transport,
  };
}

/*** Identify the union member that represents a persisted adapter operation. */
function isOperation(value: unknown): value is InstagramProfessionalOperation {
  return typeof value === 'object' && value !== null && 'state' in value && 'command' in value;
}
