"use client";

import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import {
  login,
  requestPasswordReset,
  setPassword,
  type FormState,
} from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";

const LINK_ERRORS: Record<string, string> = {
  link_invalid: "That link is invalid or has expired. Ask for a new one.",
  session_expired: "Your session has ended. Please log in again.",
  idle_timeout: "You were logged out after 30 minutes without activity. Please log in again.",
  no_access:
    "This account can't use the admin panel. Factory owners and operators use the EnervTek dashboard instead.",
  unknown_user: "This account isn't registered in EnervTek. Ask a system admin to create it.",
  inactive_user: "This account has been deactivated.",
};

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded text-faint hover:text-fg"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  const linkError = LINK_ERRORS[params.get("error") ?? ""];

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <FormError message={state.error ?? linkError} />
      <Field label="E-mail">
        {(p) => (
          <Input
            {...p}
            name="email"
            type="email"
            autoComplete="username"
            required
            autoFocus
            defaultValue={state.fields?.email}
            placeholder="you@enervtek.com"
          />
        )}
      </Field>
      <Field label="Password">
        {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" required />}
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-[13px] font-medium text-brand hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" loading={pending} className="h-10 w-full">
        Log in
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, {});

  if (state.success) {
    return (
      <div className="rounded-xl border border-ok/25 bg-ok-bg p-4 text-[13.5px] text-ok">
        <CheckCircle2 className="mb-2 size-5" />
        {state.success}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormError message={state.error} />
      <Field label="E-mail">
        {(p) => <Input {...p} name="email" type="email" autoComplete="username" required autoFocus />}
      </Field>
      <Button type="submit" loading={pending} className="h-10 w-full">
        Send reset link
      </Button>
    </form>
  );
}

export function SetPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setPassword, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormError message={state.error} />
      <Field label="New password" hint="8 to 72 characters.">
        {(p) => (
          <PasswordInput {...p} name="password" autoComplete="new-password" required minLength={8} maxLength={72} autoFocus />
        )}
      </Field>
      <Field label="Repeat the password">
        {(p) => <PasswordInput {...p} name="confirm" autoComplete="new-password" required />}
      </Field>
      <Button type="submit" loading={pending} className="h-10 w-full">
        Save password and continue
      </Button>
    </form>
  );
}
