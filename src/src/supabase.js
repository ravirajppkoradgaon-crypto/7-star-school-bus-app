import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://bzcwuryrpjjurcdmqesi.supabase.co';

const SUPABASE_KEY = 'YOUR_ANON_KEY';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);
