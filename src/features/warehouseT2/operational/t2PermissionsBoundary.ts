/**
 * F2-T2-INT-01. Safe client/server transport contract for the existing
 * t2-permissions Edge Function permission.check operation.
 *
 * This module intentionally makes NO network request and stores no token.
 * An affirmative reply is advisory UI data; permission for a mutation MUST
 * be verified afresh in the private PostgreSQL command executed by the server.
 */
export const T2_PERMISSION_ACTIONS = [
  'transfer.record',
  'empty.record',
  'return.release',
  'departure.approve',
  'load.create_next',
] as const;

export type T2PermissionAction = typeof T2_PERMISSION_ACTIONS[number];

const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const permittedActions: ReadonlySet<string> = new Set(T2_PERMISSION_ACTIONS);

export type T2PermissionCheckRequest = {
  readonly operation: 'permission.check';
  readonly payload: {
    readonly load_id: string;
    readonly action_code: T2PermissionAction;
  };
};

export type T2PermissionCheckDecision =
  | { readonly status: 'allowed'; readonly requestId: string }
  | { readonly status: 'denied'; readonly requestId: string }
  | { readonly status: 'unavailable'; readonly requestId: null; readonly reason: 'invalid_response' | 'backend_error' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

/**
 * No actor/user ID is allowed in this request. Identity comes from a JWT
 * validated by Supabase Auth in the server, never from client state.
 */
export function createT2PermissionCheckRequest(loadId: string, action: T2PermissionAction): T2PermissionCheckRequest {
  if (!isUuid(loadId)) throw new TypeError('Invalid T2 load UUID');
  if (!permittedActions.has(action)) throw new TypeError('Unknown T2 action');
  return { operation: 'permission.check', payload: { load_id: loadId, action_code: action } };
}

/** Fail closed on malformed, incomplete, or non-boolean responses. */
export function parseT2PermissionCheckDecision(body: unknown): T2PermissionCheckDecision {
  if (!isRecord(body) || body.ok !== true || !isUuid(body.request_id) || typeof body.permitted !== 'boolean') {
    return { status: 'unavailable', requestId: null, reason: isRecord(body) && body.ok === false ? 'backend_error' : 'invalid_response' };
  }
  return { status: body.permitted ? 'allowed' : 'denied', requestId: body.request_id };
}

/** Client-side state can never authorize a critical operation. */
export function canT2ClientCommitCriticalOperation(_decision: T2PermissionCheckDecision): false {
  return false;
}
