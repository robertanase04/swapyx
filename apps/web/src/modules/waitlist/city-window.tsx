import type { CSSProperties, ReactNode } from "react";
import type { City, CityName, Phase, WindowShape } from "./cities";

type Palette = Record<"sky" | "far" | "near" | "lit" | "sun", string>;

const DAY: Record<City["tone"], Palette> = {
  0: {
    sky: "#bcd3ff",
    far: "#7d9bf0",
    near: "#3049b8",
    lit: "#e4ecff",
    sun: "#fff3d6",
  },
  1: {
    sky: "#bfe8dc",
    far: "#6db8a3",
    near: "#22604f",
    lit: "#e4f7f0",
    sun: "#fff3d6",
  },
  2: {
    sky: "#ffe3a6",
    far: "#f2a35e",
    near: "#a8452a",
    lit: "#fff3d6",
    sun: "#ffffff",
  },
};

const PALETTES: Record<Exclude<Phase, "day">, Palette> = {
  night: {
    sky: "#16205c",
    far: "#34449f",
    near: "#0a1138",
    lit: "#ffd27a",
    sun: "#f3f6fc",
  },
  dawn: {
    sky: "#ffd3c2",
    far: "#e58f8a",
    near: "#7a3560",
    lit: "#fff0d8",
    sun: "#ffffff",
  },
  dusk: {
    sky: "#f79ab0",
    far: "#b4508f",
    near: "#571f55",
    lit: "#ffd27a",
    sun: "#ffe9b8",
  },
};

const FAR = "var(--w-far)";
const NEAR = "var(--w-near)";
const LIT = "var(--w-lit)";

/** Each city is one landmark and one foreground, on a 120 × 130 view. */
const SCENES: Record<CityName, ReactNode> = {
  Lisbon: (
    <>
      {/* The bridge, and a tram climbing the hill */}
      <path d="M0 84h120v5H0z" fill={FAR} />
      <path d="M26 46h6v54h-6zM88 46h6v54h-6z" fill={FAR} />
      <path
        d="M0 74Q18 68 29 48q31 60 62 0 11 20 29 26"
        fill="none"
        stroke={FAR}
        strokeWidth="2.5"
      />
      <path d="M0 122l120-18v26H0z" fill={NEAR} />
      <g transform="rotate(-8.5 62 98)">
        <rect x="40" y="82" width="44" height="28" rx="4" fill="#ffc93c" />
        <path d="M45 87h9v9h-9zM57.5 87h9v9h-9zM70 87h9v9h-9z" fill={NEAR} />
        <path d="M40 101h44v3H40z" fill="#fff" />
        <circle cx="50" cy="111" r="3.5" fill={NEAR} />
        <circle cx="74" cy="111" r="3.5" fill={NEAR} />
      </g>
    </>
  ),
  "New York": (
    <>
      <path d="M52 50h16v80H52zM56 38h8v14h-8zM59 18h2v22h-2z" fill={FAR} />
      <path d="M8 70h20v60H8zM92 62h20v68H92z" fill={FAR} />
      <path
        d="M0 92h22v38H0zM26 82h20v48H26zM50 100h22v30H50zM76 78h16v52H76zM96 94h24v36H96z"
        fill={NEAR}
      />
      <path
        d="M31 88h4v5h-4zM38 98h4v5h-4zM80 86h4v5h-4zM84 100h4v5h-4zM8 100h4v5H8zM104 102h4v5h-4zM56 108h4v5h-4zM58 62h4v5h-4zM98 72h4v5h-4z"
        fill={LIT}
      />
    </>
  ),
  Tokyo: (
    <>
      <path d="M-4 104L44 50q8-6 16 0l50 54z" fill={FAR} />
      <path d="M36 59l8-9q8-6 16 0l8 9-7 5-6-5-5 6-6-5z" fill="#fff" />
      <path d="M0 100q40-10 120 0v30H0z" fill={NEAR} />
      <g stroke="#ff5a3c" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M66 82q17 5 38 0" />
        <path d="M74 84v36M96 84v36M71 94h28" />
      </g>
    </>
  ),
  Paris: (
    <>
      <path
        d="M59 22h2l3 30q3 32 20 56H72q-3-14-12-14t-12 14H36q17-24 20-56z"
        fill={FAR}
      />
      <path d="M50 66h20v4H50zM43 86h34v4H43z" fill={FAR} />
      <path
        d="M0 104h34v26H0zM86 104h34v26H86zM0 104l5-10h24l5 10zM86 104l5-10h24l5 10zM34 116h52v14H34z"
        fill={NEAR}
      />
      <path
        d="M7 110h5v9H7zM20 110h5v9h-5zM93 110h5v9h-5zM107 110h5v9h-5z"
        fill={LIT}
      />
    </>
  ),
  "Cape Town": (
    <>
      <path d="M0 96l14-10 12-28q36 5 68-1l12 27 14 10v36H0z" fill={FAR} />
      <path
        d="M20 57q14-9 28-4 14-7 26 0 14-5 24 3-14 7-38 6-26 2-40-5z"
        fill="#fff"
      />
      <path d="M0 102q60-9 120 0v28H0z" fill={NEAR} />
      <path d="M58 98V80l14 18zM54 100h24l-5 7H59z" fill="#fff" />
    </>
  ),
  Barcelona: (
    <>
      <path
        d="M34 108V62q3-20 5-26 2 6 5 26v46zM48 108V50q3-22 6-30 3 8 6 30v58zM62 108V50q3-22 6-30 3 8 6 30v58zM78 108V62q3-20 5-26 2 6 5 26v46z"
        fill={FAR}
      />
      <path
        d="M37 66h4v6h-4zM37 78h4v6h-4zM52 58h4v7h-4zM52 72h4v7h-4zM66 58h4v7h-4zM66 72h4v7h-4zM81 66h4v6h-4zM81 78h4v6h-4z"
        fill={LIT}
      />
      <path d="M0 106h28v-8h20v10h26v-8h22v8h24v26H0z" fill={NEAR} />
      <path
        d="M8 112h5v7H8zM34 106h5v7h-5zM80 108h5v7h-5zM104 114h5v7h-5z"
        fill={LIT}
      />
    </>
  ),
  Sydney: (
    <>
      <path d="M0 90Q60 26 120 90h-6Q60 40 6 90z" fill={FAR} />
      <path
        d="M0 86h120v5H0zM30 62h2v26h-2zM45 54h2v34h-2zM60 51h2v37h-2zM75 54h2v34h-2zM90 62h2v26h-2z"
        fill={FAR}
      />
      <path
        d="M22 106q4-22 24-26-2 14 2 26zM44 106q4-28 28-32-3 18 3 32zM70 106q4-20 24-24-4 12 2 24z"
        fill="#fff"
      />
      <path d="M12 104h96v7H12z" fill={LIT} />
      <path d="M0 110h120v20H0z" fill={NEAR} />
    </>
  ),
  "Mexico City": (
    <>
      <path d="M-6 100l34-40q5-4 10 0l12 14 16-20q6-5 12 0l50 46z" fill={FAR} />
      <path
        d="M22 67l6-7q5-4 10 0l5 6-6 5-5-4-4 4zM60 62l6-8q6-5 12 0l8 7-8 5-6-4-5 4z"
        fill="#fff"
      />
      <path d="M0 102h30v-10h60v10h30v28H0z" fill={NEAR} />
      <path d="M44 92a16 16 0 0132 0z" fill="#ff5a7a" />
      <path
        d="M58 68h4v10h-4zM36 100h6v10h-6zM78 100h6v10h-6zM10 110h6v8h-6zM104 110h6v8h-6z"
        fill={LIT}
      />
      <path d="M52 130v-16a8 8 0 0116 0v16z" fill={LIT} />
    </>
  ),
  Berlin: (
    <>
      <path d="M59 14h2v32h-2zM57.5 56h5l3 54h-11z" fill={FAR} />
      <circle cx="60" cy="52" r="10" fill={FAR} />
      <path d="M50.5 50h19v3h-19z" fill={LIT} />
      <path d="M0 96h36v34H0zM84 90h36v40H84zM36 108h48v22H36z" fill={NEAR} />
      <path
        d="M6 102h6v6H6zM18 102h6v6h-6zM6 114h6v6H6zM90 97h6v6h-6zM102 97h6v6h-6zM102 109h6v6h-6zM54 114h6v6h-6z"
        fill={LIT}
      />
    </>
  ),
  Bangkok: (
    <>
      <path
        d="M59 16h2l2 26q2 12 9 22l7 26h7v14H34V90h7l7-26q7-10 9-22z"
        fill={FAR}
      />
      <path d="M46 72h28v3H46zM42 86h36v3H42z" fill={LIT} />
      <path
        d="M22 60h2l3 22 5 22H14l5-22zM96 60h2l3 22 5 22H88l5-22z"
        fill={FAR}
      />
      <path d="M0 102h120v28H0z" fill={NEAR} />
      <path d="M22 108q38 12 78-3-6 14-18 14H40q-12 0-18-11z" fill="#ffc93c" />
      <path d="M48 101h28v4H48z" fill="#ff5a3c" />
    </>
  ),
  Athens: (
    <>
      <path d="M0 108q14-28 30-30h60q16 2 30 30v22H0z" fill={NEAR} />
      <path d="M60 32l34 14H26z" fill="#fff" />
      <path
        d="M28 48h64v5H28zM30 55h6v19h-6zM41 55h6v19h-6zM52 55h6v19h-6zM63 55h6v19h-6zM74 55h6v19h-6zM85 55h6v19h-6zM26 74h68v5H26z"
        fill="#fff"
      />
      <path
        d="M4 112h20v18H4zM30 106h18v24H30zM56 112h20v18H56zM84 107h18v23H84z"
        fill={FAR}
      />
      <path
        d="M11 118h5v6h-5zM37 112h5v6h-5zM64 118h5v6h-5zM91 113h5v6h-5z"
        fill={LIT}
      />
    </>
  ),
  "Rio de Janeiro": (
    <>
      <path
        d="M0 104q12-34 22-34 9 0 14 20 10-46 24-46 16 0 26 60z"
        fill={FAR}
      />
      <path d="M59 26h3v5h10v3H62v11h-3V34H49v-3h10z" fill="#fff" />
      <path
        d="M58 106q14-24 24-24 9 0 12-14 3-6 9-6 12 0 17 44z"
        fill={NEAR}
        opacity="0.75"
      />
      <path d="M0 104h120v26H0z" fill={NEAR} />
      <path d="M0 118q15-7 30 0t30 0 30 0 30 0v12H0z" fill={LIT} />
    </>
  ),
};

const CLIP: Record<WindowShape, string> = {
  arch: "60px 60px 6px 6px / 46% 46% 6px 6px",
  soft: "18px 18px 6px 6px",
  square: "6px",
};

/** The view from one window, lit for the hour it is there right now. */
export function CityWindow({ city, phase }: { city: City; phase: Phase }) {
  const palette = phase === "day" ? DAY[city.tone] : PALETTES[phase];
  const isNight = phase === "night";

  return (
    <div
      className="city-window overflow-hidden border-[5px] border-white bg-white sm:border-[6px]"
      style={
        {
          borderRadius: CLIP[city.shape],
          "--w-sky": palette.sky,
          "--w-far": palette.far,
          "--w-near": palette.near,
          "--w-lit": palette.lit,
        } as CSSProperties
      }
    >
      <svg viewBox="0 0 120 130" aria-hidden className="block w-full">
        <rect width="120" height="130" fill="var(--w-sky)" />
        <circle cx="93" cy="34" r={isNight ? 7 : 10} fill={palette.sun} />
        {isNight && (
          <path
            d="M24 30h2v2h-2zM40 20h2v2h-2zM78 22h2v2h-2zM18 52h2v2h-2zM104 58h2v2h-2z"
            fill="#fff"
          />
        )}
        {SCENES[city.name as CityName]}
      </svg>
    </div>
  );
}
