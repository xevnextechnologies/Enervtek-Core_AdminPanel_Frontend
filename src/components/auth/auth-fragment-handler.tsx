"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { establishSessionFromLink } from "@/app/(auth)/actions";

/**
 * Picks up the tokens Supabase puts in the URL fragment of invitation and recovery links
 * (`#access_token=…&refresh_token=…&type=invite`), hands them to the server once, and
 * removes them from the address bar and history straight away.
 */
export function AuthFragmentHandler() {
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || !window.location.hash) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const type = params.get("type");
    const errorDescription = params.get("error_description");
    if (!accessToken && !errorDescription) return;

    handled.current = true;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    if (errorDescription) {
      toast.error(
        errorDescription.includes("expired")
          ? "This link has expired. Ask for a new invitation or password reset."
          : errorDescription,
      );
      return;
    }
    if (!accessToken || !refreshToken) return;

    establishSessionFromLink({ accessToken, refreshToken }).then(({ ok }) => {
      if (!ok) {
        toast.error("This link is no longer valid. Ask for a new one.");
        return;
      }
      const mustChoosePassword = type === "invite" || type === "recovery";
      window.location.replace(mustChoosePassword ? "/set-password" : "/");
    });
  }, []);

  return null;
}
