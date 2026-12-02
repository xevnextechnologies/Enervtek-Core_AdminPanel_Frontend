"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_PATH,
  IDLE_TIMEOUT_MINUTES,
  IDLE_TIMEOUT_MS,
  IDLE_WARNING_MS,
} from "@/lib/session-policy";

/** Shared by every open tab, so working in one tab keeps the others logged in too. */
const LAST_ACTIVITY_KEY = "enervtek-admin:last-activity";
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
const WRITE_EVERY_MS = 5_000;

function formatCountdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Logs the person out after IDLE_TIMEOUT_MS without input, warning IDLE_WARNING_MS before.
 * Times are compared with the clock rather than counted down, so a computer that was asleep
 * is logged out as soon as it wakes. The server enforces the same limit (src/proxy.ts);
 * the heartbeat keeps its clock in step while the person works without saving anything.
 */
export function IdleGuard() {
  const [remaining, setRemaining] = useState<number | null>(null);
  const memory = useRef(0); // fallback when localStorage is unavailable
  const lastWrite = useRef(0);
  const lastBeat = useRef(0);
  const ending = useRef(false);

  const readLast = useCallback(() => {
    try {
      const v = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
      if (Number.isFinite(v) && v > 0) return Math.max(v, memory.current);
    } catch {}
    return memory.current;
  }, []);

  const end = useCallback(() => {
    if (ending.current) return;
    ending.current = true;
    // A full page load, so nothing from the session stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/auth/signout?reason=idle_timeout");
  }, []);

  const heartbeat = useCallback(() => {
    lastBeat.current = Date.now();
    fetch(HEARTBEAT_PATH, { method: "POST", credentials: "same-origin", cache: "no-store" })
      .then((res) => {
        if (res.status === 401) end();
      })
      .catch(() => {}); // offline: the next activity tries again
  }, [end]);

  const record = useCallback(
    (force = false) => {
      if (ending.current) return;
      const now = Date.now();
      // An event after the deadline (e.g. the first key press after waking) doesn't count.
      if (now - readLast() >= IDLE_TIMEOUT_MS) return end();
      if (force || now - lastWrite.current >= WRITE_EVERY_MS) {
        lastWrite.current = now;
        memory.current = now;
        try {
          localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        } catch {}
        setRemaining(null);
      }
      if (force || now - lastBeat.current >= HEARTBEAT_INTERVAL_MS) heartbeat();
    },
    [end, heartbeat, readLast],
  );

  useEffect(() => {
    // Loading the page is activity, and the server has just recorded it.
    const now = Date.now();
    memory.current = now;
    lastWrite.current = now;
    lastBeat.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {}

    const check = () => {
      if (ending.current) return;
      const idle = Date.now() - readLast();
      if (idle >= IDLE_TIMEOUT_MS) end();
      else setRemaining(idle >= IDLE_TIMEOUT_MS - IDLE_WARNING_MS ? IDLE_TIMEOUT_MS - idle : null);
    };
    const onActivity = () => record();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    for (const e of EVENTS) window.addEventListener(e, onActivity, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, 1000);
    return () => {
      for (const e of EVENTS) window.removeEventListener(e, onActivity, { capture: true });
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [end, readLast, record]);

  return (
    <Dialog
      open={remaining !== null}
      onOpenChange={(open) => {
        if (!open) record(true);
      }}
      size="sm"
      title="Are you still there?"
      description={`For security, you're logged out after ${IDLE_TIMEOUT_MINUTES} minutes without activity.`}
      footer={
        <>
          <Button variant="secondary" onClick={end}>
            Log out now
          </Button>
          <Button onClick={() => record(true)} autoFocus>
            Stay logged in
          </Button>
        </>
      }
    >
      <p className="text-[13.5px]">
        You&apos;ll be logged out in{" "}
        <span className="num font-semibold" aria-hidden>
          {formatCountdown(remaining ?? 0)}
        </span>
        <span className="sr-only">less than {Math.ceil((remaining ?? 0) / 60_000)} minutes</span>.
      </p>
    </Dialog>
  );
}
