import type {
  LinkedinProviderAdapter,
  LinkedinProviderAdapterOptions,
} from '../../../types/linkedin.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
} from '../../../types/social.js';
import { linkedinActions } from './linkedinActions.js';
import { linkedinAnalytics } from './linkedinAnalytics.js';
import { linkedinCapabilities } from './linkedinCapabilities.js';
import { linkedinOperations } from './linkedinOperations.js';

const provider = 'linkedin';

/*** Creates a versioned LinkedIn adapter with host-owned authentication and durable operations. */
export const createLinkedinProviderAdapter = (
  options: LinkedinProviderAdapterOptions,
): LinkedinProviderAdapter => {
  assertApiVersion(options.apiVersion);
  return {
    provider,
    getCapabilityAsync: (target) => linkedinCapabilities.getAsync(target, options),
    reconcileAsync: (command, authorizationRef) =>
      linkedinOperations.reconcileAsync(options.operations, command, authorizationRef),
    executeAsync: (command, authorizationRef) => executeAsync(command, authorizationRef, options),
    getCapabilitiesAsync: (query) => linkedinAnalytics.getCapabilitiesAsync(query, options),
    retrieveAsync: (query) => linkedinAnalytics.retrieveAsync(query, options),
  };
};

/*** Rejects malformed LinkedIn API versions before a provider request can be assembled. */
const assertApiVersion = (apiVersion: string): void => {
  if (!/^20\d{2}(0[1-9]|1[0-2])$/u.test(apiVersion)) {
    throw new Error('LinkedIn API version must use YYYYMM format.');
  }
};

/*** Checks the current capability before atomically claiming an eligible LinkedIn provider effect. */
const executeAsync = async (
  command: SocialActionCommand,
  authorizationRef: string,
  options: LinkedinProviderAdapterOptions,
): Promise<SocialProviderExecutionDecision> => {
  const capability = await linkedinCapabilities.getAsync(command.target, options);
  if (capability === null || !capability.enabled) {
    return { state: 'denied', diagnostic: { code: 'linkedin-access-unavailable' } };
  }
  if (!capability.actions.some(({ kind }) => kind === command.action.kind)) {
    return { state: 'unsupported', diagnostic: { code: 'linkedin-action-unavailable' } };
  }
  return linkedinOperations.claimAndExecuteAsync(
    options.operations,
    command,
    authorizationRef,
    () => linkedinActions.executeAsync(command, options),
  );
};
