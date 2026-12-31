/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WINWIN_FORMAL_ONLY?: string;
  readonly VITE_WINWIN_DEMO_ONLY?: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1B?: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1C?: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1D?: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1E?: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1F?: string;
  readonly VITE_ENABLE_WINWIN_SLICE_1H?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window { __winwinFormalRedirect?: boolean; }
