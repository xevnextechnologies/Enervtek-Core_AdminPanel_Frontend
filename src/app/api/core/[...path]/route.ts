import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getAccessToken } from "@/lib/supabase/server";

/**
 * The browser's only way to enervtek-core (a "backend for frontend").
 *
 *   browser ── /api/core/<path> (same origin, session cookie) ──► here ── Bearer token ──► core /api/v1/<path>
 *
 * - The login token stays on the server: the session cookie is httpOnly.
 * - Only /api/v1/* can be reached; path segments are checked, so `..` can't escape it.
 * - Writes must come from this site (Origin check) and carry JSON, which blocks CSRF.
 * - Only a few headers go through; cookies are never forwarded to enervtek-core.
 * enervtek-core still checks the token and every permission itself.
 */

const SEGMENT = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/;
const MAX_BODY_BYTES = 1_048_576; // the same as enervtek-core's MAX_REQUEST_BODY_BYTES
const TIMEOUT_MS = 20_000;

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message, details: {} } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) return origin === request.nextUrl.origin;
  // Browsers always send Origin on cross-site writes; without it, fall back to Fetch Metadata.
  const site = request.headers.get("sec-fetch-site");
  return site === null || site === "same-origin";
}

async function forward(request: NextRequest, ctx: RouteContext<"/api/core/[...path]">) {
  const { path } = await ctx.params;
  if (!path.length || path.length > 8 || !path.every((s) => SEGMENT.test(s) && s !== "..")) {
    return errorResponse(404, "not_found", "Not found.");
  }

  const method = request.method;
  const writes = method !== "GET" && method !== "HEAD";
  if (writes && !isSameOrigin(request)) {
    return errorResponse(403, "forbidden", "Cross-site requests are not allowed.");
  }

  let body: string | undefined;
  if (writes) {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_BYTES) return errorResponse(413, "payload_too_large", "Request too large.");
    body = await request.text();
    if (body.length > MAX_BODY_BYTES) return errorResponse(413, "payload_too_large", "Request too large.");
    if (body && !request.headers.get("content-type")?.startsWith("application/json")) {
      return errorResponse(415, "unsupported_media_type", "Requests must be JSON.");
    }
  }

  const token = await getAccessToken();
  if (!token) return errorResponse(401, "not_authenticated", "Your session has ended. Please log in again.");

  const target = `${env().CORE_API_URL}/api/v1/${path.join("/")}${request.nextUrl.search}`;
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body || undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return errorResponse(502, "core_unreachable", "The EnervTek server can't be reached right now.");
  }

  const headers = new Headers({ "Cache-Control": "no-store" });
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  const etag = upstream.headers.get("etag");
  if (etag) headers.set("ETag", etag);

  if (upstream.status === 204 || upstream.status === 304) {
    return new NextResponse(null, { status: upstream.status, headers });
  }
  return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
