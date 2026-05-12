import { createClient } from '@supabase/supabase-js';
import { config, hasSupabase } from './config.js';

let client = null;

export const getSupabase = () => {
  if (!hasSupabase) {
    return null;
  }

  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return client;
};
