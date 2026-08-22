import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

/**
 * Supabase admin client — uses service key for server-side operations.
 * Used for Realtime subscriptions and SSE log streaming.
 */
export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
