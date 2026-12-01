import type { FacebookGraphResponse } from '../../../types/facebookPages.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReceipt,
} from '../../../types/social.js';

/*** Maps redacted Facebook response information to exact receipts and retry-safe Social decisions. */
export const facebookPagesResponse = {
  isSuccessful: ({ status }: FacebookGraphResponse): boolean => status >= 200 && status < 300,
  getResourceId: (body: unknown): string | null => {
    const record = asRecord(body);
    return typeof record?.id === 'string'
      ? record.id
      : typeof record?.post_id === 'string'
        ? record.post_id
        : null;
  },
  createReceipt: (
    command: SocialActionCommand,
    authorizationRef: string,
    resourceId: string,
  ): SocialReceipt => ({
    receiptId: `facebook:${command.operationKey}:${resourceId}`,
    operationKey: command.operationKey,
    tenantId: command.tenantId,
    actorId: command.actorId,
    authorizationRef,
    target: command.target,
    resourceId,
  }),
  mapFailure: (response: FacebookGraphResponse): SocialProviderExecutionDecision => {
    const retryAfterSeconds = getRetryAfterSeconds(response.headers);
    if (response.status === 401 || getGraphErrorCode(response.body) === 190) {
      return { state: 'expired', diagnostic: { code: 'facebook-token-expired' } };
    }
    if (
      response.status === 429 ||
      [4, 17, 32, 613].includes(getGraphErrorCode(response.body) ?? -1)
    ) {
      return {
        state: 'rate-limited',
        diagnostic: {
          code: 'facebook-rate-limited',
          ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
        },
      };
    }
    if (response.status === 403) {
      return { state: 'denied', diagnostic: { code: 'facebook-access-denied' } };
    }
    if (response.status === 501) {
      return { state: 'unsupported', diagnostic: { code: 'facebook-operation-unsupported' } };
    }
    return { state: 'provider-failed', diagnostic: { code: `facebook-http-${response.status}` } };
  },
} as const;

/*** Reads Graph's OAuth error code without exposing its message, trace, or token details. */
const getGraphErrorCode = (body: unknown): number | undefined => {
  const response = asRecord(body);
  const error = asRecord(response?.error);
  return typeof error?.code === 'number' ? error.code : undefined;
};

/*** Converts a Retry-After response header into a bounded integer delay. */
const getRetryAfterSeconds = (
  headers: Readonly<Record<string, string>> | undefined,
): number | undefined => {
  const value = headers?.['retry-after'] ?? headers?.['Retry-After'];
  const seconds = value === undefined ? Number.NaN : Number(value);
  return Number.isInteger(seconds) && seconds >= 0 ? seconds : undefined;
};

/*** Narrows Graph JSON fragments to ordinary records without retaining provider payloads. */
const asRecord = (value: unknown): Readonly<Record<string, unknown>> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
