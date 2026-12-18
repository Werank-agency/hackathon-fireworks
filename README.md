This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Live inventory: Hotelbeds + Duffel

Doable pulls **live availability and pricing** for stays, transportation (airport transfers + car hire) and experiences from the [Hotelbeds APItude](https://developer.hotelbeds.com/documentation/getting-started/) evaluation API, and **live flights from [Duffel](https://duffel.com/docs/api/overview/test-mode)** (test mode).

### Duffel flights

Flights use Duffel's test mode (`DUFFEL_API_KEY=duffel_test_...`, no charges, no card):

```bash
DUFFEL_API_KEY=duffel_test_...
DUFFEL_API_VERSION=v2
```

- **Flow** (`lib/flights/duffel.ts`): `POST /air/offer_requests?return_offers=false` returns an offer-request id (skipping the ~10 MB inline offers), then `GET /air/offers?offer_request_id=...&limit=20&sort=total_amount&order=asc` fetches the cheapest round-trip fares (~60 KB). Two requests per search, cached 6h with singleflight dedupe (shared cache with Hotelbeds).
- **Origins**: free-text origins are mapped to IATA city codes (`London`/`Heathrow` → `LON`, `Manchester` → `MAN`, …; a raw 3-letter IATA code passes through). Destinations reuse `lib/hotelbeds/codes.ts`.
- **Options**: up to 4 round-trip fares spread across the affordable range (capped by the flight share of the budget), each showing airline, nonstop/stops, outbound + return times and durations, fare brand, cabin, baggage, change/refund rules, CO₂ and the GBP→USD conversion. Airline logos are rendered contained (not cropped).
- **Test mode caveat**: Duffel Airways (`ZZ`) offers are synthetic (unrealistic schedules/prices); other airlines in test mode are sandbox responses. Test-mode data is not bookable live.
- **Fallback**: if Duffel is unavailable, the flight part falls back to illustrative fares with a notice on the option board.

### Environment variables

Add these to `.env` (server-side only — never expose them to the client):

```bash
# Hotels suite (also the shared fallback)
HOTELBEDS_API_KEY=your_hotels_api_key
HOTELBEDS_SECRET=your_hotels_secret
# Per-suite keys — each suite has its own API key + secret on the dashboard
HOTELBEDS_ACTIVITIES_KEY=
HOTELBEDS_ACTIVITIES_SECRET=
HOTELBEDS_TRANSFERS_KEY=
HOTELBEDS_TRANSFERS_SECRET=
HOTELBEDS_BUNDLE_KEY=
HOTELBEDS_BUNDLE_SECRET=
HOTELBEDS_ENV=test          # test -> api.test.hotelbeds.com, live -> api.hotelbeds.com
HOTELBEDS_DAILY_LIMIT=50    # evaluation quota per UTC day
HOTELBEDS_RATE_LIMIT=8      # max requests per window
HOTELBEDS_RATE_WINDOW_MS=4000
```

Each suite request uses its own key (`lib/hotelbeds/client.ts` maps the path to a suite and signs with that suite's key + secret, falling back to the Hotels secret when no suite-specific secret is set).

For Cloudflare Workers deploy the keys/secrets with `wrangler secret put` instead of putting them in `wrangler.jsonc`.

### Authentication

Every request sends `Api-key` and `X-Signature`, where the signature is the SHA-256 hex digest of `apiKey + secret + unixSeconds` (`lib/hotelbeds/client.ts`).

### Evaluation limits

Each Hotelbeds API bucket has its own daily quota on the evaluation plan — the limits are **not** shared between suites:

| API bucket | Evaluation limit |
| --- | --- |
| Hotels availability (`hotel-api`) | 50 req/day |
| Hotel content (`hotel-content-api`) | 50 req/day |
| Activities (`activity-api`) | 5,000 req/day |
| Transfers (`transfer-api`) | 50,000 req/day |
| Car hire (`carhire-*`) | 50 req/day (not enabled on these keys) |

The integration tracks each bucket independently (`lib/hotelbeds/rate-limit.ts`), syncs the counters from Hotelbeds' own `x-ratelimit-limit` / `x-ratelimit-remaining` / `x-ratelimit-reset` response headers, and enforces the **8 requests / 4 seconds** sliding window per bucket with a serialized queue. An exhausted suite never blocks another. Responses are cached 6h with singleflight dedupe (`lib/hotelbeds/cache.ts`) so a new plan makes at most ~4 suite calls (+ content lookups cached 24h) and amendments that do not change destination or dates make none.

### Arbitrary destinations

Catalog cities (`lib/journey-engine.ts`) have hand-tuned blurbs, but **any** destination works: `lib/hotelbeds/codes.ts` resolves the city against a world airport dataset (`lib/airports-dataset.ts` + `lib/airports-data.json`, 7,200+ cities) for its IATA code and coordinates, and falls back to OpenStreetMap Nominatim geocoding (`lib/hotelbeds/geocode.ts`, cached 24h) + nearest airport when needed. Activities use the GPS filter (`{ type: "gps", latitude, longitude }`) so experiences resolve for every city, including places without a Hotelbeds destination code.

### Option details and photos

Live options carry the extra data Hotelbeds returns: hotel photos + description + address (via one bulk `/hotel-content-api/1.0/hotels` call per plan), activity galleries, highlights and included/excluded items, and transfer vehicle images, journey time, capacity, luggage and supplier. The option widget renders these as horizontal cards with a photo, and a **View details** toggle expands the full description, facts grid, included/excluded lists and photo gallery.

### Fallback behaviour

Each part falls back independently: if credentials are rejected, the quota is spent, the suite is not enabled on the key (`403 Access to this API has been disallowed`), or no inventory is returned, the planner keeps illustrative options for that part only and shows a notice on the option board. Disabled suites are remembered in-process so they are not re-called on every plan. Prices returned in EUR/GBP are converted to USD using fixed demo FX rates (`lib/hotelbeds/currency.ts`); the original amount is shown on the card. Flights fall back the same way when Duffel is unavailable.

> Note: each suite key is bound to its own secret on the Hotelbeds dashboard. The **Hotels**, **Activities** and **Transfers** suites are live with the per-suite credentials configured in `.env`; **Car Hire** is not enabled on these keys and keeps illustrative options with a clear notice. The **Bundle** key/secret are stored for the future booking-confirmation flow (not enabled in the UI yet).

> Duffel notes: **Flights** work in test mode. **Duffel Stays** returns `403 This feature is not enabled for your account` until Duffel enables it on the account (request via duffel.com/contact-us → "Get access to Duffel Stays"). **Duffel Cars** works only against the Duffel Test Drive sandbox coordinates (`-24.38, -128.32`), which return synthetic test scenarios rather than real destination cars.

### Transfers

Transfer availability returns ARRIVAL and DEPARTURE as separate one-way services, each with its own `price.totalAmount` and `rateKey`. The adapter pairs them by service and sums both directions into the round-trip price, keeping both rate keys on the option (`rateKey` + `rateKeys`).

### Trip dates

Hotelbeds needs concrete check-in/check-out dates, so the new-journey modal includes a departure date picker (defaults to 30 days from today). Changing the number of nights or the check-in date refreshes live inventory for the new dates.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
