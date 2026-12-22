import { cn } from "cn";
import Image from "next/image";
import { useId } from "react";
import type { CoverScene } from "@/modules/listings";

/**
 * A home's illustrated cover: the view from its desk, through its window.
 * Every scene shares the same desk and laptop, so the covers read as one
 * family. A home with photos shows its first one instead.
 */

const INK = "#131c3a";
const LEAF = "#2c6e5c";

function WindowShape({
  scene,
  ...props
}: { scene: CoverScene } & React.SVGProps<SVGPathElement>) {
  switch (scene.window) {
    case "arch":
      return <path d="M100 196V116a100 100 0 01200 0v80z" {...props} />;
    case "round":
      return <path d="M116 112a84 84 0 10168 0a84 84 0 10-168 0z" {...props} />;
    case "wide":
      return <path d="M50 42h300v154H50z" {...props} />;
    default:
      return <path d="M90 32h220v164H90z" {...props} />;
  }
}

function Mullions({ scene }: { scene: CoverScene }) {
  switch (scene.window) {
    case "arch":
      return <path d="M200 16v180M100 120h200" />;
    case "round":
      return <path d="M200 28v168M116 112h168" />;
    case "wide":
      return <path d="M150 42v154M250 42v154" />;
    default:
      return <path d="M200 32v164M90 100h220" />;
  }
}

function Lights({ fill, rects }: { fill: string; rects: [number, number][] }) {
  return (
    <g fill={fill}>
      {rects.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="7" height="9" rx="1" />
      ))}
    </g>
  );
}

function SkylineLayer({ scene, lit }: { scene: CoverScene; lit: string }) {
  const { far, near } = scene;
  switch (scene.skyline) {
    case "roofs":
      return (
        <>
          <path
            d="M40 150l30-22 30 18v-28l12-40 12 40v22l36-24 36 24 30-16 30 16 32-18 32 18 40-14v74H40z"
            fill={far}
          />
          <Lights
            fill={lit}
            rects={[
              [72, 152],
              [176, 150],
              [248, 152],
              [304, 150],
            ]}
          />
          <path
            d="M40 172l40-22 38 20 32-18 40 20 42-22 38 22 40-18 50 18v28H40z"
            fill={near}
          />
        </>
      );
    case "hills":
      return (
        <>
          <path d="M40 150q70-58 150-18t170-20v88H40z" fill={far} />
          <path d="M40 176q90-38 190-8t130-8v40H40z" fill={near} />
          <g fill={lit}>
            <rect x="96" y="164" width="12" height="9" rx="1" />
            <rect x="214" y="168" width="10" height="8" rx="1" />
            <rect x="300" y="163" width="12" height="9" rx="1" />
          </g>
        </>
      );
    case "palms":
      return (
        <>
          <rect x="40" y="150" width="320" height="50" fill={far} />
          <path d="M40 182q160-16 320 2v16H40z" fill={near} />
          <g stroke={near} strokeWidth="5" fill="none" strokeLinecap="round">
            <path d="M122 186q-8-38 8-74" />
            <path d="M286 188q10-30-4-62" />
          </g>
          <g fill={near}>
            <path d="M130 112q-26-6-40 10q22-2 40-10zm0 0q-6-24 12-34q2 20-12 34zm0 0q24-12 40 0q-20 6-40 0zm0 0q20 8 22 30q-18-12-22-30z" />
            <path d="M282 126q-24-4-36 10q20-2 36-10zm0 0q-2-22 16-30q0 18-16 30zm0 0q22-10 36 2q-18 4-36-2z" />
          </g>
        </>
      );
    case "towers":
      return (
        <>
          <g fill={far}>
            <rect x="58" y="110" width="36" height="90" />
            <rect x="102" y="88" width="30" height="112" />
            <rect x="140" y="122" width="40" height="78" />
            <rect x="188" y="78" width="28" height="122" />
            <rect x="224" y="102" width="44" height="98" />
            <rect x="276" y="90" width="30" height="110" />
            <rect x="314" y="118" width="40" height="82" />
          </g>
          <Lights
            fill={lit}
            rects={[
              [66, 120],
              [80, 140],
              [110, 100],
              [110, 124],
              [196, 92],
              [196, 116],
              [234, 114],
              [250, 134],
              [284, 104],
              [322, 130],
            ]}
          />
          <g fill={near}>
            <rect x="40" y="150" width="60" height="50" />
            <rect x="108" y="140" width="50" height="60" />
            <rect x="166" y="156" width="70" height="44" />
            <rect x="244" y="146" width="52" height="54" />
            <rect x="304" y="158" width="60" height="42" />
          </g>
        </>
      );
    case "sea":
      return (
        <>
          <rect x="40" y="138" width="320" height="62" fill={far} />
          <g
            stroke={near}
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.7"
          >
            <path d="M70 160h30M140 176h40M250 166h34M300 184h30" />
          </g>
          <path d="M238 134v-36l26 36z" fill={near} />
          <path d="M226 136h48l-7 8h-34z" fill={INK} />
        </>
      );
  }
}

function Light({ scene }: { scene: CoverScene }) {
  if (scene.light === "moon") {
    return (
      <g>
        <circle cx="250" cy="72" r="15" fill="#f3f6fc" />
        <circle cx="258" cy="66" r="13" fill={scene.sky} />
      </g>
    );
  }
  return <circle cx="250" cy="72" r="16" fill="#fff3d6" />;
}

export function HomeCover({
  scene,
  className,
  title,
}: {
  scene: CoverScene;
  className?: string;
  /** Spoken name of the picture; omit when the cover is decorative. */
  title?: string;
}) {
  const id = useId();
  if (scene.photo) {
    return (
      <Image
        src={scene.photo}
        alt={title ?? ""}
        width={900}
        height={675}
        unoptimized
        className={cn("object-cover", className)}
      />
    );
  }
  const clip = `window-${id}`;
  const lit = scene.light === "moon" ? "#ffd9a0" : "rgb(255 255 255 / 0.75)";

  return (
    <svg
      viewBox="0 0 400 262"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <clipPath id={clip}>
          <WindowShape scene={scene} />
        </clipPath>
      </defs>
      <rect width="400" height="300" fill={scene.wall} />
      <g clipPath={`url(#${clip})`}>
        <rect width="400" height="300" fill={scene.sky} />
        <Light scene={scene} />
        <SkylineLayer scene={scene} lit={lit} />
      </g>
      <g fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round">
        <WindowShape scene={scene} />
        <Mullions scene={scene} />
      </g>
      <rect x="30" y="196" width="340" height="7" rx="2" fill="#fff" />

      {/* Desk */}
      <rect x="0" y="228" width="400" height="11" fill={INK} />
      <rect x="0" y="239" width="400" height="61" fill={INK} opacity="0.07" />

      {/* Laptop */}
      <rect x="158" y="182" width="84" height="44" rx="4" fill={INK} />
      <rect
        x="163"
        y="187"
        width="74"
        height="34"
        rx="1.5"
        fill={scene.accent}
      />
      <rect x="146" y="224" width="108" height="5" rx="2.5" fill="#8b97b8" />

      {/* Plant */}
      <path d="M48 228v-22h28v22z" fill={scene.accent} />
      <path
        d="M62 206c-16-8-16-24-10-32 10 6 13 18 10 32zm0 0c16-10 15-27 8-37-10 8-12 24-8 37z"
        fill={LEAF}
      />

      {/* Mug */}
      <rect x="300" y="210" width="17" height="18" rx="3" fill="#fff" />
      <path
        d="M317 214h4a4 4 0 010 8h-4"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
      />
    </svg>
  );
}
