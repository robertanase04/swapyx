import Link from "next/link";
import { cn } from "cn";
import { operator } from "@/modules/legal";

const columns = [
  {
    title: "Swapyx",
    links: [
      { href: "/explore", label: "Explore homes" },
      { href: "/help", label: "Help and FAQ" },
      { href: "/legal/community", label: "Community Guidelines" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/legal/terms", label: "Terms of Service" },
      { href: "/legal/privacy", label: "Privacy Policy" },
      { href: "/legal/cookies", label: "Cookie Policy" },
      { href: "/legal/cancellations", label: "Cancellations" },
      { href: "/legal/points", label: "Points Terms" },
    ],
  },
  {
    title: "Contact",
    links: [
      { href: "/legal/report", label: "Report content or a member" },
      { href: "/legal/notice", label: "Legal notice" },
      { href: `mailto:${operator.supportEmail}`, label: operator.supportEmail },
    ],
  },
];

export function SiteFooter({
  className,
  narrow = false,
}: {
  className?: string;
  /** Match pages that use the narrower 6xl container. */
  narrow?: boolean;
}) {
  const width = narrow ? "max-w-6xl" : "max-w-7xl";
  return (
    <footer className={cn("border-t border-border/70 print:hidden", className)}>
      <div
        className={cn(
          "mx-auto grid w-full gap-8",
          width,
          "px-5 py-10 text-sm sm:grid-cols-2 sm:px-8 md:grid-cols-4",
        )}
      >
        <div>
          <p className="font-display text-lg font-bold">Swapyx</p>
          <p className="mt-2 max-w-[28ch] text-muted-foreground">
            Swap homes for weeks or months.
          </p>
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="mb-3 font-semibold">{column.title}</p>
            <ul className="space-y-2 text-muted-foreground">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p
        className={cn(
          "mx-auto w-full px-5 pb-8 text-xs text-muted-foreground sm:px-8",
          width,
        )}
      >
        © {new Date().getFullYear()} Swapyx, a platform where members arrange
        stays with each other; it is not a party to those stays.{" "}
        <Link href="/legal/notice" className="underline hover:text-foreground">
          Who runs Swapyx
        </Link>
      </p>
    </footer>
  );
}
