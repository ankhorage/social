import type { PinterestAccessTier, PinterestTransportResponse } from '../../../types/pinterest.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReceipt,
} from '../../../types/social.js';

/*** Maps redacted Pinterest responses into safe provider decisions and authoritative receipts. */
export const pinterestResponse = {
  createReceipt: (
    command: SocialActionCommand,
    authorizationRef: string,
    pin: unknown,
    accessTier: PinterestAccessTier,
  ): SocialReceipt => ({
    receiptId: text(record(pin).id),
    operationKey: command.operationKey,
    tenantId: command.tenantId,
    actorId: command.actorId,
    authorizationRef,
    target: command.target,
    resourceId: text(record(pin).id),
    ...(accessTier === 'standard' && text(record(pin).link).length > 0
      ? { resourceUrl: text(record(pin).link) }
      : {}),
  }),
  failure: (response: PinterestTransportResponse): SocialProviderExecutionDecision =>
    response.status === 429
      ? { state: 'rate-limited', diagnostic: pinterestResponse.rateLimit(response) }
      : response.status === 401
        ? { state: 'expired', diagnostic: { code: 'pinterest-authorization-expired' } }
        : { state: 'provider-failed', diagnostic: { code: 'pinterest-write-rejected' } },
  rateLimit: (response: PinterestTransportResponse) => ({
    code: 'pinterest-rate-limited',
    ...(response.retryAfterSeconds === undefined
      ? {}
      : { retryAfterSeconds: response.retryAfterSeconds }),
  }),
} as const;

/*** Narrows provider response payloads without trusting untyped fields. */
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/*** Preserves only string-valued provider fields for a receipt. */
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
