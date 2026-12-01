import type { LinkedinTransportResponse } from '../../../types/linkedin.js';
import type { SocialProviderExecutionDecision } from '../../../types/social.js';

/*** Maps redacted LinkedIn HTTP responses to retry-safe Social decisions. */
export const linkedinResponse = {
  toFailure: (response: LinkedinTransportResponse): SocialProviderExecutionDecision | null => {
    if (response.status >= 200 && response.status < 300) return null;
    if (response.status >= 500) {
      return { state: 'ambiguous', diagnostic: { code: 'linkedin-request-outcome-unknown' } };
    }
    if (response.status === 401)
      return { state: 'expired', diagnostic: { code: 'linkedin-authorization-expired' } };
    if (response.status === 403)
      return { state: 'denied', diagnostic: { code: 'linkedin-access-denied' } };
    if (response.status === 429) {
      return {
        state: 'rate-limited',
        diagnostic: {
          code: 'linkedin-rate-limited',
          retryAfterSeconds: getRetryAfter(response.headers),
        },
      };
    }
    return { state: 'provider-failed', diagnostic: { code: 'linkedin-request-failed' } };
  },
  getHeader: (
    headers: Readonly<Record<string, string | undefined>>,
    name: string,
  ): string | undefined =>
    Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1],
} as const;

/*** Parses the standard Retry-After seconds form into the public diagnostic when valid. */
const getRetryAfter = (
  headers: Readonly<Record<string, string | undefined>>,
): number | undefined => {
  const value = linkedinResponse.getHeader(headers, 'retry-after');
  return value !== undefined && /^\d+$/u.test(value) ? Number(value) : undefined;
};
