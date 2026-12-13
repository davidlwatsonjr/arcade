export const MAX_SAVE_BYTES = 65_536;
export const MAX_BODY_BYTES = 74_000;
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
  if (encoded === undefined || Buffer.byteLength(encoded, 'utf8') > maxBytes)
    throw new HttpError(413, 'save_too_large', `Save exceeds ${maxBytes} bytes`);
  return { value: body.value, baseRevision, bytes: Buffer.byteLength(encoded, 'utf8') };
}
