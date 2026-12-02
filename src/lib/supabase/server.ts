import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { SESSION_COOKIE_ATTRIBUTES, SESSION_COOKIE_OPTIONS } from "./cookies";

/**
 * A Supabase client bound to this request's cookies. Use it in Server Components, Server
 * Actions and Route Handlers. Server Components can't write cookies; the proxy refreshes
 * the session before they run, so the ignored write is harmless there.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = env();

  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) {
            cookieStore.set(name, value, { ...options, ...SESSION_COOKIE_ATTRIBUTES });
          }
        } catch {
          // Called from a Server Component: cookies are read-only there (see above).
        }
      },
    },
  });
}

/** The current access token, or null. enervtek-core verifies the token itself. */
export async function getAccessToken(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
