import { NextResponse, type NextRequest } from "next/server";
import { endSession } from "@/lib/supabase/server";

const REASONS = new Set(["no_access", "unknown_user", "inactive_user", "session_expired", "idle_timeout"]);

/**
 * Ends the session when enervtek-core refuses an account that Supabase still accepts (for
 * example after it was deactivated), or when the page logs out after inactivity, so the
 * person isn't bounced between pages. Server Components can't clear cookies, hence this
 * small route.
 */
export async function GET(request: NextRequest) {
  await endSession();
  const reason = request.nextUrl.searchParams.get("reason") ?? "";
  const target = new URL("/login", request.nextUrl.origin);
  if (REASONS.has(reason)) target.searchParams.set("error", reason);
  return NextResponse.redirect(target);
}
