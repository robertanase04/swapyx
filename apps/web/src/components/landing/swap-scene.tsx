import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";

function Laptop({ screen }: { screen: string }) {
  return (
    <g>
      <rect x="0" y="158" width="200" height="10" fill="#131c3a" />
      <rect x="0" y="168" width="200" height="32" fill="#e3e9f8" />
      <rect x="72" y="122" width="56" height="34" rx="3" fill="#131c3a" />
      <rect x="76" y="126" width="48" height="26" rx="1" fill={screen} />
      <rect x="62" y="154" width="76" height="4" rx="2" fill="#8b97b8" />
    </g>
  );
}

/** Evening over tiled roofs and a church spire. */
function ClujWindow() {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="block w-full">
      <rect width="200" height="200" fill="#c9d3f6" />
      <rect x="34" y="18" width="132" height="140" fill="#2743dd" />
      <circle cx="140" cy="44" r="9" fill="#f3f6fc" />
      <path
        d="M34 118l22-16 20 14V94l8-34 8 34v22l26-18 24 18 24-14v56H34z"
        fill="#182a94"
      />
      <path
        d="M52 124h6v8h-6zM104 120h6v8h-6zM146 124h6v8h-6zM81 100h6v10h-6z"
        fill="#ffd9a0"
      />
      <path
        d="M34 18h132v140H34zM100 18v140M34 66h132"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
      />
      <Laptop screen="#ff8660" />
      <path d="M28 158v-18h16v18z" fill="#ff8660" />
      <path
        d="M36 140c-12-6-12-18-8-24 8 4 10 14 8 24zm0 0c12-8 11-20 6-28-8 6-9 18-6 28z"
        fill="#2c6e5c"
      />
    </svg>
  );
}

/** Afternoon over the river and stacked pale houses. */
function LisbonWindow() {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="block w-full">
      <defs>
        <clipPath id="lisbon-arch">
          <path d="M38 158V84a62 62 0 01124 0v74z" />
        </clipPath>
      </defs>
      <rect width="200" height="200" fill="#ffd3c2" />
      <g clipPath="url(#lisbon-arch)">
        <rect width="200" height="200" fill="#ff8660" />
        <circle cx="74" cy="66" r="15" fill="#ffe9b8" />
        <rect y="100" width="200" height="14" fill="#2743dd" />
        <path
          d="M30 128h26v-12h24v10h22v-18h26v14h20v-10h24v60H30z"
          fill="#fff5ef"
        />
        <path
          d="M54 116l14-8 14 8zM100 108l15-9 15 9zM146 112l14-8 14 8z"
          fill="#b94a28"
        />
        <path
          d="M64 122h6v9h-6zM112 116h6v9h-6zM134 130h6v9h-6zM44 136h6v9h-6z"
          fill="#2743dd"
        />
      </g>
      <path
        d="M38 158V84a62 62 0 01124 0v74M100 22v136"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
      />
      <Laptop screen="#2743dd" />
      <path d="M150 158v-14h16v14zM166 147h5v7h-5" fill="#fff" />
    </svg>
  );
}

function HomeCard({
  children,
  city,
  owner,
  guest,
  className,
  style,
}: {
  children: ReactNode;
  city: string;
  owner: string;
  guest: string;
  className: string;
  style: CSSProperties;
}) {
  const t = useTranslations("landing.scene");
  return (
    <div
      className={`trade-places overflow-hidden rounded-2xl bg-card shadow-[0_18px_40px_-20px_rgb(19_28_58/0.35)] ${className}`}
      style={style}
    >
      {children}
      <div className="p-3 sm:p-4">
        <p className="font-display text-lg leading-tight font-semibold sm:text-xl">
          {city}
        </p>
        <p className="mt-1 text-sm leading-snug text-muted-foreground">
          {t("whose", { owner, guest })}
        </p>
      </div>
    </div>
  );
}

export function SwapScene() {
  const t = useTranslations("landing.scene");
  return (
    <figure>
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <HomeCard
          city="Cluj-Napoca"
          owner="Ana"
          guest="João"
          className="relative z-10 mb-8"
          style={
            {
              "--trade-x": "calc(100% + 1rem)",
              "--trade-y": "1.5rem",
            } as CSSProperties
          }
        >
          <ClujWindow />
        </HomeCard>
        <HomeCard
          city={t("lisbon")}
          owner="João"
          guest="Ana"
          className="mt-8"
          style={
            {
              "--trade-x": "calc(-100% - 1rem)",
              "--trade-y": "-1.5rem",
            } as CSSProperties
          }
        >
          <LisbonWindow />
        </HomeCard>
      </div>
      <figcaption className="mt-4 text-sm text-muted-foreground">
        {t("caption")}
      </figcaption>
    </figure>
  );
}
