import type { PinterestProviderOptions } from '../../../types/pinterest.js';
import type { SocialTargetRef } from '../../../types/social.js';

/*** Confirms the authenticated account can still access the exact public Board and optional Section. */
export const isEligiblePinterestDestinationAsync = async (
  target: SocialTargetRef,
  authorizationRef: string,
  options: PinterestProviderOptions,
): Promise<boolean> => {
  const [boardId, sectionId] = target.destinationId.split('/');
  const board = await options.transport.requestAsync({
    method: 'GET',
    path: `/v5/boards/${boardId ?? ''}`,
    authorizationRef,
  });
  if (board.status < 200 || board.status >= 300 || record(board.body).privacy !== 'public')
    return false;
  if (sectionId === undefined) return true;
  const section = await options.transport.requestAsync({
    method: 'GET',
    path: `/v5/boards/${boardId ?? ''}/sections/${sectionId}`,
    authorizationRef,
  });
  return section.status >= 200 && section.status < 300 && record(section.body).id === sectionId;
};

/*** Narrows provider response payloads without trusting their untyped fields. */
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
