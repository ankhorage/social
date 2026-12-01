import type { SocialTargetRef } from '../../../types/social.js';

/*** Identifies the only Facebook target shape this adapter may operate on. */
export const isFacebookPageTarget = (target: SocialTargetRef): boolean =>
  target.provider === 'facebook' &&
  target.accountType === 'page' &&
  target.destinationType === 'page';
