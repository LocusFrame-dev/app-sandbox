import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { createServeOptions, loadDevEnv, needsServeOptions } from './dev-server.js';

// Function form: ports and the proxy are resolved only for dev/preview, so a
// bad API_PORT (e.g. `0`) never blocks `vite build` or the unit tests.
export default defineConfig(({ command, mode }) => {
  const serve = needsServeOptions({ command, mode }) ? createServeOptions(loadDevEnv()) : undefined;
  return {
    plugins: [react()],
    ...(serve ? { server: serve, preview: serve } : {}),
    test: {
      environment: 'happy-dom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
