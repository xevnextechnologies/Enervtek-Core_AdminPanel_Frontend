"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { fetchMe } from "@/lib/core/server";
import { env } from "@/lib/env";
import { createSupabaseServerClient, endSession, markSessionActive } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

export interface FormState {
  error?: string;
  success?: string;
  fields?: Record<string, string>;
}

const email = z.email("Enter a valid e-mail address.").max(254).transform((v) => v.trim().toLowerCase());
// Supabase uses bcrypt, which ignores anything past 72 bytes (same limit as enervtek-core).
const newPassword = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use at most 72 characters.");

/** Why enervtek-core refused a freshly logged-in account, in plain words. */
const ACCESS_ERRORS: Record<string, string> = {
  forbidden:
    "This account can't use the admin panel. Factory owners and operators use the EnervTek dashboard instead.",
  unknown_user: "This account isn't registered in EnervTek. Ask a system admin to create it.",
  inactive_user: "This account has been deactivated.",
  core_unreachable: "The EnervTek server can't be reached right now. Try again in a moment.",
};

// --- Log in / out ------------------------------------------------------------------------------

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(200),
  next: z.string().max(2048).optional(),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form.", fields: { email: String(formData.get("email") ?? "") } };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.session) {
    // One message for every failure, so the form doesn't reveal which e-mails exist.
    const tooMany = error?.status === 429;
    return {
      error: tooMany ? "Too many attempts. Wait a minute and try again." : "Incorrect e-mail or password.",
      fields: { email: parsed.data.email },
    };
  }

  // Supabase accepts any of its users; only enervtek-core knows who may use the admin panel.
  const me = await fetchMe(data.session.access_token);
  if (!me.ok) {
    await supabase.auth.signOut();
    return {
      error: ACCESS_ERRORS[me.code] ?? me.message,
      fields: { email: parsed.data.email },
    };
  }

  await markSessionActive();
  redirect(safeNextPath(parsed.data.next));
}

export async function logout() {
  await endSession();
  redirect("/login");
}

// --- Password reset ----------------------------------------------------------------------------

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = email.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${env().APP_URL}/auth/callback?next=/set-password`,
  });
  // The same answer whether or not the account exists.
  return {
    success: "If an account exists for this e-mail, a link to choose a new password is on its way.",
  };
}

const setPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "The passwords don't match.", path: ["confirm"] });

export async function setPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = setPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login?error=session_expired");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      error:
        error.code === "same_password"
          ? "Choose a password that's different from your current one."
          : error.code === "weak_password"
            ? "This password is too weak. Use a longer one with more variety."
            : "The password couldn't be saved. Your link may have expired; ask for a new one.",
    };
  }
  redirect("/");
}

// --- Invitation and recovery links -------------------------------------------------------------

const tokensSchema = z.object({
  accessToken: z.string().min(20).max(8192),
  refreshToken: z.string().min(1).max(1024),
});

/**
 * Supabase invitation links (sent by enervtek-core) put the new user's tokens in the URL
 * fragment, which only the browser sees. The page hands them over once; the session is
 * then kept in httpOnly cookies like any other login.
 */
export async function establishSessionFromLink(input: {
  accessToken: string;
  refreshToken: string;
}): Promise<{ ok: boolean }> {
  const parsed = tokensSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.setSession({
    access_token: parsed.data.accessToken,
    refresh_token: parsed.data.refreshToken,
  });
  if (error) return { ok: false };
  await markSessionActive();
  return { ok: true };
}
