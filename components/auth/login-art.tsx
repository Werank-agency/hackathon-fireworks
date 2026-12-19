const INK = "#0b161c";
const CREAM = "#ecfbf7";
const LIGHT = "#d2f5ec";
const GOLD = "#6fddc4";

const STROKE = {
  stroke: INK,
  strokeWidth: 3,
  strokeLinejoin: "round" as const,
  strokeLinecap: "round" as const,
};

function Windows({
  xs,
  ys,
  w = 14,
  h = 22,
  arched = false,
}: {
  xs: number[];
  ys: number[];
  w?: number;
  h?: number;
  arched?: boolean;
}) {
  return (
    <>
      {ys.map((y) =>
        xs.map((x) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={arched ? w / 2 : 2}
            fill={GOLD}
            stroke={INK}
            strokeWidth={2}
          />
        )),
      )}
    </>
  );
}

/** Line-art Lisbon hillside: budget tag, flight path, tram and stacked houses. */
export function LoginArt() {
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[linear-gradient(155deg,#d2f5ec_0%,#a8eada_52%,#7fdcc6_100%)] p-8 text-ink-950 lg:p-10">
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "radial-gradient(rgb(11 22 28 / 0.55) 1px, transparent 1.4px)",
          backgroundSize: "18px 18px",
          maskImage:
            "radial-gradient(85% 80% at 50% 45%, black 35%, transparent)",
        }}
      />

      <div className="relative z-10">
        <p className="font-mono text-[10px] font-semibold tracking-[0.24em] uppercase">
          Doablely / Budget-first travel
        </p>
        <h2 className="mt-4 max-w-md font-display text-4xl leading-[1.06] font-semibold tracking-tight lg:text-5xl">
          One budget.
          <br />
          The whole trip.
        </h2>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-800">
          Flights, stays, local transport and experiences — all added up before
          you book.
        </p>
      </div>

      <svg
        viewBox="0 0 600 520"
        aria-hidden="true"
        className="relative z-10 mx-auto w-full max-w-[34rem] flex-1"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Sun */}
        <g>
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * Math.PI) / 6;
            const r1 = 42;
            const r2 = i % 2 === 0 ? 55 : 50;
            return (
              <line
                key={i}
                x1={498 + Math.cos(a) * r1}
                y1={76 + Math.sin(a) * r1}
                x2={498 + Math.cos(a) * r2}
                y2={76 + Math.sin(a) * r2}
                stroke={INK}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
            );
          })}
          <circle cx={498} cy={76} r={31} fill={CREAM} {...STROKE} />
          <path
            d="M486 84c4 5 20 5 24 0"
            fill="none"
            stroke={INK}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <circle cx={489} cy={70} r={2.4} fill={INK} />
          <circle cx={507} cy={70} r={2.4} fill={INK} />
        </g>

        {/* Cloud */}
        <path
          d="M42 100c-9 0-16-6-16-14s7-14 16-14c2-10 11-17 22-17 12 0 21 7 24 17 3-2 7-3 11-3 10 0 18 7 20 16h5c8 0 14 6 14 13s-6 14-14 14H42Z"
          fill={CREAM}
          {...STROKE}
        />

        {/* Birds */}
        <path
          d="M386 74q6-7 12 0q6-7 12 0M414 90q5-6 10 0q5-6 10 0"
          fill="none"
          stroke={INK}
          strokeWidth={2.2}
          strokeLinecap="round"
        />

        {/* Flight path + paper plane */}
        <path
          d="M236 104C286 56 352 58 408 100"
          fill="none"
          stroke={INK}
          strokeWidth={2.4}
          strokeDasharray="3 9"
          strokeLinecap="round"
          opacity={0.65}
        />
        <g transform="translate(210 114) rotate(-10) scale(0.9)">
          <path d="M-46 8 46-14 16 10 8 32-4 12-28 18Z" fill={CREAM} {...STROKE} />
          <path
            d="M-46 8 16 10M16 10 8 32"
            fill="none"
            stroke={INK}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </g>
        {/* Destination pin */}
        <g transform="translate(412 100)">
          <path
            d="M0 26C-10 14-16 8-16 0a16 16 0 1 1 32 0c0 8-6 14-16 26Z"
            fill={INK}
            stroke={INK}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <circle cx={0} cy={0} r={5.5} fill={GOLD} />
        </g>

        {/* Budget tag */}
        <g>
          <path
            d="M74 150v30"
            stroke={INK}
            strokeWidth={2.4}
            strokeDasharray="3 6"
            strokeLinecap="round"
          />
          <circle cx={74} cy={226} r={38} fill={INK} />
          <circle
            cx={74}
            cy={226}
            r={31}
            fill="none"
            stroke={CREAM}
            strokeWidth={1.6}
            strokeDasharray="2 5"
            opacity={0.7}
          />
          <text
            x={74}
            y={230}
            textAnchor="middle"
            fill={CREAM}
            fontFamily="var(--font-sora)"
            fontWeight={800}
            fontSize={23}
          >
            $750
          </text>
          <text
            x={74}
            y={245}
            textAnchor="middle"
            fill={CREAM}
            fillOpacity={0.75}
            fontFamily="var(--font-sans)"
            fontWeight={700}
            fontSize={7.5}
            letterSpacing={2.2}
          >
            BUDGET
          </text>
        </g>

        {/* Hill + road */}
        <path
          d="M36 446Q300 424 564 446"
          fill="none"
          stroke={INK}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <path
          d="M48 482H552M64 492H536"
          stroke={INK}
          strokeWidth={2.2}
          strokeLinecap="round"
          opacity={0.35}
        />

        {/* Back row */}
        {/* B1 — left tower */}
        <rect x={104} y={286} width={58} height={160} fill={CREAM} {...STROKE} />
        <rect x={97} y={274} width={72} height={13} rx={2} fill={INK} />
        <Windows xs={[118, 142]} ys={[302, 338, 374]} w={14} h={22} />
        <path
          d="M127 446v-24a9 9 0 0 1 18 0v24Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* B2 — gabled house */}
        <rect x={168} y={252} width={76} height={194} fill={CREAM} {...STROKE} />
        <path
          d="M158 254 206 208 254 254Z"
          fill={INK}
          stroke={INK}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <path
          d="M178 242h56M188 232h36"
          stroke={GOLD}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        <Windows xs={[182, 214]} ys={[270, 310, 350, 388]} w={18} h={24} />
        <path
          d="M196 446v-30a11 11 0 0 1 22 0v30Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* B3 — balcony house */}
        <rect x={250} y={282} width={66} height={164} fill={LIGHT} {...STROKE} />
        <path
          d="M244 272h78"
          stroke={INK}
          strokeWidth={3}
          strokeLinecap="round"
        />
        {[250, 270, 290, 310, 320].map((x) => (
          <line
            key={x}
            x1={x}
            y1={272}
            x2={x}
            y2={282}
            stroke={INK}
            strokeWidth={2.2}
          />
        ))}
        <Windows xs={[262, 288]} ys={[298, 334, 398]} w={14} h={22} />
        {/* balcony */}
        <rect x={254} y={366} width={58} height={12} fill={INK} rx={2} />
        <path
          d="M258 378v-12M270 378v-12M282 378v-12M294 378v-12M306 378v-12"
          stroke={INK}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path
          d="M271 446v-28a11 11 0 0 1 22 0v28Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* B4 — stepped-gable house */}
        <rect x={322} y={246} width={88} height={200} fill={CREAM} {...STROKE} />
        <path
          d="M314 248h30v-18h18v-18h12v18h18v18h30Z"
          fill={INK}
          stroke={INK}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <circle cx={366} cy={230} r={6} fill={GOLD} stroke={INK} strokeWidth={2} />
        <Windows xs={[334, 356, 378]} ys={[264, 304, 344]} w={14} h={22} />
        <path
          d="M355 446v-30a11 11 0 0 1 22 0v30Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* B5 — domed house */}
        <rect x={418} y={306} width={64} height={140} fill={LIGHT} {...STROKE} />
        <path
          d="M412 306c4-26 18-38 38-38s34 12 38 38Z"
          fill={INK}
          stroke={INK}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <line
          x1={450}
          y1={268}
          x2={450}
          y2={252}
          stroke={INK}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
        <circle cx={450} cy={248} r={4} fill={GOLD} stroke={INK} strokeWidth={2} />
        <Windows xs={[430, 456]} ys={[322, 356, 390]} w={14} h={20} />
        <path
          d="M440 446v-24a10 10 0 0 1 20 0v24Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* Palm tree */}
        <path
          d="M500 446c-4-42 0-74 8-104l9 2c-7 32-9 66-5 102Z"
          fill={INK}
          stroke={INK}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <g fill={INK} stroke={INK} strokeWidth={2} strokeLinejoin="round">
          <path d="M514 340c-22-16-46-12-62 4 22-3 42 1 58 10Z" />
          <path d="M514 340c12-24 36-28 58-16-20 2-38 12-52 30Z" />
          <path d="M514 340c-18-28-40-36-62-32 22 10 40 24 54 44Z" />
          <path d="M514 340c20-28 42-34 64-28-22 10-40 24-54 44Z" />
          <path d="M514 340c-2-26 10-44 26-52-6 18-10 36-16 54Z" />
        </g>
        <circle cx={512} cy={344} r={6} fill={GOLD} stroke={INK} strokeWidth={2} />

        {/* Tram */}
        <g>
          <path
            d="M124 422 132 404h16l8 18"
            fill="none"
            stroke={INK}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x={72} y={422} width={124} height={46} rx={11} fill={CREAM} {...STROKE} />
          <rect x={80} y={430} width={28} height={19} rx={4} fill={GOLD} stroke={INK} strokeWidth={2} />
          <rect x={114} y={430} width={20} height={19} rx={4} fill={GOLD} stroke={INK} strokeWidth={2} />
          <rect x={140} y={430} width={20} height={19} rx={4} fill={GOLD} stroke={INK} strokeWidth={2} />
          <rect x={166} y={430} width={22} height={19} rx={4} fill={GOLD} stroke={INK} strokeWidth={2} />
          <path
            d="M72 457h124"
            stroke={INK}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <circle cx={98} cy={472} r={8} fill={INK} />
          <circle cx={98} cy={472} r={3} fill={CREAM} />
          <circle cx={170} cy={472} r={8} fill={INK} />
          <circle cx={170} cy={472} r={3} fill={CREAM} />
        </g>

        {/* Foreground shrubs */}
        <g fill={INK} stroke={INK} strokeWidth={2.2} strokeLinejoin="round">
          <path d="M262 446c0-14 10-22 20-20 3-10 18-10 21 2 8-1 14 6 14 18Z" />
          <path d="M532 446c0-12 9-20 18-18 3-9 16-9 19 2 7-1 12 6 12 16Z" />
        </g>
      </svg>

      <div className="relative z-10 flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[0.16em] uppercase">
        {["Flights", "Stay", "Transport", "Experiences"].map((label, i) => (
          <span key={label} className="inline-flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden="true" className="text-ink-700">
                +
              </span>
            )}
            {label}
          </span>
        ))}
        <span aria-hidden="true" className="text-ink-700">
          =
        </span>
        <span className="rounded-md bg-ink px-2.5 py-1 text-white">
          One clear total
        </span>
      </div>
    </div>
  );
}
