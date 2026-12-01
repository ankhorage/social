import { expect, it } from 'bun:test';

import {
  createLinkedinProviderAdapter,
  type LinkedinProviderAdapterOptions,
  type LinkedinTransportRequest,
  type SocialActionCommand,
} from '../../../index.js';

const memberTarget = {
  provider: 'linkedin',
  accountId: 'urn:li:person:member-1',
  accountType: 'member',
  destinationId: 'urn:li:person:member-1',
  destinationType: 'member',
} as const;

const command: SocialActionCommand = {
  operationKey: 'operation-1',
  tenantId: 'tenant-1',
  actorId: 'actor-1',
  target: memberTarget,
  action: { kind: 'publish', text: 'A versioned post' },
};

it('keeps unconfirmed Community Management access explicitly unavailable without a provider request', async () => {
  const calls: LinkedinTransportRequest[] = [];
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      access: {
        communityManagement: 'unconfirmed',
        commentsAndReactions: false,
        analytics: false,
      },
      requestAsync: (request) => {
        calls.push(request);
        return Promise.resolve(response(201));
      },
    }),
  );

  expect(await adapter.getCapabilityAsync(memberTarget)).toMatchObject({
    enabled: false,
    publishingAllowed: false,
    actions: [{ kind: 'publish', requiredScopes: ['w_member_social'] }],
  });
  expect(calls).toEqual([]);
});

it('verifies an organization role through the versioned ACL endpoint before enabling organization scope', async () => {
  const calls: LinkedinTransportRequest[] = [];
  const organizationTarget = {
    provider: 'linkedin',
    accountId: 'urn:li:organization:organization-1',
    accountType: 'organization',
    destinationId: 'urn:li:organization:organization-1',
    destinationType: 'organization',
  } as const;
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      identity: {
        kind: 'organization',
        author: 'urn:li:organization:organization-1',
        member: 'urn:li:person:member-1',
      },
      requestAsync: (request) => {
        calls.push(request);
        return Promise.resolve(
          response(200, {
            elements: [
              {
                organization: 'urn:li:organization:organization-1',
                roleAssignee: 'urn:li:person:member-1',
                state: 'APPROVED',
                role: 'CONTENT_ADMIN',
              },
            ],
          }),
        );
      },
    }),
  );

  const capability = await adapter.getCapabilityAsync(organizationTarget);
  expect(capability).toMatchObject({ enabled: true });
  expect(capability?.actions[0]).toEqual({
    kind: 'publish',
    requiredScopes: ['w_organization_social'],
  });
  expect(calls[0]?.url).toBe('/rest/organizationAcls?q=roleAssignee&state=APPROVED&count=100');
  expect(calls[0]?.headers).toEqual({
    'Linkedin-Version': '202601',
    'X-Restli-Protocol-Version': '2.0.0',
  });
});

it('rejects organization identities without an approved eligible role', async () => {
  const organizationTarget = {
    provider: 'linkedin',
    accountId: 'urn:li:organization:organization-1',
    accountType: 'organization',
    destinationId: 'urn:li:organization:organization-1',
    destinationType: 'organization',
  } as const;
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      identity: {
        kind: 'organization',
        author: 'urn:li:organization:organization-1',
        member: 'urn:li:person:member-1',
      },
      requestAsync: () => Promise.resolve(response(200, { elements: [] })),
    }),
  );

  expect(await adapter.getCapabilityAsync(organizationTarget)).toMatchObject({ enabled: false });
});

it('registers, uploads, and publishes owned image media with exact operation receipt binding', async () => {
  const calls: LinkedinTransportRequest[] = [];
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      requestAsync: (request) => {
        calls.push(request);
        if (request.url.includes('initializeUpload')) {
          return Promise.resolve(
            response(200, {
              value: { image: 'urn:li:image:1', uploadUrl: 'https://upload.example/image-1' },
            }),
          );
        }
        return Promise.resolve(
          request.method === 'PUT'
            ? response(201)
            : response(201, undefined, { 'x-restli-id': 'urn:li:share:post-1' }),
        );
      },
    }),
  );
  const result = await adapter.executeAsync(
    {
      ...command,
      action: {
        kind: 'publish',
        media: [{ mediaId: 'media-1', kind: 'image', contentType: 'image/png', byteLength: 3 }],
      },
    },
    'authorization-1',
  );

  expect(result).toMatchObject({
    state: 'completed',
    receipt: {
      operationKey: command.operationKey,
      tenantId: command.tenantId,
      actorId: command.actorId,
      authorizationRef: 'authorization-1',
      target: memberTarget,
      resourceId: 'urn:li:share:post-1',
    },
  });
  expect(calls.map((call) => call.url)).toEqual([
    '/rest/images?action=initializeUpload',
    'https://upload.example/image-1',
    '/rest/posts',
  ]);
});

it('maps Retry-After, media-owner, restricted-reader, and duplicate-operation outcomes without secret diagnostics', async () => {
  await expectRateLimitedOutcomeAsync();
  await expectMediaOwnerOutcomeAsync();
  await expectDuplicateOperationOutcomeAsync();
});

const expectRateLimitedOutcomeAsync = async (): Promise<void> => {
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      requestAsync: () => Promise.resolve(response(429, undefined, { 'retry-after': '12' })),
    }),
  );
  expect(await adapter.executeAsync(command, 'authorization-1')).toEqual({
    state: 'rate-limited',
    diagnostic: { code: 'linkedin-rate-limited', retryAfterSeconds: 12 },
  });
};

const expectMediaOwnerOutcomeAsync = async (): Promise<void> => {
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      mediaOwner: 'urn:li:person:other',
      requestAsync: () => Promise.resolve(response(201)),
    }),
  );
  expect(await adapter.executeAsync(mediaCommand, 'authorization-1')).toEqual({
    state: 'denied',
    diagnostic: { code: 'linkedin-media-owner-mismatch' },
  });
};

const expectDuplicateOperationOutcomeAsync = async (): Promise<void> => {
  const receipt = createDuplicateReceipt();
  const adapter = createLinkedinProviderAdapter(
    createOptions({
      operation: { state: 'completed', command, authorizationRef: 'authorization-1', receipt },
      requestAsync: () => Promise.resolve(response(201)),
    }),
  );
  expect(await adapter.reconcileAsync(command, 'authorization-1')).toEqual({
    state: 'found',
    receipt,
  });
  expect(await adapter.getCapabilitiesAsync(analyticsQuery)).toEqual([
    expect.objectContaining({
      availability: {
        kind: 'unavailable',
        reason: 'missing-permission',
        missingScopes: ['r_member_social'],
      },
    }),
  ]);
};

const mediaCommand: SocialActionCommand = {
  ...command,
  action: {
    kind: 'publish',
    media: [{ mediaId: 'media-1', kind: 'image', contentType: 'image/png', byteLength: 3 }],
  },
};

const createDuplicateReceipt = () => ({
  receiptId: 'linkedin:post-1',
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef: 'authorization-1',
  target: memberTarget,
  resourceId: 'urn:li:share:post-1',
});

const analyticsQuery = {
  provenance: {
    tenantId: 'tenant-1',
    provider: 'linkedin',
    accountId: 'account-1',
    targetId: 'post-1',
  },
  providerMetricIds: ['impressions'],
} as const;

/*** Create deterministic host-bound adapter inputs without OAuth credentials or network access. */
function createOptions(input: {
  readonly access?: LinkedinProviderAdapterOptions['access'];
  readonly identity?: LinkedinProviderAdapterOptions['identity'];
  readonly requestAsync: (
    request: LinkedinTransportRequest,
  ) => Promise<ReturnType<typeof response>>;
  readonly mediaOwner?: string;
  readonly operation?: Awaited<
    ReturnType<LinkedinProviderAdapterOptions['operations']['getAsync']>
  >;
}): LinkedinProviderAdapterOptions {
  return {
    apiVersion: '202601',
    identity: input.identity ?? { kind: 'member', author: 'urn:li:person:member-1' },
    access: input.access ?? {
      communityManagement: 'confirmed',
      commentsAndReactions: true,
      analytics: false,
    },
    transport: { requestAsync: input.requestAsync },
    mediaSource: {
      loadAsync: () =>
        Promise.resolve({
          owner: input.mediaOwner ?? 'urn:li:person:member-1',
          bytes: new Uint8Array([1, 2, 3]),
        }),
    },
    operations: {
      getAsync: () => Promise.resolve(input.operation ?? null),
      claimAsync: () => Promise.resolve({ state: 'claimed' as const }),
      saveAsync: () => Promise.resolve(),
    },
  };
}

/*** Create a minimal redacted transport response for deterministic provider-unit assertions. */
function response(
  status: number,
  body?: unknown,
  headers: Readonly<Record<string, string | undefined>> = {},
): {
  readonly status: number;
  readonly body?: unknown;
  readonly headers: Readonly<Record<string, string | undefined>>;
} {
  return { status, body, headers };
}
