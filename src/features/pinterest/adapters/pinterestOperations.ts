import type { PinterestOperation, PinterestOperationStore } from '../../../types/pinterest.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';

/*** Reconciles only a durable, exact Pinterest operation record and never infers ownership from Pins. */
export const pinterestOperations = {
  reconcileAsync: async (
    operations: PinterestOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
  ): Promise<SocialReconciliationDecision> => {
    const operation = await operations.getAsync(command);
    if (operation === null) return { state: 'absent' };
    if (!isMatchingOperation(command, authorizationRef, operation)) {
      return {
        state: 'ambiguous',
        diagnostic: { code: 'pinterest-operation-binding-invalid' },
      };
    }
    if (operation.state === 'rejected') return { state: 'absent' };
    return operation.state === 'completed'
      ? { state: 'found', receipt: operation.receipt }
      : { state: 'ambiguous', diagnostic: { code: 'pinterest-operation-outcome-unknown' } };
  },
  saveRejectedAsync: async (
    operations: PinterestOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
    responseStatus: number,
    decision: SocialProviderExecutionDecision,
  ): Promise<SocialProviderExecutionDecision> => {
    if (responseStatus >= 500 && responseStatus !== 501) {
      return { state: 'ambiguous', diagnostic: { code: 'pinterest-request-outcome-unknown' } };
    }
    try {
      await operations.saveAsync({ state: 'rejected', command, authorizationRef });
      return decision;
    } catch {
      return { state: 'ambiguous', diagnostic: { code: 'pinterest-rejection-persistence-failed' } };
    }
  },
} as const;

/*** Verifies a stored operation retains the same authorization and complete Social command identity. */
const isMatchingOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: PinterestOperation,
): boolean =>
  operation.authorizationRef === authorizationRef &&
  operation.command.operationKey === command.operationKey &&
  operation.command.tenantId === command.tenantId &&
  operation.command.actorId === command.actorId &&
  isSameTarget(operation.command.target, command.target);

/*** Compares every provider, account and destination component before trusting a durable operation. */
const isSameTarget = (left: SocialTargetRef, right: SocialTargetRef): boolean =>
  left.provider === right.provider &&
  left.accountId === right.accountId &&
  left.accountType === right.accountType &&
  left.destinationId === right.destinationId &&
  left.destinationType === right.destinationType;
