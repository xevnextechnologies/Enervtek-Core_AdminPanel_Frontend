import "server-only";
import { env } from "@/lib/env";
import { getAccessToken } from "@/lib/supabase/server";
import type { Me } from "@/lib/api/types";

const TIMEOUT_MS = 15_000;

export type CoreResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; message: string };

/** Call enervtek-core from the server with the given token (or the session's). */
export async function coreFetch<T>(
  path: string,
  init: RequestInit & { token?: string | null } = {},
): Promise<CoreResult<T>> {
  const token = init.token === undefined ? await getAccessToken() : init.token;
  if (!token) return { ok: false, status: 401, code: "not_authenticated", message: "Not logged in." };

  const { token: _ignored, ...rest } = init;
  void _ignored;
  try {
    const res = await fetch(`${env().CORE_API_URL}${path}`, {
      ...rest,
      headers: { Accept: "application/json", ...rest.headers, Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.ok) return { ok: true, status: res.status, data: body as T };
    return {
      ok: false,
      status: res.status,
      code: body?.error?.code ?? "http_error",
      message: body?.error?.message ?? `Request failed (${res.status}).`,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "core_unreachable",
      message: "The EnervTek server can't be reached right now.",
    };
  }
}

export function fetchMe(token?: string | null) {
  return coreFetch<Me>("/api/v1/me", { token });
}
