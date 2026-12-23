"use client";

import { homeStartSchema, type HomeStart } from "@swapyx/validation";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { actionClass } from "@/components/account/ui";
import { useActionFailed } from "@/lib/use-action-failed";
import { editorPath, startHome } from "@/modules/hosting";
import { CityPicker, type ChosenCity } from "./city-picker";
import { errorsOf, SaveBar, type FieldErrors } from "./form";
import { HomeTypePicker, RoomSteppers, withType } from "./home-basics";

/** The three questions that make a draft; the rest waits in the editor. */
export function StartForm() {
  const t = useTranslations("editor");
  const controls = useTranslations("controls");
  const actionFailed = useActionFailed();
  const router = useRouter();
  const [rooms, setRooms] = useState<
    Pick<HomeStart, "homeType" | "bedrooms" | "sleeps">
  >({ homeType: "apartment", bedrooms: 1, sleeps: 2 });
  const [city, setCity] = useState<ChosenCity | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, start] = useTransition();

  function submit() {
    if (!city) {
      setErrors({ city: t("chooseTown") });
      return;
    }
    const { name, ...place } = city;
    const parsed = homeStartSchema.safeParse({
      ...rooms,
      ...place,
      city: name,
    });
    if (!parsed.success) {
      setErrors(errorsOf(parsed.error));
      return;
    }
    setFailure(null);
    start(async () => {
      const result = await startHome(parsed.data).catch(actionFailed);
      if (result.ok) router.replace(editorPath(result.id, "about"));
      else setFailure(result.error);
    });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="space-y-10"
    >
      <section>
        <h2 className="mb-4 font-display text-xl font-semibold">
          {t("whatKind")}
        </h2>
        <HomeTypePicker
          value={rooms.homeType}
          onChange={(type) =>
            setRooms((now) => ({ ...now, ...withType(type, now.bedrooms) }))
          }
        />
      </section>
      <section>
        <h2 className="mb-4 font-display text-xl font-semibold">
          {t("whereIs")}
        </h2>
        <CityPicker
          value={city}
          onChange={(next) => {
            setCity(next);
            if (next) setErrors({});
          }}
          error={errors.city}
        />
      </section>
      <section>
        <h2 className="mb-4 font-display text-xl font-semibold">
          {t("whoFits")}
        </h2>
        <div className="rounded-2xl bg-card p-5 shadow-card">
          <RoomSteppers
            value={rooms}
            errors={errors}
            onChange={(patch) => setRooms((now) => ({ ...now, ...patch }))}
          />
        </div>
      </section>
      <SaveBar>
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {failure ? (
            <span role="alert" className="text-destructive">
              {failure}
            </span>
          ) : (
            t("draftSaved")
          )}
        </p>
        <button
          type="submit"
          disabled={saving}
          className={actionClass("primary", "h-11 px-5")}
        >
          {saving ? controls("saving") : t("continue")}
        </button>
      </SaveBar>
    </form>
  );
}
