import { findMembers } from "@swapyx/core";
import { getDb } from "@swapyx/db";
import { ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { actionClass, Pill } from "@/components/account/ui";
import {
  AccountState,
  adminPage,
  adminTitle,
  fieldClass,
  Nothing,
} from "@/components/admin/ui";
import { datesIn } from "@/lib/dates";
import { requireStaff } from "@/modules/auth/server";

const dates = datesIn("en");
const LIMIT = 50;

export const metadata: Metadata = { title: "Members · Swapyx" };

export default async function MembersPage({
  searchParams,
}: PageProps<"/admin/members">) {
  await requireStaff("/admin/members");
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 200) : "";
  const members = await findMembers(getDb(), search, LIMIT);
  return (
    <main className={adminPage}>
      <h1 className={adminTitle}>Members</h1>
      <Form action="/admin/members" className="mt-6 flex items-end gap-2">
        <div className="w-full max-w-md">
          <label htmlFor="q" className="text-sm font-medium">
            Name or e-mail
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={search}
            key={search}
            className={fieldClass}
          />
        </div>
        <button type="submit" className={actionClass("primary", "h-[42px]")}>
          <Search className="size-4" aria-hidden /> Search
        </button>
      </Form>
      {members.length === 0 ? (
        <Nothing>Nobody by that name or e-mail.</Nothing>
      ) : (
        <>
          <ul className="mt-6 divide-y overflow-hidden rounded-2xl bg-card shadow-card">
            {members.map((member) => (
              <li key={member.id}>
                <Link
                  href={`/admin/members/${member.id}`}
                  className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-secondary/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {member.name}
                      {member.status !== "active" && (
                        <AccountState status={member.status} />
                      )}
                      {member.isStaff && <Pill tone="brand">Team</Pill>}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {member.email}
                    </p>
                  </div>
                  <p className="shrink-0 text-right text-sm text-muted-foreground">
                    {member.homes} {member.homes === 1 ? "home" : "homes"}
                    <br />
                    joined {dates.date(member.joinedAt)}
                  </p>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
          {members.length === LIMIT && (
            <p className="mt-3 px-1 text-sm text-muted-foreground">
              The newest {LIMIT}. Search to find others.
            </p>
          )}
        </>
      )}
    </main>
  );
}
