import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['integration/coreFactRead.local.ts'],
    testTimeout: 20_000,
    hookTimeout: 20_000,
    fileParallelism: false
  }
});
