// Shared by the browser serializer and API. Leave headroom below Firestore's
// 1 MiB document and single-field limits for metadata, keys and encoding.
export const MAX_SAVE_BYTES = 900 * 1024;
