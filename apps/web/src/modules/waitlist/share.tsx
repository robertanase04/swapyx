"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** The phone's own share sheet where there is one, otherwise copies the link. */
export function ShareSwapyx() {
  const [message, setMessage] = useState("");

  async function share() {
    const url = window.location.origin;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Swapyx",
          text: "Swap homes for a few weeks or a few months.",
          url,
        });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch {
      setMessage(`Copy this link: ${url}`);
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-4">
      <Button type="button" onClick={share} className="h-12 px-6 text-base">
        Send to a friend
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
