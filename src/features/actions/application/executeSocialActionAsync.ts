import type {
  SocialAction,
  SocialActionCommand,
  SocialAuthorizationPort,
  SocialExecutionDecision,
  SocialProviderPort,
} from '../../../types/social.js';

/*** Validate and execute a social action through an explicit provider boundary. */
export const executeSocialActionAsync = async (
  command: SocialActionCommand,
  authorization: SocialAuthorizationPort,
  provider: SocialProviderPort,
): Promise<SocialExecutionDecision> => {
  if (
    command.provider.trim().length === 0 ||
    command.authorizationRef.trim().length === 0 ||
    command.idempotencyKey.trim().length === 0 ||
    !isValidSocialAction(command.action)
  ) {
    return { dispatched: false, reason: 'invalid-command' };
  }

  if (provider.provider !== command.provider) {
    return { dispatched: false, reason: 'provider-mismatch' };
  }

  if (!provider.supportedActions.includes(command.action.kind)) {
    return { dispatched: false, reason: 'unsupported-action' };
  }

  const authorizationDecision = await authorization.verifyAsync(command);

  if (!authorizationDecision.authorized) {
    return { dispatched: false, reason: 'unauthorized' };
  }

  const receipt = await provider.executeAsync(command);

  return { dispatched: true, receipt };
};

/*** Reject empty content before invoking an external provider. */
const isValidSocialAction = (action: SocialAction): boolean => {
  switch (action.kind) {
    case 'publish':
      return action.text.trim().length > 0;
    case 'comment':
      return action.targetId.trim().length > 0 && action.text.trim().length > 0;
    case 'react':
      return action.targetId.trim().length > 0 && action.reaction.trim().length > 0;
  }
};
