import Link from "next/link";
import { DeskFacts } from "@/components/landing/desk-facts";
import { SwapScene } from "@/components/landing/swap-scene";
import { Wordmark } from "@/components/landing/wordmark";
import { Button } from "@/components/ui/button";
import { WaitlistForm } from "@/modules/waitlist";

const steps = [
  {
    title: "List your home",
    body: "Add photos, your desk setup, a Wi-Fi speed test and the dates you’ll be away.",
  },
  {
    title: "Find a match",
    body: "Search by city with loose dates, like “any four weeks between March and May”.",
  },
  {
    title: "Agree and go",
    body: "Chat, settle the dates and confirm. Exact addresses are shared only once you both say yes.",
  },
];

const container = "mx-auto w-full max-w-6xl px-5 sm:px-8";

export default function HomePage() {
  return (
    <>
      <header className={`${container} flex items-center justify-between py-5`}>
        <Wordmark />
        <Button asChild variant="outline" className="h-10 px-4">
          <a href="#waitlist">Join the waitlist</a>
        </Button>
      </header>

      <main>
        <section
          className={`${container} grid items-center gap-12 pt-8 pb-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-10 lg:pb-20`}
        >
          <div>
            <h1 className="text-[2.75rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-6xl xl:text-7xl">
              Your place for theirs. Work from both.
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              Swap homes and live anywhere for a few weeks or a few months.
              You’ll arrive to a real desk and Wi-Fi that has been tested.
            </p>
            <Button asChild className="mt-8 h-12 px-6 text-base">
              <a href="#waitlist">Join the waitlist</a>
            </Button>
            <p className="mt-3 max-w-[46ch] text-sm text-muted-foreground">
              We’re building it now. The first 100 homes listed get 6 months of
              membership free.
            </p>
          </div>
          <SwapScene />
        </section>

        <section
          id="waitlist"
          className="bg-primary py-16 text-primary-foreground lg:py-24"
        >
          <div className={container}>
            <WaitlistForm>
              <h2 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
                Where would you like to wake up?
              </h2>
              <p className="mt-5 max-w-[46ch] text-lg leading-relaxed">
                Pick your windows. Each one is a vote for the cities we open
                first, and shows the time there right now.
              </p>
            </WaitlistForm>
          </div>
        </section>

        <section className="bg-card py-20 lg:py-24">
          <div className={container}>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              How a swap will work
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step, index) => (
                <li key={step.title} className="border-t-2 border-primary pt-5">
                  <h3 className="text-xl font-semibold">
                    {index + 1}. {step.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={`${container} py-20 lg:py-28`}>
          <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Ready for Monday morning
              </h2>
              <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
                A nice sofa doesn’t help on a deadline. Each listing will show a
                photo of the desk and chair, a Wi-Fi speed measured on the spot,
                the time zone, and coworking spaces nearby.
              </p>
            </div>
            <DeskFacts />
          </div>
        </section>

        <section className="bg-accent text-accent-foreground">
          <div
            className={`${container} flex flex-col gap-8 py-16 md:flex-row md:items-center md:justify-between lg:py-20`}
          >
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                No home to offer? Join anyway
              </h2>
              <p className="mt-4 max-w-[56ch] text-lg leading-relaxed">
                Not everyone has a place to swap. We’re planning a points
                system, so a stay won’t always need a direct swap. Tell us where
                you want to go and you’ll help shape it.
              </p>
            </div>
            <Button
              asChild
              className="h-12 self-start bg-foreground px-6 text-base hover:bg-foreground/85 md:self-center"
            >
              <a href="#waitlist">Pick your cities</a>
            </Button>
          </div>
        </section>
      </main>

      <footer
        className={`${container} flex flex-wrap justify-between gap-x-8 gap-y-2 py-8 text-sm text-muted-foreground`}
      >
        <p>Swapyx: swap homes, live anywhere</p>
        <Link
          href="/legal/privacy"
          className="underline-offset-2 hover:text-foreground hover:underline"
        >
          Privacy Policy
        </Link>
      </footer>
    </>
  );
}
