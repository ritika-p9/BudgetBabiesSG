// lib/supabase.mjs — Supabase clients.
// Two clients: a read-only anon client (safe for serving the public site)
// and a service-role client (server-only; bypasses RLS for writes).
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;

export function anonClient() {
  return createClient(url, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false }
  });
}

export function serviceClient() {
  return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
  });
}
