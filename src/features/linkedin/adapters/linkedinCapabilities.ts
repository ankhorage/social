import type { LinkedinProviderAdapterOptions } from '../../../types/linkedin.js';
import type { SocialProviderCapability, SocialTargetRef } from '../../../types/social.js';

const roles = ['ADMINISTRATOR', 'DIRECT_SPONSORED_CONTENT_POSTER', 'CONTENT_ADMIN'] as const;

/*** Resolves fail-closed LinkedIn member and organization capabilities. */
export const linkedinCapabilities = {
  getAsync: async (
    target: SocialTargetRef,
    options: LinkedinProviderAdapterOptions,
  ): Promise<SocialProviderCapability | null> => {
    if (!isMatchingTarget(target, options)) return null;
    const roleAllowed = options.identity.kind !== 'organization' || (await hasRoleAsync(options));
    const enabled = options.access.communityManagement === 'confirmed' && roleAllowed;
    const scope = options.identity.kind === 'member' ? 'w_member_social' : 'w_organization_social';
    return {
      provider: 'linkedin',
      accountType: target.accountType,
      destinationType: target.destinationType,
      enabled,
      publishingAllowed: enabled,
      actions: [
        { kind: 'publish', requiredScopes: [scope] },
        ...(options.access.commentsAndReactions
          ? [
              { kind: 'comment' as const, requiredScopes: [scope] },
              { kind: 'react' as const, requiredScopes: [scope] },
            ]
          : []),
      ],
      contentTypes: ['text', 'link', 'image', 'video'],
      media: [
        {
          kind: 'image',
          contentTypes: ['image/jpeg', 'image/png', 'image/gif'],
          maxByteLength: 200_000_000,
        },
        {
          kind: 'video',
          contentTypes: ['video/mp4', 'video/quicktime'],
          maxByteLength: 5_000_000_000,
        },
      ],
      maxMediaItems: 1,
    };
  },
} as const;

/*** Verifies an approved Organization Access Control role for the host-provided identity. */
const hasRoleAsync = async (options: LinkedinProviderAdapterOptions): Promise<boolean> => {
  const { identity } = options;
  if (identity.kind !== 'organization') return false;
  try {
    const response = await options.transport.requestAsync({
      method: 'GET',
      url: '/rest/organizationAcls?q=roleAssignee&state=APPROVED&count=100',
      headers: { 'Linkedin-Version': options.apiVersion, 'X-Restli-Protocol-Version': '2.0.0' },
    });
    const { body } = response;
    if (
      response.status < 200 ||
      response.status >= 300 ||
      typeof body !== 'object' ||
      body === null ||
      !('elements' in body) ||
      !Array.isArray(body.elements)
    )
      return false;
    return body.elements.some((value) => isEligibleRole(value, identity));
  } catch {
    return false;
  }
};

/*** Validates one untrusted ACL record before comparing it with the authenticated organization identity. */
const isEligibleRole = (
  value: unknown,
  identity: Extract<LinkedinProviderAdapterOptions['identity'], { readonly kind: 'organization' }>,
): boolean => {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    !('organization' in value) ||
    !('roleAssignee' in value) ||
    !('state' in value) ||
    !('role' in value)
  )
    return false;
  const { organization, roleAssignee, state, role } = value;
  return (
    organization === identity.author &&
    roleAssignee === identity.member &&
    state === 'APPROVED' &&
    typeof role === 'string' &&
    roles.some((allowedRole) => allowedRole === role)
  );
};

/*** Matches the exact host-authenticated account and destination before any LinkedIn request. */
const isMatchingTarget = (
  target: SocialTargetRef,
  options: LinkedinProviderAdapterOptions,
): boolean =>
  target.provider === 'linkedin' &&
  target.accountId === options.identity.author &&
  target.destinationId === options.identity.author &&
  target.accountType === options.identity.kind &&
  target.destinationType === options.identity.kind;
