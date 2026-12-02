import type { CookieOptions, CookieOptionsWithName } from "@supabase/ssr";

/**
 * The Supabase session lives in cookies that page scripts can't read (httpOnly): the
 * browser never runs a Supabase client, so it never needs the tokens. Logins, refreshes and
 * every API call happen on the server.
 */
export const SESSION_COOKIE_ATTRIBUTES = {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
} as const;

export const SESSION_COOKIE_OPTIONS: CookieOptionsWithName = {
  name: "enervtek-admin-auth",
  ...SESSION_COOKIE_ATTRIBUTES,
};

/**
 * Options for writing a session cookie. Supabase asks for a 400-day lifetime; dropping
 * Max-Age and Expires turns it into a browser-session cookie, so closing the browser logs
 * the person out. Deletions (Max-Age 0) are kept as they are.
 */
export function sessionCookie(options: CookieOptions = {}): CookieOptions {
  const { maxAge, expires, ...rest } = options;
  const deleting = maxAge === 0 || (expires instanceof Date && expires.getTime() <= Date.now());
  return { ...rest, ...SESSION_COOKIE_ATTRIBUTES, ...(deleting ? { maxAge: 0 } : {}) };
}
