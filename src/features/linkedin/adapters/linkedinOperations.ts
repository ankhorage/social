import type { LinkedinOperation, LinkedinOperationStore } from '../../../types/linkedin.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';

/*** Owns atomic LinkedIn operation claims, trusted reconciliation, and receipt persistence. */
export const linkedinOperations = {
  reconcileAsync: async (
    operations: LinkedinOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
  ): Promise<SocialReconciliationDecision> => {
    try {
      return reconcileOperation(command, authorizationRef, await operations.getAsync(command));
    } catch {
      return { state: 'ambiguous', diagnostic: { code: 'linkedin-operation-read-failed' } };
    }
  },
  claimAndExecuteAsync: async (
    operations: LinkedinOperationStore,
    command: SocialActionCommand,
    authorizationRef: string,
    performAsync: () => Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision>,
  ): Promise<SocialProviderExecutionDecision> => {
    const claim = await claimAsync(operations, command, authorizationRef);
    if (claim.state === 'ambiguous') return claim;
    if (claim.state === 'existing')
      return existingOperationDecision(command, authorizationRef, claim.operation);
    return executeClaimedOperationAsync(operations, command, authorizationRef, performAsync);
  },
} as const;

/*** Atomically stores the exact operation before a LinkedIn mutation is eligible to run. */
const claimAsync = async (
  operations: LinkedinOperationStore,
  command: SocialActionCommand,
  authorizationRef: string,
): Promise<
  | { readonly state: 'claimed' }
  | { readonly state: 'existing'; readonly operation: LinkedinOperation }
  | SocialProviderExecutionDecision
> => {
  try {
    return await operations.claimAsync({ state: 'started', command, authorizationRef });
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'linkedin-operation-claim-failed' } };
  }
};

/*** Blocks reuse of an existing operation unless its authoritative receipt proves the same request. */
const existingOperationDecision = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: LinkedinOperation,
): SocialProviderExecutionDecision => {
  const reconciliation = reconcileOperation(command, authorizationRef, operation);
  return reconciliation.state === 'found'
    ? { state: 'completed', receipt: reconciliation.receipt }
    : { state: 'ambiguous', diagnostic: { code: 'linkedin-operation-outcome-unknown' } };
};

/*** Runs one claimed provider action and leaves every uncertain outcome blocked by its started record. */
const executeClaimedOperationAsync = async (
  operations: LinkedinOperationStore,
  command: SocialActionCommand,
  authorizationRef: string,
  performAsync: () => Promise<{ readonly resourceId: string } | SocialProviderExecutionDecision>,
): Promise<SocialProviderExecutionDecision> => {
  const result = await performAsync().catch((): SocialProviderExecutionDecision => ({
    state: 'ambiguous',
    diagnostic: { code: 'linkedin-request-outcome-unknown' },
  }));
  if ('state' in result) {
    return result.state === 'ambiguous'
      ? result
      : saveRejectedAsync(operations, command, authorizationRef, result);
  }
  const receipt = createReceipt(command, authorizationRef, result.resourceId);
  try {
    await operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
    return { state: 'completed', receipt };
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'linkedin-receipt-persistence-failed' } };
  }
};

/*** Persists known non-effect outcomes so a retry may be safely reclaimed by the operation store. */
const saveRejectedAsync = async (
  operations: LinkedinOperationStore,
  command: SocialActionCommand,
  authorizationRef: string,
  result: Exclude<SocialProviderExecutionDecision, { readonly state: 'ambiguous' }>,
): Promise<SocialProviderExecutionDecision> => {
  try {
    await operations.saveAsync({ state: 'rejected', command, authorizationRef });
    return result;
  } catch {
    return { state: 'ambiguous', diagnostic: { code: 'linkedin-rejection-persistence-failed' } };
  }
};

/*** Reconciles an authoritative stored operation only when every trust binding matches. */
const reconcileOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: LinkedinOperation | null,
): SocialReconciliationDecision => {
  if (operation === null || operation.state === 'rejected') return { state: 'absent' };
  if (!isMatchingOperation(command, authorizationRef, operation)) {
    return { state: 'ambiguous', diagnostic: { code: 'linkedin-operation-binding-invalid' } };
  }
  return operation.state === 'completed'
    ? { state: 'found', receipt: operation.receipt }
    : { state: 'ambiguous', diagnostic: { code: 'linkedin-operation-outcome-unknown' } };
};

/*** Validates the durable operation identity against the current tenant, actor, authorization, and target. */
const isMatchingOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: Exclude<LinkedinOperation, { readonly state: 'rejected' }>,
): boolean =>
  operation.authorizationRef === authorizationRef &&
  operation.command.operationKey === command.operationKey &&
  operation.command.tenantId === command.tenantId &&
  operation.command.actorId === command.actorId &&
  isSameTarget(operation.command.target, command.target) &&
  (operation.state !== 'completed' ||
    isMatchingReceipt(command, authorizationRef, operation.receipt));

/*** Compares every provider, account, and destination component before trusting a stored operation. */
const isSameTarget = (left: SocialTargetRef, right: SocialTargetRef): boolean =>
  left.provider === right.provider &&
  left.accountId === right.accountId &&
  left.accountType === right.accountType &&
  left.destinationId === right.destinationId &&
  left.destinationType === right.destinationType;

/*** Creates an authoritative receipt with the exact operation and authorization bindings. */
const createReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  resourceId: string,
): SocialReceipt => ({
  receiptId: `linkedin:${resourceId}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId,
});

/*** Confirms that a completed receipt independently proves the same trusted operation identity. */
const isMatchingReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  receipt: SocialReceipt,
): boolean =>
  receipt.operationKey === command.operationKey &&
  receipt.tenantId === command.tenantId &&
  receipt.actorId === command.actorId &&
  receipt.authorizationRef === authorizationRef &&
  isSameTarget(receipt.target, command.target);
