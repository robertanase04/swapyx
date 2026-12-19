"use client";

import { useState } from "react";
import { actionClass } from "@/components/account/ui";

const WORD = "DELETE";

/** Asks for the word before closing the account. 30 days to change your mind. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning">
        Your account will close on 18 January 2027. Sign in before then to keep
        it.
      </p>
    );
  }

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        Your profile and home are hidden at once. You have 30 days to change
        your mind; after that your personal data is deleted. Reviews you wrote
        stay, without your name. Unused points are lost.
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={actionClass("dangerOutline", "mt-4")}
        >
          Close my account
        </button>
      ) : (
        <form
          className="mt-4 rounded-xl border border-destructive/30 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed === WORD) setDone(true);
          }}
        >
          <label htmlFor="confirm-delete" className="text-sm font-medium">
            Type {WORD} to confirm
          </label>
          <input
            id="confirm-delete"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            className="mt-2 h-11 w-full rounded-xl border border-input bg-card px-3 font-mono outline-none focus-visible:border-destructive focus-visible:ring-3 focus-visible:ring-destructive/20"
          />
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={typed !== WORD}
              className={actionClass("danger")}
            >
              Close my account
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
              className={actionClass("ghost")}
            >
              Keep it
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
