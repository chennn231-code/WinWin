import { createClient } from '@supabase/supabase-js';
import { captureConfirmationReturn, isRecoveryCallback } from '../core-mvp/callbackLocation';

export let confirmationReturn = typeof window === 'undefined' ? null : captureConfirmationReturn(window.location,window.history,import.meta.env.BASE_URL);

export function takeConfirmationReturn(){const value=confirmationReturn;confirmationReturn=null;return value;}
export const recoveryReturn=typeof window!=='undefined' && isRecoveryCallback(new URL(window.location.href),import.meta.env.BASE_URL);

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    '缺少 Supabase 前端環境變數請設定 VITE_SUPABASE_URL 與 VITE_SUPABASE_PUBLISHABLE_KEY'
  );
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: url => isRecoveryCallback(url,import.meta.env.BASE_URL)
  }
});
