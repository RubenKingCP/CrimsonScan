// client/src/components/scans/ScanPoller/ScanPoller.tsx
// TO READ: tiny CLIENT component that renders NOTHING. Its only job:
// while the scan is active, ask Next to re-render the server page every few seconds.
//
// Why useEffect is legit here: setInterval is a side effect that must START when
// the component appears and STOP when it goes away (or when `active` turns false).
// The cleanup function (return () => clearInterval) is what stops it.
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

type ScanPollerProps = {
  readonly active: boolean;
  readonly intervalMs?: number;
};

/**
 * Refreshes the current server-rendered route on an interval while `active`.
 * router.refresh() re-runs the server component (new data from the API)
 * WITHOUT losing client state and without a full page reload.
 */
export default function ScanPoller({ active, intervalMs = 5000 }: ScanPollerProps): null {
  const router = useRouter();

  useEffect(() => {
    if (!active) return; // finished/failed: no timer at all

    const timer: ReturnType<typeof setInterval> = setInterval(() => {
      router.refresh();
    }, intervalMs);

    // Runs when `active` changes (server now says "done") or the user leaves the page.
    return () => clearInterval(timer);
  }, [active, intervalMs, router]);

  return null;
}
