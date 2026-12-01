import type {
  InstagramProfessionalProvider,
  InstagramProfessionalProviderOptions,
} from '../../../types/instagramProfessional.js';
import { instagramProfessionalAccount } from './instagramProfessionalAccount.js';
import { instagramProfessionalAnalytics } from './instagramProfessionalAnalytics.js';
import { instagramProfessionalOperations } from './instagramProfessionalOperations.js';

/*** Create an Instagram Professional adapter using only trusted host-owned authorization and transport ports. */
export const createInstagramProfessionalProvider = (
  options: InstagramProfessionalProviderOptions,
): InstagramProfessionalProvider => ({
  provider: 'instagram',
  getCapabilityAsync: async (target) =>
    instagramProfessionalAccount.getCapabilityAsync(options, target),
  reconcileAsync: async (command, authorizationRef) =>
    instagramProfessionalOperations.reconcileAsync(options, command, authorizationRef),
  executeAsync: async (command, authorizationRef) =>
    instagramProfessionalOperations.executeAsync(options, command, authorizationRef),
  moderateCommentAsync: async (command, authorizationRef) =>
    instagramProfessionalOperations.moderateCommentAsync(options, command, authorizationRef),
  getCapabilitiesAsync: async (query) =>
    instagramProfessionalAnalytics.getCapabilitiesAsync(options, query),
  retrieveAsync: async (query) => instagramProfessionalAnalytics.retrieveAsync(options, query),
});
