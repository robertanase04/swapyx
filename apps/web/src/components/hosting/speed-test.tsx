"use client";

import { actionFailed } from "@/lib/action-failed";
import { Gauge, Wifi } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { saveWifiTest } from "@/modules/hosting";

const FILE = "/api/v1/speed-test";
const STREAMS = 4;
const TEST_MS = 7000;
/** The start of a download is slow on any connection, so it doesn't count. */
const WARM_UP_MS = 1200;
const BYTES_MAX = 80 * 1024 * 1024;

/** Downloads for a few seconds and returns megabits per second. */
async function measure(
  signal: AbortSignal,
  onSpeed: (mbps: number) => void,
): Promise<number> {
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  const began = performance.now();
  let total = 0;
  let countedFrom: { at: number; bytes: number } | null = null;
  let mbps = 0;

  async function stream() {
    while (!both.aborted) {
      const response = await fetch(FILE, { cache: "no-store", signal: both });
      if (!response.ok || !response.body) {
        throw new Error(`speed test: ${response.status}`);
      }
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        const now = performance.now();
        if (!countedFrom && now - began >= WARM_UP_MS) {
          countedFrom = { at: now, bytes: total };
        }
        const from = countedFrom ?? { at: began, bytes: 0 };
        // A very short window gives wild numbers.
        if (now - from.at > 250) {
          mbps = ((total - from.bytes) * 8) / (now - from.at) / 1000;
          onSpeed(mbps);
        }
        if (now - began >= TEST_MS || total >= BYTES_MAX) stop.abort();
      }
    }
  }

  const timer = setTimeout(() => stop.abort(), TEST_MS);
  try {
    await Promise.all(
      Array.from({ length: STREAMS }, () =>
        stream().catch((error) => {
          // Stopping the downloads is how a test ends.
          if (!stop.signal.aborted) throw error;
        }),
      ),
    );
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
  signal.throwIfAborted();
  if (!mbps) throw new Error("speed test: nothing measured");
  return Math.min(10_000, Math.max(1, Math.round(mbps)));
}

export function SpeedTest({
  listingId,
  mbps,
  tested,
  onResult,
}: {
  listingId: string;
  mbps: number | null;
  /** "2 days ago", or null when the speed was typed in or is unknown. */
  tested: string | null;
  onResult: (mbps: number) => void;
}) {
  const [live, setLive] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController>(undefined);

  // Leaving the page stops the downloads.
  useEffect(() => () => running.current?.abort(), []);

  async function run() {
    const controller = new AbortController();
    running.current = controller;
    setState("running");
    setError(null);
    setLive(0);
    try {
      const result = await measure(controller.signal, setLive);
      const saved = await saveWifiTest(listingId, result).catch(actionFailed);
      if (saved.ok) onResult(result);
      else setError(saved.error);
      setState(saved.ok ? "done" : "idle");
    } catch (problem) {
      if (controller.signal.aborted) return;
      console.error(problem);
      setState("idle");
      setError("The test didn't finish. Check your connection and try again.");
    }
    setLive(null);
  }

  const isRunning = state === "running";
  const shown = live === null ? mbps : Math.round(live);
  return (
    <div className="rounded-2xl bg-ink p-5 text-white sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="inline-flex items-center gap-2 text-sm text-white/70">
          <Wifi className="size-4" aria-hidden />
          {isRunning
            ? "Measuring…"
            : state === "done" || tested
              ? "Your Wi-Fi, measured"
              : "Your Wi-Fi"}
        </p>
        <button
          type="button"
          onClick={run}
          disabled={isRunning}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:bg-white/90 focus-visible:ring-3 focus-visible:ring-white/50 focus-visible:outline-none disabled:opacity-60"
        >
          <Gauge className="size-4" aria-hidden />
          {isRunning
            ? "About 7 seconds"
            : tested || state === "done"
              ? "Test again"
              : "Test my Wi-Fi"}
        </button>
      </div>
      <p className="mt-3 font-display text-6xl font-bold tabular-nums">
        {shown ?? "–"}
        <span className="ml-2 text-xl font-semibold text-white/70">Mbps</span>
      </p>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"
        aria-hidden
      >
        <div
          className={cn(
            "h-full rounded-full bg-gradient-to-r from-accent to-[#ffd9a0] transition-[width] duration-300",
            isRunning && "animate-pulse",
          )}
          style={{ width: `${Math.min((shown ?? 0) / 500, 1) * 100}%` }}
        />
      </div>
      <p className="mt-3 text-sm text-white/70" aria-live="polite">
        {error ??
          (state === "done"
            ? "Saved. Guests see that this speed was measured."
            : tested
              ? `Measured ${tested}.`
              : "Run it at home, on the Wi-Fi your guests will use. Measured homes show it.")}
      </p>
    </div>
  );
}
