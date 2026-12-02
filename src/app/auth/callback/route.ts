import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient, markSessionActive } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

/**
 * Where Supabase sends password-reset links (PKCE flow): swap the one-time code for a
 * session, then continue to `next` (only paths on this site are allowed).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code && code.length <= 512) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await markSessionActive();
      return NextResponse.redirect(new URL(next, origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=link_invalid", origin));
}
