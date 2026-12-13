import { build, loadEnv } from 'vite';

const env = loadEnv('production', process.cwd());
if (env.VITE_ARCADE_PUSH_PUBLIC_KEY) {
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      lib: { entry: 'src/multiplayer/pushWorker.ts', name: 'ArcadePushWorker', formats: ['iife'], fileName: () => 'arcade-push-sw.js' },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
}
