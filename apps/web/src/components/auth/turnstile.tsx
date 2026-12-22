"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Long enough for a slow phone, or for someone to tick the box. */
const PATIENCE = 30_000;

type Turnstile = {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      appearance: "interaction-only";
      size: "flexible";
      theme: "light";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => boolean;
    },
  ): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/**
 * Cloudflare's check that a person is signing up. It runs by itself while
 * they fill in the form, and shows a box to tick only when it isn't sure.
 * Without a site key there is no check, and the token is null.
 */
export function useTurnstile(siteKey: string | null) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiting = useRef<((token: string) => void) | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const api = window.turnstile;
    if (!siteKey || !loaded || !api || !box.current) return;
    const id = api.render(box.current, {
      sitekey: siteKey,
      appearance: "interaction-only",
      size: "flexible",
      theme: "light",
      callback(value) {
        token.current = value;
        waiting.current?.(value);
      },
      "expired-callback": () => {
        token.current = null;
      },
      // Turnstile tries again by itself; true keeps it out of the console.
      "error-callback": () => {
        token.current = null;
        return true;
      },
    });
    widget.current = id ?? null;
    return () => {
      if (id) api.remove(id);
      widget.current = null;
      token.current = null;
    };
  }, [siteKey, loaded]);

  /** The token, waiting for the check if it is still running. */
  const getToken = useCallback((): Promise<string | null> => {
    if (!siteKey) return Promise.resolve(null);
    if (token.current) return Promise.resolve(token.current);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.current = null;
        reject(new TurnstileError());
      }, PATIENCE);
      waiting.current = (value) => {
        clearTimeout(timer);
        waiting.current = null;
        resolve(value);
      };
    });
  }, [siteKey]);

  /** A token works once, so a second attempt needs a new one. */
  const reset = useCallback(() => {
    token.current = null;
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  const check = siteKey && (
    <>
      <Script src={SCRIPT} onReady={() => setLoaded(true)} />
      <div ref={box} />
    </>
  );
  return { check, getToken, reset };
}

export class TurnstileError extends Error {}
