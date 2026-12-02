import type { CookieOptionsWithName } from "@supabase/ssr";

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
