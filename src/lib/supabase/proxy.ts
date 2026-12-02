import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_ATTRIBUTES, SESSION_COOKIE_OPTIONS } from "./cookies";

/**
 * Refresh the Supabase session for this request and report whether the user is logged in.
 *
 * Refreshed cookies are written to both the request (so the route that runs next sees the
 * new token) and the response (so the browser keeps it).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return { response, isAuthenticated: false };
  }

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) {
          response.cookies.set(name, value, { ...options, ...SESSION_COOKIE_ATTRIBUTES });
        }
      },
    },
  });

  // getClaims() verifies the token's signature (Supabase's public keys) and refreshes an
  // expired session. Don't put code between creating the client and this call.
  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims?.sub);
  return { response, isAuthenticated };
}
