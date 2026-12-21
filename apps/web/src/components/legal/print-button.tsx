"use client";

export function PrintButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline print:hidden"
    >
      {children}
    </button>
  );
}
