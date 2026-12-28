import { defineConfig } from 'vitest/config';

// Legacy formats dates with the default locale/timezone; pin both so legacy parity is deterministic.
process.env.TZ = 'America/New_York';
process.env.LANG = 'en_US.UTF-8';

export default defineConfig({
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
