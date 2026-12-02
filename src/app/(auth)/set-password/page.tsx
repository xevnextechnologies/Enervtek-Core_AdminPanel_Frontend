import type { Metadata } from "next";
import { SetPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Choose a password" };

export default function SetPasswordPage() {
  return (
    <>
      <h1 className="text-[24px] font-bold">Choose a password</h1>
      <p className="mt-1 mb-7 text-[14px] text-muted">
        You&apos;ll use it with your e-mail to log in from now on.
      </p>
      <SetPasswordForm />
    </>
  );
}
