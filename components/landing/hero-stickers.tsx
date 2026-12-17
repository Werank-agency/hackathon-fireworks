type StickerProps = {
  className?: string;
};

/** Die-cut sticker look: white halo silhouette underneath flat, colorful shapes. */

export function CocktailSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round">
        <path d="M40 6 33 22" strokeWidth="10" />
        <path d="M10 17h44L32 43Z" strokeWidth="8" />
        <path d="M30 42h4v11h-4z" strokeWidth="6" />
        <rect x="19" y="51" width="26" height="6" rx="3" strokeWidth="6" />
        <circle cx="46" cy="17" r="8" strokeWidth="6" />
      </g>
      <path d="M40 6 33 22" stroke="#b4471f" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M10 17h44L32 43Z" fill="#dceff5" />
      <path d="M16 21h32L32 39Z" fill="#f2a93b" />
      <path d="M21 21h22l-2.5 4H23.5Z" fill="#f8cb72" />
      <rect x="30" y="42" width="4" height="11" fill="#dceff5" />
      <rect x="19" y="51" width="26" height="6" rx="3" fill="#c4e2ec" />
      <circle cx="46" cy="17" r="8" fill="#8fbf4d" />
      <circle cx="46" cy="17" r="4.2" fill="#d5eb9d" />
    </svg>
  );
}

export function CoffeeSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round" fill="none">
        <rect x="11" y="22" width="34" height="31" rx="9" strokeWidth="7" fill="#ffffff" />
        <path d="M45 29h3a7.5 7.5 0 0 1 0 15h-3" strokeWidth="10" />
        <path d="M24 15c-3-3.5 3-5.5 0-9" strokeWidth="6.5" />
        <path d="M35 15c-3-3.5 3-5.5 0-9" strokeWidth="6.5" />
      </g>
      <rect x="11" y="22" width="34" height="31" rx="9" fill="#c2552a" />
      <path d="M45 29h3a7.5 7.5 0 0 1 0 15h-3" stroke="#c2552a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <ellipse cx="28" cy="23" rx="17" ry="4.5" fill="#f8ead8" />
      <ellipse cx="28" cy="23.5" rx="13.5" ry="3" fill="#7a4a2b" />
      <path d="M11 38c0-2 0-4 1-5h32c1 1 1 3 1 5v1H11Z" fill="#f8ead8" opacity="0.9" />
      <path d="M24 15c-3-3.5 3-5.5 0-9" stroke="#ffffff" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M35 15c-3-3.5 3-5.5 0-9" stroke="#ffffff" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function SuitcaseSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round">
        <path d="M24 23v-7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v7" strokeWidth="10" fill="none" />
        <rect x="8" y="21" width="48" height="34" rx="9" strokeWidth="7" />
        <rect x="18" y="49" width="7" height="6" rx="3" strokeWidth="5" />
        <rect x="39" y="49" width="7" height="6" rx="3" strokeWidth="5" />
      </g>
      <path d="M24 23v-7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v7" stroke="#e7b04b" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect x="8" y="21" width="48" height="34" rx="9" fill="#3d6b5a" />
      <rect x="19" y="21" width="5.5" height="34" fill="#f4e5d2" />
      <rect x="39.5" y="21" width="5.5" height="34" fill="#f4e5d2" />
      <circle cx="32" cy="38" r="6.5" fill="#f2a93b" />
      <circle cx="32" cy="38" r="2.6" fill="#fff7ea" />
      <rect x="18" y="49" width="7" height="6" rx="3" fill="#e7b04b" />
      <rect x="39" y="49" width="7" height="6" rx="3" fill="#e7b04b" />
    </svg>
  );
}

export function PalmSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round">
        <circle cx="48" cy="14" r="8.5" strokeWidth="6" />
        <ellipse cx="32" cy="56" rx="23" ry="6" strokeWidth="6" />
        <path d="M29 54c0-12 1-22 5-32" strokeWidth="10" fill="none" />
        <path d="M34 22c-8-9-18-8-23-2 7 4 15 5 23 2Z" strokeWidth="6" />
        <path d="M34 22c8-9 19-8 24-2-7 4-16 5-24 2Z" strokeWidth="6" />
        <path d="M34 22c-2-11 3-16 7-18 3 6 2 14-7 18Z" strokeWidth="6" />
      </g>
      <circle cx="48" cy="14" r="8.5" fill="#f2a93b" />
      <ellipse cx="32" cy="56" rx="23" ry="6" fill="#f1d7a8" />
      <path d="M29 54c0-12 1-22 5-32" stroke="#8a5a33" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M34 22c-8-9-18-8-23-2 7 4 15 5 23 2Z" fill="#4c8a6d" />
      <path d="M34 22c8-9 19-8 24-2-7 4-16 5-24 2Z" fill="#3d6b5a" />
      <path d="M34 22c-2-11 3-16 7-18 3 6 2 14-7 18Z" fill="#63a888" />
      <circle cx="27" cy="30" r="3" fill="#8a5a33" />
    </svg>
  );
}

export function PlaneSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round">
        <path d="M7 30 57 8 42 56 31 37Z" strokeWidth="8" />
        <path d="M6 47h9" strokeWidth="6" />
        <path d="M4 55h6" strokeWidth="6" />
      </g>
      <path d="M7 30 57 8 42 56 31 37Z" fill="#fffaf1" />
      <path d="M31 37 57 8 42 56Z" fill="#f4dfc5" />
      <path d="M31 37 57 8" stroke="#d9b98f" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 47h9" stroke="#ffe2b8" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M4 55h6" stroke="#ffe2b8" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export function SparkleSticker({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M32 4c2.4 15 8.6 23.6 28 28-19.4 4.4-25.6 13-28 28-2.4-15-8.6-23.6-28-28 19.4-4.4 25.6-13 28-28Z"
        fill="currentColor"
        stroke="#ffffff"
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

/** Fireworks AI brand mark, drawn from the official logo paths on fireworks.ai. */
export function FireworksMark({ className }: StickerProps) {
  return (
    <svg
      viewBox="0 0 41 20"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
    >
      <path d="M40.2511 19.3241L38.6912 15.5452C37.1798 15.7455 26.2387 16.7805 26.2387 16.7805C26.2387 16.7805 34.8316 9.67497 35.9227 8.8387L34.3627 5.05978L25.2252 14.1992C22.4066 17.0182 23.359 19.3254 27.3412 19.325L40.2511 19.3241Z" />
      <path d="M12.9099 19.325C16.8921 19.3254 17.8445 17.0182 15.0259 14.1992L5.88835 5.05978L4.32835 8.8387C5.41946 9.67497 14.0123 16.7805 14.0123 16.7805C14.0123 16.7805 3.07128 15.7455 1.5599 15.5452L0 19.3241L12.9099 19.325Z" />
      <path d="M22.8931 12.6335L27.8275 0.678162H23.7467C23.3537 2.15429 20.1255 12.6817 20.1255 12.6817C20.1255 12.6817 16.8585 2.0082 16.5044 0.678162H12.4237L17.3579 12.6335C18.8798 16.3212 21.3713 16.3212 22.8931 12.6335Z" />
    </svg>
  );
}
