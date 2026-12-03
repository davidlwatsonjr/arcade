import type { CloudVersion } from './local';

export function saveAction(local: string | null, baseline: CloudVersion, remote: CloudVersion) {
  if (local === remote.json) return 'current';
  if (local === null || local === baseline.json) return 'download';
  if (remote.json === baseline.json) return 'upload';
  return 'conflict';
}
