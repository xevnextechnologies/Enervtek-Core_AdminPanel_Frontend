import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Pages anyone may open. Everything else needs a login. */
const PUBLIC_PATHS = ["/login", "/forgot-password", "/auth/callback"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Runs before every page and API call: refreshes the login session, sends logged-out
 * visitors to /login, and keeps logged-in ones away from it.
 *
 * This is only the first gate. The API route and the app layout check the session again,
 * and enervtek-core verifies every token and permission itself.
 */
export async function proxy(request: NextRequest) {
  const { response, isAuthenticated } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  // API calls answer 401 themselves (JSON, not a redirect).
  if (pathname.startsWith("/api/")) return response;

  if (!isAuthenticated && !isPublic(pathname)) {
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(login), response);
  }

  if (isAuthenticated && (pathname === "/login" || pathname === "/forgot-password")) {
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
