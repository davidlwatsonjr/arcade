import { MAX_SAVE_BYTES } from './save-limits.mjs';
export { MAX_SAVE_BYTES };
const LEGACY_MAX_SAVE_BYTES = 65_536;
// The full JSON request adds only baseRevision and value framing.
export const MAX_BODY_BYTES = MAX_SAVE_BYTES + 8_464;
const allowedProfile = new Set(['profile-preferences', 'profile-lobby', 'profile-stats']);
const gamePattern = /^game-[a-z0-9](?:[a-z0-9-]{0,70}[a-z0-9])?$/;

export function validSaveKey(key) {return allowedProfile.has(key) || gamePattern.test(key);}

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export function parseRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new HttpError(400, 'bad_revision', 'baseRevision must be a nonnegative integer');
  return value;
}

export function validateSaveRequest(body, maxBytes = MAX_SAVE_BYTES) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.hasOwn(body, 'value'))
    throw new HttpError(400, 'bad_request', 'Expected a JSON object with value and baseRevision');
  const baseRevision = parseRevision(body.baseRevision);
  if (body.value === undefined) throw new HttpError(400, 'bad_request', 'value is required');
  const encoded = JSON.stringify(body.value);
  if (encoded === undefined) throw new HttpError(400, 'bad_request', 'value is required');
  const bytes = Buffer.byteLength(encoded, 'utf8');
  // Only the existing string-based client envelope may exceed the legacy cap.
  // Arbitrary large objects/arrays can expand substantially in Firestore.
  const value = body.value;
  const stringEnvelope = value && typeof value === 'object' &&
    Object.keys(value).length === 3 && value.schemaVersion === 1 &&
    typeof value.storageKey === 'string' && value.storageKey.length <= 128 &&
    typeof value.json === 'string';
  const limit = stringEnvelope ? maxBytes : Math.min(maxBytes, LEGACY_MAX_SAVE_BYTES);
  if (bytes > limit)
    throw new HttpError(413, 'save_too_large', `Save exceeds ${limit} bytes`);
  return { value, baseRevision, bytes };
}
