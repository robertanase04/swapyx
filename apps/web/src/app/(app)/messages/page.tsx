import { MessagesSquare } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMember } from "@/modules/auth/server";

export default async function MessagesPage() {
  await requireMember("/messages");
  const t = await getTranslations("messages");
  return (
    <main className="flex h-full flex-col items-center justify-center px-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <MessagesSquare className="size-7" aria-hidden />
      </span>
      <h2 className="mt-4 text-xl font-semibold">{t("chooseTitle")}</h2>
      <p className="mt-1 max-w-[36ch] text-muted-foreground">
        {t("chooseBody")}
      </p>
    </main>
  );
}
