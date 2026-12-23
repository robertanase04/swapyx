import { nightPoints, type Amenity } from "@swapyx/validation";
import { ArrowRight, ImageOff } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { actionClass } from "@/components/account/ui";
import { AboutForm } from "@/components/hosting/about-form";
import { CalendarEditor } from "@/components/hosting/calendar-editor";
import { ComfortsForm } from "@/components/hosting/comforts-form";
import { SectionHeading } from "@/components/hosting/editor-nav";
import { PhotoManager } from "@/components/hosting/photo-manager";
import { PlaceForm } from "@/components/hosting/place-form";
import { TermsForm } from "@/components/hosting/terms-form";
import { WorkForm } from "@/components/hosting/work-form";
import { datesIn } from "@/lib/dates";
import {
  EDITOR_SECTIONS,
  nextPath,
  type EditorSection,
} from "@/modules/hosting";
import {
  cityFor,
  getCalendar,
  getEditor,
  photosEnabled,
} from "@/modules/hosting/server";

export default async function EditorSectionPage({
  params,
}: PageProps<"/homes/[id]/edit/[section]">) {
  const { id, section: word } = await params;
  const section = EDITOR_SECTIONS.find((item) => item === word);
  if (!section) notFound();
  const { home } = await getEditor(id);
  const isDraft = home.status === "draft";
  const t = await getTranslations("editor");

  return (
    <>
      <SectionHeading listingId={home.id} section={section} isDraft={isDraft} />
      <SectionBody id={id} section={section} />
      {/* Photos and dates save as they change, so these only move on. */}
      {isDraft && (section === "photos" || section === "calendar") && (
        <div className="mt-6 flex justify-end">
          <Link
            href={nextPath(home.id, section)}
            className={actionClass("primary", "h-11 px-5")}
          >
            {t(section === "calendar" ? "reviewPublish" : "continue")}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      )}
    </>
  );
}

async function SectionBody({
  id,
  section,
}: {
  id: string;
  section: EditorSection;
}) {
  const { member, home, photos } = await getEditor(id);
  const edited = {
    id: home.id,
    version: home.version,
    isDraft: home.status === "draft",
  };
  const amenities = home.amenities as Amenity[];
  const t = await getTranslations("editor");
  const { ago } = datesIn(await getLocale());

  switch (section) {
    case "about":
      return (
        <AboutForm
          home={edited}
          initial={{
            homeType: home.homeType,
            title: home.title,
            description: home.description,
            bedrooms: home.bedrooms,
            beds: home.beds ?? Math.max(1, home.bedrooms),
            sleeps: home.sleeps,
            sizeM2: home.sizeM2,
          }}
        />
      );
    case "place": {
      const pin =
        home.latitude !== null && home.longitude !== null
          ? { latitude: home.latitude / 1e5, longitude: home.longitude / 1e5 }
          : null;
      const town = await cityFor(home.city, home.countryCode);
      return (
        <PlaceForm
          home={edited}
          initial={{
            city: home.city,
            countryCode: home.countryCode,
            neighborhood: home.neighborhood ?? "",
            streetAddress: home.streetAddress ?? "",
            pin,
          }}
          center={{
            latitude: pin?.latitude ?? town?.latitude ?? 0,
            longitude: pin?.longitude ?? town?.longitude ?? 0,
          }}
          verified={home.verifiedAt !== null}
        />
      );
    }
    case "photos":
      return photosEnabled() || photos.length ? (
        <PhotoManager listingId={home.id} initial={photos} city={home.city} />
      ) : (
        <div className="rounded-2xl border border-dashed bg-card px-5 py-12 text-center">
          <ImageOff
            className="mx-auto size-8 text-muted-foreground"
            aria-hidden
          />
          <h3 className="mt-3 font-display text-xl font-semibold">
            {t("photosSoon")}
          </h3>
          <p className="mx-auto mt-1 max-w-[44ch] text-muted-foreground">
            {t("photosSoonBody")}
          </p>
        </div>
      );
    case "work":
      return (
        <WorkForm
          home={edited}
          initial={{
            hasWorkspace: home.hasWorkspace,
            hasOfficeWithDoor: home.hasOfficeWithDoor,
            workspaceNote: home.workspaceNote ?? "",
            wifiMbps: home.wifiMbps,
            amenities,
          }}
          tested={home.wifiTestedAt && ago(home.wifiTestedAt)}
        />
      );
    case "comforts":
      return (
        <ComfortsForm
          home={edited}
          initial={{ amenities, houseRules: home.houseRules }}
        />
      );
    case "terms":
      return (
        <TermsForm
          home={edited}
          initial={{
            acceptsSwaps: home.acceptsSwaps,
            acceptsPoints: home.acceptsPoints,
            minNights: home.minNights,
            maxNights: home.maxNights,
          }}
          price={nightPoints(home)}
          city={home.city}
        />
      );
    case "calendar":
      return (
        <CalendarEditor
          listingId={home.id}
          {...await getCalendar(member.id, home.id)}
        />
      );
  }
}
