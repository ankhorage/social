import type {
  FacebookGraphResponse,
  FacebookPagesOperation,
  FacebookPagesOperationStore,
} from '../../../types/facebookPages.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';

/*** Reconciles and retains Facebook operation records before another provider effect can begin. */
export const facebookPagesOperations = {
  reconcileAsync: async (
    operations: FacebookPagesOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
  ): Promise<SocialReconciliationDecision> => {
    const operation = await operations.getAsync(command);
    if (operation === null) return { state: 'absent' };
    if (!isMatchingOperation(command, authorizationRef, operation)) {
      return {
        state: 'ambiguous',
        diagnostic: { code: 'facebook-operation-binding-invalid' },
      };
    }
    if (operation.state === 'rejected') return { state: 'absent' };
    return operation.state === 'completed'
      ? { state: 'found', receipt: operation.receipt }
      : { state: 'ambiguous', diagnostic: { code: 'facebook-operation-outcome-unknown' } };
  },
  saveRejectedAsync: async (
    operations: FacebookPagesOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
    response: FacebookGraphResponse,
    mapFailure: (response: FacebookGraphResponse) => SocialProviderExecutionDecision,
  ): Promise<SocialProviderExecutionDecision> => {
    if (response.status >= 500 && response.status !== 501) {
      return { state: 'ambiguous', diagnostic: { code: 'facebook-request-outcome-unknown' } };
    }
    try {
      await operations.saveAsync({ state: 'rejected', command, authorizationRef });
      return mapFailure(response);
    } catch {
      return { state: 'ambiguous', diagnostic: { code: 'facebook-rejection-persistence-failed' } };
    }
  },
} as const;

/*** Verifies that a durable operation retains the exact authorization and Social command identity. */
const isMatchingOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: FacebookPagesOperation,
): boolean =>
  operation.authorizationRef === authorizationRef &&
  operation.command.operationKey === command.operationKey &&
  operation.command.tenantId === command.tenantId &&
  operation.command.actorId === command.actorId &&
  isSameTarget(operation.command.target, command.target);

/*** Compares every Page target component before considering a durable operation authoritative. */
const isSameTarget = (left: SocialTargetRef, right: SocialTargetRef): boolean =>
  left.provider === right.provider &&
  left.accountId === right.accountId &&
  left.accountType === right.accountType &&
  left.destinationId === right.destinationId &&
  left.destinationType === right.destinationType;
