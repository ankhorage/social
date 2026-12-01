import type {
  InstagramProfessionalModerationCommand,
  InstagramProfessionalOperation,
  InstagramProfessionalProviderOptions,
} from '../../../types/instagramProfessional.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from '../../../types/social.js';
import { instagramProfessionalAccount } from './instagramProfessionalAccount.js';
import { instagramProfessionalPublishing } from './instagramProfessionalPublishing.js';
import { instagramProfessionalResponse } from './instagramProfessionalResponse.js';

/*** Own Instagram operation reconciliation, comment persistence, and moderation execution. */
export const instagramProfessionalOperations = {
  reconcileAsync: async (
    options: InstagramProfessionalProviderOptions,
    command: SocialActionCommand,
    authorizationRef: string,
  ): Promise<SocialReconciliationDecision> => {
    const operation = await options.operations.getAsync(command);
    if (operation === null || !isMatchingOperation(command, authorizationRef, operation)) {
      return operation === null
        ? { state: 'absent' }
        : instagramProfessionalResponse.ambiguous('operation-binding-invalid');
    }
    if (operation.state === 'completed') return { state: 'found', receipt: operation.receipt };
    if (operation.state === 'publication-started' || operation.state === 'creating-children') {
      return instagramProfessionalResponse.ambiguous(
        operation.state === 'publication-started'
          ? 'publication-outcome-unknown'
          : 'container-creation-pending',
      );
    }
    if (operation.state === 'comment-started') {
      return instagramProfessionalResponse.ambiguous('comment-outcome-unknown');
    }
    const status = await getContainerStatusAsync(
      options,
      command,
      authorizationRef,
      operation.containerId,
    );
    return status === 'FINISHED'
      ? { state: 'absent' }
      : instagramProfessionalResponse.ambiguous(
          instagramProfessionalResponse.containerDiagnostic(status),
        );
  },
  executeAsync: async (
    options: InstagramProfessionalProviderOptions,
    command: SocialActionCommand,
    authorizationRef: string,
  ): Promise<SocialProviderExecutionDecision> => {
    const account = await options.account.getAccountAsync(command.target);
    if (
      !instagramProfessionalAccount.isEligibleTarget(command.target, account) ||
      !instagramProfessionalAccount.isSupportedAction(command, account) ||
      !instagramProfessionalAccount.hasEligibleMedia(command, account)
    ) {
      return instagramProfessionalResponse.unsupported();
    }
    const stored = await options.operations.getAsync(command);
    if (stored !== null && !isMatchingOperation(command, authorizationRef, stored)) {
      return instagramProfessionalResponse.failed('operation-binding-invalid');
    }
    if (stored?.state === 'completed') return { state: 'completed', receipt: stored.receipt };
    if (stored?.state === 'publication-started') {
      return instagramProfessionalResponse.ambiguous('publication-outcome-unknown');
    }
    if (stored?.state === 'comment-started' && command.action.kind === 'publish') {
      return instagramProfessionalResponse.ambiguous('operation-kind-invalid');
    }
    return command.action.kind === 'publish'
      ? instagramProfessionalPublishing.executeAsync(
          options,
          command,
          authorizationRef,
          account,
          stored,
        )
      : executeCommentAsync(options, command, authorizationRef, stored);
  },
  moderateCommentAsync: async (
    options: InstagramProfessionalProviderOptions,
    command: InstagramProfessionalModerationCommand,
    authorizationRef: string,
  ): Promise<{
    readonly receipt?: SocialReceipt;
    readonly diagnostic?: { readonly code: string };
  }> => {
    const account = await options.account.getAccountAsync(command.target);
    if (
      !instagramProfessionalAccount.isEligibleTarget(command.target, account) ||
      !account.commentsEnabled ||
      !hasText(command.commentId)
    ) {
      return { diagnostic: { code: 'unsupported-moderation' } };
    }
    const response = await instagramProfessionalResponse.requestAsync(options, {
      target: command.target,
      authorizationRef,
      method: command.action === 'delete' ? 'DELETE' : 'POST',
      path: `/${command.commentId}`,
      body: command.action === 'hide' ? { hide: true } : undefined,
    });
    return response.status < 200 || response.status >= 300
      ? { diagnostic: { code: `instagram-http-${response.status}` } }
      : { receipt: createModerationReceipt(command, authorizationRef) };
  },
} as const;

/*** Create one documented comment or reply; unsupported reactions and reposts never reach Instagram. */
const executeCommentAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  stored: InstagramProfessionalOperation | null,
): Promise<SocialProviderExecutionDecision> => {
  if (command.action.kind !== 'comment' && command.action.kind !== 'reply') {
    return instagramProfessionalResponse.unsupported();
  }
  const claim = await claimCommentAsync(options, command, authorizationRef, stored);
  if ('decision' in claim) return claim.decision;
  const response = await instagramProfessionalResponse.requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'POST',
    path: `/${command.action.targetId}${command.action.kind === 'reply' ? '/replies' : '/comments'}`,
    body: { message: command.action.text },
  });
  const commentId =
    response.status >= 200 && response.status < 300
      ? instagramProfessionalResponse.getIdentifier(response.body, 'id')
      : null;
  if (commentId === null) return instagramProfessionalResponse.mapResponse(response);
  const receipt = instagramProfessionalResponse.createReceipt(command, authorizationRef, commentId);
  try {
    await options.operations.saveAsync({ state: 'completed', command, authorizationRef, receipt });
  } catch {
    return instagramProfessionalResponse.ambiguous('receipt-persistence-failed');
  }
  return { state: 'completed', receipt };
};

/*** Atomically retain the exact comment operation before its first provider mutation. */
const claimCommentAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  stored: InstagramProfessionalOperation | null,
): Promise<{ readonly decision: SocialProviderExecutionDecision } | { readonly claimed: true }> => {
  if (stored !== null)
    return { decision: storedCommentDecision(command, authorizationRef, stored) };
  try {
    const existing = await options.operations.claimAsync({
      state: 'comment-started',
      command,
      authorizationRef,
    });
    return existing === null
      ? { claimed: true }
      : { decision: storedCommentDecision(command, authorizationRef, existing) };
  } catch {
    return {
      decision: instagramProfessionalResponse.ambiguous(
        'comment-operation-start-persistence-failed',
      ),
    };
  }
};

/*** Refuse a second comment mutation unless the retained operation proves its exact completed receipt. */
const storedCommentDecision = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: InstagramProfessionalOperation,
): SocialProviderExecutionDecision =>
  !isMatchingOperation(command, authorizationRef, operation)
    ? instagramProfessionalResponse.failed('operation-binding-invalid')
    : operation.state === 'completed'
      ? { state: 'completed', receipt: operation.receipt }
      : instagramProfessionalResponse.ambiguous('comment-outcome-unknown');

/*** Request the documented container status endpoint and return only a redacted lifecycle value. */
const getContainerStatusAsync = async (
  options: InstagramProfessionalProviderOptions,
  command: SocialActionCommand,
  authorizationRef: string,
  containerId: string,
): Promise<string> => {
  const response = await instagramProfessionalResponse.requestAsync(options, {
    target: command.target,
    authorizationRef,
    method: 'GET',
    path: `/${containerId}`,
    query: { fields: 'status_code' },
  });
  return response.status >= 200 && response.status < 300
    ? (instagramProfessionalResponse.getIdentifier(response.body, 'status_code') ?? 'UNKNOWN')
    : 'ERROR';
};

/*** Ensure a stored stage cannot be reused across tenant, actor, target, operation, or authorization boundaries. */
const isMatchingOperation = (
  command: SocialActionCommand,
  authorizationRef: string,
  operation: InstagramProfessionalOperation,
): boolean =>
  operation.authorizationRef === authorizationRef &&
  operation.command.operationKey === command.operationKey &&
  operation.command.tenantId === command.tenantId &&
  operation.command.actorId === command.actorId &&
  isSameTarget(operation.command.target, command.target);

/*** Compare every target component before accepting a persisted operation stage. */
const isSameTarget = (left: SocialTargetRef, right: SocialTargetRef): boolean =>
  left.provider === right.provider &&
  left.accountId === right.accountId &&
  left.accountType === right.accountType &&
  left.destinationId === right.destinationId &&
  left.destinationType === right.destinationType;

/*** Construct a moderation receipt without exposing provider response bodies. */
const createModerationReceipt = (
  command: InstagramProfessionalModerationCommand,
  authorizationRef: string,
): SocialReceipt => ({
  receiptId: `instagram:moderation:${command.commentId}:${command.action}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId: command.commentId,
});

/*** Accept only non-blank textual identifiers and values. */
const hasText = (value: string): boolean => value.trim().length > 0;
