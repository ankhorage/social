/*** Provider-neutral social action dispatch, independent from OAuth and Flow orchestration. */
export { executeSocialActionAsync } from './features/actions/application/executeSocialActionAsync.js';
export type {
  SocialAction,
  SocialActionCapability,
  SocialActionCommand,
  SocialAuthorizationDecision,
  SocialAuthorizationPort,
  SocialContentType,
  SocialDiagnostic,
  SocialExecutionDecision,
  SocialMediaCapability,
  SocialMediaPreflightPort,
  SocialMediaRef,
  SocialProviderCapability,
  SocialProviderExecutionDecision,
  SocialProviderPort,
  SocialReceipt,
  SocialReconciliationDecision,
  SocialTargetRef,
} from './types/social.js';
