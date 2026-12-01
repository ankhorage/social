import { describe, expect, it, mock } from 'bun:test';

import {
  executeSocialActionAsync,
  type SocialActionCommand,
  type SocialProviderPort,
} from '../../../index.js';

const target = {
  provider: 'linkedin',
  accountId: 'account-1',
  accountType: 'organization',
  destinationId: 'page-1',
  destinationType: 'page',
} as const;

const command: SocialActionCommand = {
  operationKey: 'workflow-1:node-1',
  tenantId: 'tenant-1',
  actorId: 'actor-1',
  target,
  action: { kind: 'publish', text: 'Hello world' },
};

describe('receipt isolation', () => {
  it('rejects same-key receipts bound to another tenant, actor, or authorization before a retry', async () => {
    const receiptBindings = [
      { tenantId: 'tenant-2' },
      { actorId: 'actor-2' },
      { authorizationRef: 'vault:authorization-2' },
    ] as const;

    for (const receiptBinding of receiptBindings) {
      const provider = createReconciledProvider(receiptBinding);

      expect(
        await executeSocialActionAsync(
          command,
          {
            authorizeAsync: () =>
              Promise.resolve({
                authorized: true,
                authorizationRef: 'vault:authorization-1',
                operationKey: command.operationKey,
                tenantId: command.tenantId,
                actorId: command.actorId,
                target: command.target,
                scopes: [],
              }),
          },
          { preflightAsync: () => Promise.resolve({ accepted: true }) },
          provider,
        ),
      ).toEqual({
        dispatched: false,
        reason: 'provider-failed',
        diagnostic: { code: 'receipt-binding-invalid' },
      });
      expect(provider.executeAsync).not.toHaveBeenCalled();
    }
  });
});

/*** Create a provider port that returns a same-key receipt with one untrusted identity binding. */
function createReconciledProvider(
  receiptBinding: Partial<{ tenantId: string; actorId: string; authorizationRef: string }>,
): SocialProviderPort & { readonly executeAsync: ReturnType<typeof mock> } {
  const receipt = {
    receiptId: 'receipt-1',
    operationKey: command.operationKey,
    tenantId: command.tenantId,
    actorId: command.actorId,
    authorizationRef: 'vault:authorization-1',
    target,
    ...receiptBinding,
  };
  const executeAsync = mock(() => Promise.resolve({ state: 'completed' as const, receipt }));

  return {
    provider: target.provider,
    getCapabilityAsync: () =>
      Promise.resolve({
        provider: target.provider,
        accountType: target.accountType,
        destinationType: target.destinationType,
        enabled: true,
        publishingAllowed: true,
        actions: [{ kind: 'publish' as const, requiredScopes: [] }],
        contentTypes: ['text'] as const,
        media: [],
      }),
    reconcileAsync: () => Promise.resolve({ state: 'found' as const, receipt }),
    executeAsync,
  };
}
