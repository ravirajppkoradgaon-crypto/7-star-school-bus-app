import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://bzcwuryrpjjurcdmqesi.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dXgGQrzeu-uvfkvWX8ffNw_ouRNM1H3';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: window.localStorage
  }
});
