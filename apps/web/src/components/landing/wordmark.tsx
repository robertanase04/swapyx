/** "Swapyx", with the x drawn as two paths crossing. */
export function Wordmark() {
  return (
    <span className="inline-flex items-baseline font-display text-2xl font-bold tracking-tight">
      <span aria-hidden>Swapy</span>
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="ml-0.5 size-[0.54em]"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
      >
        <path d="M3 3l14 14" className="stroke-primary" />
        <path d="M17 3L3 17" className="stroke-accent" />
      </svg>
      <span className="sr-only">Swapyx</span>
    </span>
  );
}
