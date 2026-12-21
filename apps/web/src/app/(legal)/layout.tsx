import Link from "next/link";
import { Wordmark } from "@/components/landing/wordmark";
import { SiteFooter } from "@/components/legal/site-footer";

export default function LegalLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border/70 bg-background/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Swapyx home">
            <Wordmark />
          </Link>
          <nav className="flex items-center gap-5 text-sm font-medium">
            <Link href="/help" className="hover:text-primary">
              Help
            </Link>
            <Link href="/legal" className="hover:text-primary">
              Legal
            </Link>
            <Link
              href="/explore"
              className="rounded-full bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
            >
              Open Swapyx
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter narrow />
    </div>
  );
}
