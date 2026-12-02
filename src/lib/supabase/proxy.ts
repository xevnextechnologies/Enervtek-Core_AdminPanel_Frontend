import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ACTIVITY_COOKIE, HEARTBEAT_INTERVAL_MS, IDLE_TIMEOUT_MS } from "@/lib/session-policy";
import { SESSION_COOKIE_OPTIONS, sessionCookie } from "./cookies";

export type SessionStatus = "anonymous" | "active" | "idle";

/** True when the last activity the server saw is too long ago (or missing or invalid). */
function idleExpired(request: NextRequest) {
  const last = Number(request.cookies.get(ACTIVITY_COOKIE)?.value);
  const now = Date.now();
  if (!Number.isFinite(last) || last <= 0 || last > now + 60_000) return true;
  return now - last > IDLE_TIMEOUT_MS + HEARTBEAT_INTERVAL_MS;
}

/**
 * Refresh the Supabase session for this request and report whether the user is logged in.
 * With `checkIdle`, a session idle for too long is ended here ("idle").
 *
 * Refreshed cookies are written to both the request (so the route that runs next sees the
 * new token) and the response (so the browser keeps it).
 */
export async function updateSession(
  request: NextRequest,
  { checkIdle }: { checkIdle: boolean },
): Promise<{ response: NextResponse; status: SessionStatus }> {
  let response = NextResponse.next({ request });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return { response, status: "anonymous" };
  }

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) {
          response.cookies.set(name, value, sessionCookie(options));
        }
      },
    },
  });

  // getClaims() verifies the token's signature (Supabase's public keys) and refreshes an
  // expired session. Don't put code between creating the client and this call.
  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims?.sub);
  if (!isAuthenticated) return { response, status: "anonymous" };

  if (checkIdle && idleExpired(request)) {
    // Revokes this session at Supabase too, so its refresh token can't be used again.
    await supabase.auth.signOut({ scope: "local" });
    request.cookies.delete(ACTIVITY_COOKIE);
    response.cookies.set(ACTIVITY_COOKIE, "", sessionCookie({ maxAge: 0 }));
    return { response, status: "idle" };
  }
  return { response, status: "active" };
}
