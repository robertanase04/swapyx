/** What a server action tells the form or button that called it. */
export type ActionResult = { ok: true } | { ok: false; error: string };
