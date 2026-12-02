/**
 * How long a login lasts. Shared by the server (src/proxy.ts) and the browser (IdleGuard).
 *
 * - Every session cookie is a browser-session cookie (no Max-Age), so closing the browser
 *   logs the person out.
 * - After IDLE_TIMEOUT_MS without activity the session ends, on the server as well as in
 *   the page, even if the tab stays open or the computer was asleep.
 */
export const IDLE_TIMEOUT_MS = 30 * 60_000;

/** The page warns this long before logging out, with a button to stay logged in. */
export const IDLE_WARNING_MS = 2 * 60_000;

/**
 * While the person is active, the page tells the server at most this often. The server
 * allows this much extra on top of IDLE_TIMEOUT_MS, so it never ends a session the page
 * still considers active.
 */
export const HEARTBEAT_INTERVAL_MS = 60_000;

/** httpOnly cookie with the time of the last activity the server saw (ms since epoch). */
export const ACTIVITY_COOKIE = "enervtek-admin-active";

/** The page's "still here" call; answered by src/proxy.ts. */
export const HEARTBEAT_PATH = "/auth/activity";

export const IDLE_TIMEOUT_MINUTES = IDLE_TIMEOUT_MS / 60_000;
