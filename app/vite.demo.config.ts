import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

// A reproducible, browser-only public demo, independent of local .env files.
export default mergeConfig(base, defineConfig({
  envDir: false,
  define: {
    'import.meta.env.VITE_WINWIN_DEMO_ONLY': JSON.stringify('true'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
    'import.meta.env.VITE_ENABLE_WINWIN_SLICE_1B': JSON.stringify('false')
  }
}));
