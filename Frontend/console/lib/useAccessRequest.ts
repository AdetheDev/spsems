"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";

export type RequestState = { status: "waiting" | "approved" | "declined" | null; isMember: boolean };

const EVERY_MS = 15_000;

/**
 * Where this person's access request stands. While it's waiting, asks again every 15 seconds
 * (and when the tab comes back into view), so the screen changes as soon as it's decided.
 */
export function useAccessRequest() {
  const [state, setState] = useState<RequestState | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    api<RequestState>("/access-requests/mine")
      .then((next) => {
        if (alive) setState(next);
      })
      .catch(() => {
        // Signed out or offline: keep what we have.
      });
    return () => {
      alive = false;
    };
  }, [round]);

  const waiting = state?.status === "waiting" && !state.isMember;
  useEffect(() => {
    if (!waiting) return;
    const again = () => {
      if (document.visibilityState === "visible") setRound((n) => n + 1);
    };
    const timer = window.setInterval(again, EVERY_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [waiting]);

  return { state, reload: () => setRound((n) => n + 1) };
}
