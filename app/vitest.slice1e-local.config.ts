import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['integration/slice1e.local.ts'], testTimeout: 20_000, hookTimeout: 20_000 } });
