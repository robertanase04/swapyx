import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StartForm } from "@/components/hosting/start-form";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = { title: "Add your home · Swapyx" };

export default async function NewHomePage() {
  await requireMember("/homes/new");
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-8 pb-16 sm:px-8 lg:pt-12">
      <Link
        href="/account/homes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Your homes
      </Link>
      <h1 className="mt-4 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Add your home
      </h1>
      <p className="mt-3 mb-10 max-w-[52ch] text-lg text-muted-foreground">
        Three quick questions to start. You can stop at any point and finish
        later.
      </p>
      <StartForm />
    </main>
  );
}
