import { releaseConfig } from './release-config.mjs';
import { defineConfig } from 'vite';
// The shared Chess rules in server/ must use the app's own chess.js, also when the server's packages are installed.
export default defineConfig({ ...releaseConfig, base: '/', resolve: { dedupe: ['chess.js'] } });
