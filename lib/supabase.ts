import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)?.trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes("your-supabase") &&
    !supabaseKey.includes("your-anon")
);

let cachedClient: SupabaseClient | null = null;
let supabaseCooldownUntil = 0;

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (Date.now() < supabaseCooldownUntil) {
    return Promise.reject(new Error("Supabase temporarily bypassed during cooldown"));
  }
  const timeoutSignal = AbortSignal.timeout(3500);
  const combinedSignal = init?.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;

  return fetch(input, { ...init, signal: combinedSignal }).catch((err) => {
    supabaseCooldownUntil = Date.now() + 15_000;
    throw err;
  });
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (Date.now() < supabaseCooldownUntil) return null;
  if (!cachedClient && supabaseUrl && supabaseKey) {
    cachedClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: fetchWithTimeout,
      },
    });
  }
  return cachedClient;
}
