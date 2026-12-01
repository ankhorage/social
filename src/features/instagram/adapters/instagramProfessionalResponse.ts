import type {
  InstagramProfessionalProviderOptions,
  InstagramProfessionalRequest,
  InstagramProfessionalResponse,
} from '../../../types/instagramProfessional.js';
import type {
  SocialActionCommand,
  SocialProviderExecutionDecision,
  SocialReceipt,
} from '../../../types/social.js';

/*** Translate Instagram provider responses into redacted receipts and Social decisions. */
export const instagramProfessionalResponse = {
  requestAsync: (
    options: InstagramProfessionalProviderOptions,
    request: InstagramProfessionalRequest,
  ): Promise<InstagramProfessionalResponse> => options.transport.requestAsync(request),
  getIdentifier: (body: unknown, key: 'id' | 'status_code'): string | null =>
    getIdentifier(body, key),
  createReceipt: (
    command: SocialActionCommand,
    authorizationRef: string,
    resourceId: string,
  ): SocialReceipt => createReceipt(command, authorizationRef, resourceId),
  mapResponse: (response: InstagramProfessionalResponse): SocialProviderExecutionDecision =>
    mapResponse(response),
  ambiguous: (code: string) => ambiguous(code),
  failed: (code: string) => failed(code),
  unsupported: () => unsupported(),
  containerDiagnostic: (status: string) => containerDiagnostic(status),
} as const;

/*** Extract one string field from an opaque provider JSON response. */
const getIdentifier = (body: unknown, key: 'id' | 'status_code'): string | null => {
  const record = asRecord(body);
  const value = key === 'id' ? record?.id : record?.status_code;
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
};

/*** Narrow opaque provider data to a record before reading documented response fields. */
const asRecord = (value: unknown): Readonly<Record<string, unknown>> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;

/*** Build an exact operation-bound receipt after a provider returns a stable resource identifier. */
const createReceipt = (
  command: SocialActionCommand,
  authorizationRef: string,
  resourceId: string,
): SocialReceipt => ({
  receiptId: `instagram:${resourceId}`,
  operationKey: command.operationKey,
  tenantId: command.tenantId,
  actorId: command.actorId,
  authorizationRef,
  target: command.target,
  resourceId,
});

/*** Translate provider HTTP outcomes to Social's typed, redacted failure vocabulary. */
const mapResponse = (response: InstagramProfessionalResponse): SocialProviderExecutionDecision =>
  response.status === 401
    ? { state: 'expired', diagnostic: { code: diagnosticCode(response) } }
    : response.status === 403
      ? { state: 'denied', diagnostic: { code: diagnosticCode(response) } }
      : response.status === 429
        ? {
            state: 'rate-limited',
            diagnostic: { code: diagnosticCode(response), retryAfterSeconds: retryAfter(response) },
          }
        : failed(diagnosticCode(response));

/*** Map a stored or remote uncertainty to a retry-safe, no-second-effect decision. */
const ambiguous = (
  code: string,
): { readonly state: 'ambiguous'; readonly diagnostic: { readonly code: string } } => ({
  state: 'ambiguous',
  diagnostic: { code },
});

/*** Map a redacted provider failure without returning response text, credentials, or raw errors. */
const failed = (
  code: string,
): { readonly state: 'provider-failed'; readonly diagnostic: { readonly code: string } } => ({
  state: 'provider-failed',
  diagnostic: { code },
});

/*** Return the standard unsupported result without invoking an unapproved provider endpoint. */
const unsupported = (): { readonly state: 'unsupported' } => ({ state: 'unsupported' });

/*** Convert a container lifecycle value to a stable diagnostic code. */
const containerDiagnostic = (status: string): string => `container-${status.toLowerCase()}`;

/*** Construct a redacted provider code from the HTTP status only. */
const diagnosticCode = (response: InstagramProfessionalResponse): string =>
  `instagram-http-${response.status}`;

/*** Respect a numeric Retry-After response header when Meta provides one. */
const retryAfter = (response: InstagramProfessionalResponse): number | undefined => {
  const value = response.headers?.['retry-after'];
  return value === undefined || !/^\d+$/.test(value) ? undefined : Number(value);
};
