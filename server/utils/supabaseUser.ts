import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FastifyRequest } from "fastify";
import { env } from "../src/env.js";

export function supabaseUser(req: FastifyRequest): SupabaseClient {
  const authHeader = req.headers.authorization ?? "";

  const anonKey = env.SUPABASE_ANON_KEY;
  const url = env.SUPABASE_URL;

  return createClient(url, anonKey, {
    global: {
      headers: {
        apikey: anonKey,
        Authorization: authHeader,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
