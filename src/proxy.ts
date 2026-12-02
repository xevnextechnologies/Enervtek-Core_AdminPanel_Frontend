import { NextResponse, type NextRequest } from "next/server";
import { ACTIVITY_COOKIE, HEARTBEAT_PATH, IDLE_TIMEOUT_MINUTES } from "@/lib/session-policy";
import { sessionCookie } from "@/lib/supabase/cookies";
import { updateSession } from "@/lib/supabase/proxy";

/** Pages anyone may open. Everything else needs a login. */
const PUBLIC_PATHS = ["/login", "/forgot-password", "/auth/callback", "/auth/signout"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message, details: {} } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Whether this request shows that a person is using the panel. Background reads (data
 * polling, link prefetches) don't count, so an open but unused tab still times out.
 */
function isActivity(request: NextRequest, apiLike: boolean) {
  if (request.method !== "GET" && request.method !== "HEAD") return true; // saves, actions, heartbeat
  if (apiLike) return false;
  const h = request.headers;
  const prefetch =
    h.has("next-router-prefetch") ||
    h.has("next-router-segment-prefetch") ||
    h.get("purpose") === "prefetch" ||
    (h.get("sec-purpose") ?? "").includes("prefetch");
  return !prefetch;
}

/**
 * Runs before every page and API call: refreshes the login session, ends it after
 * inactivity, sends logged-out visitors to /login, and keeps logged-in ones away from it.
 *
 * This is only the first gate. The API route and the app layout check the session again,
 * and enervtek-core verifies every token and permission itself.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const apiLike = pathname.startsWith("/api/") || pathname === HEARTBEAT_PATH;
  const checkIdle = !isPublic(pathname);
  const { response, status } = await updateSession(request, { checkIdle });

  // Only where the idle check ran: otherwise opening /login would revive an idle session.
  if (status === "active" && checkIdle && isActivity(request, apiLike)) {
    response.cookies.set(ACTIVITY_COOKIE, String(Date.now()), sessionCookie());
  }

  if (status === "idle") {
    if (apiLike) {
      return withCookies(
        jsonError(401, "idle_timeout", `You were logged out after ${IDLE_TIMEOUT_MINUTES} minutes without activity.`),
        response,
      );
    }
    const login = new URL("/login", request.url);
    login.searchParams.set("error", "idle_timeout");
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(login), response);
  }

  // The page's "still here" call: the activity cookie set above is all it needs.
  if (pathname === HEARTBEAT_PATH) {
    if (request.method !== "POST") return jsonError(405, "method_not_allowed", "Method not allowed.");
    if (status !== "active") {
      return withCookies(jsonError(401, "not_authenticated", "Your session has ended. Please log in again."), response);
    }
    return withCookies(new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } }), response);
  }

  // API calls answer 401 themselves (JSON, not a redirect).
  if (apiLike) return response;

  if (status !== "active" && !isPublic(pathname)) {
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(login), response);
  }

  if (status === "active" && (pathname === "/login" || pathname === "/forgot-password")) {
    return withCookies(NextResponse.redirect(new URL("/", request.url)), response);
  }

  return response;
}

/** Carry refreshed session cookies over to a redirect. */
function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

export const config = {
  matcher: [
    // Everything except static files and images.
    "/((?!_next/static|_next/image|favicon.ico|brand/|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
