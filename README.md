![Doablely — AI budget-first travel planner](docs/hero.png)

# ✈️ Doablely

### Everyone deserves a break. Let's make it Doablely.

**Doablely** is an AI travel agent that plans your **entire trip around one number: your budget**.
Tell it what you can spend — it researches flights, stays, transportation and experiences, then
hands you a complete plan with one clear total. Change your mind? Just ask.

[![Live site](https://img.shields.io/badge/🌐_Live_site-doablely.com-0b7e6c?style=for-the-badge)](https://doablely.com)
[![Fireworks Buildathon](https://img.shields.io/badge/🔥_Fireworks_Ultra--fast_Buildathon-Entry-0b161c?style=for-the-badge)](https://fireworks.ai/)
[![Built with Cursor](https://img.shields.io/badge/🤖_Built_with-Cursor-33454d?style=for-the-badge)](https://cursor.com)

`Next.js 16` · `Fireworks AI` · `PocketBase` · `TypeScript` · `Docker`

---

## 🤔 The problem

Planning a trip means juggling flights, hotels, transfers and activities across a dozen tabs —
while doing mental arithmetic to stay on budget. Change the destination and you start over.

## 💡 The solution

Doablely flips planning around: **the budget comes first.**

You give one number and a rough idea. The AI agent researches real options, adds up the whole
trip, and shows you the total **before** you book. Ask for changes in plain English —
*"can we go somewhere warmer?"*, *"find cheaper stays"* — and the agent re-researches and re-fits
the plan to your budget.

## ⚙️ How it works

| | |
|---|---|
| **1 · Tell it your budget** | One number covers the *whole* trip — flights, stay, transportation, experiences. |
| **2 · The agent researches** | Live flights, stays, car hire and activities are pulled in and priced in USD. |
| **3 · One clear total** | Compare options with the full trip cost in plain sight — no surprises at checkout. |
| **4 · Change anything by chat** | "Make it warmer", "nicer hotel", "direct flight" — the plan re-fits to budget. |

## 🧠 Powered by Fireworks AI

Doablely's agent runs on **Fireworks** via `@ai-sdk/fireworks`, using
`accounts/fireworks/models/deepseek-v4p1-flash` (configurable with `FIREWORKS_MODEL`).

The model drives a tool-calling agent with six tools:

| Tool | What it does |
|---|---|
| `research_journey` | Full trip research: destination + dates + party → complete budget-first plan |
| `change_budget` | Re-fits the plan to a new budget (live re-pricing) |
| `change_nights` | Changes trip length / check-in date and refreshes live inventory |
| `change_origin` | Changes the departure place and re-searches flights |
| `change_party` | Updates adults/children and re-prices stays, flights and cars |
| `change_part` | Swaps a flight / stay / transport / experience, honoring feature wishes |

It understands free-text routes ("from Poland to UK"), resolves countries to their main city,
captures party size, check-in dates, stay features ("with a swimming pool") and experience
interests ("camels") — then streams its research steps into the chat as it works.

> 🛠️ **Coding agent:** this project was built end-to-end with **Cursor** on Windows.

## 🏗️ Architecture

```
            ┌─────────────────────────────┐
            │   Next.js 16 (App Router)   │
            │  landing · dashboard · chat │
            └──────────────┬──────────────┘
                           │  /api/chat  (streaming UI messages)
                           ▼
            ┌─────────────────────────────┐
            │   AI agent (Fireworks)      │
            │   deepseek-v4p1-flash       │
            │   6 tools · streaming steps │
            └──────┬───────────────┬──────┘
                   │               │
        tool calls │               │ plan + steps
                   ▼               ▼
   ┌───────────────────────┐  ┌──────────────────┐
   │  Inventory gateway    │  │    PocketBase    │
   │  flights · hotels     │  │  auth (Google    │
   │  cars · activities    │  │  OAuth2) + data  │
   └───────────────────────┘  └──────────────────┘
```

- **Inventory gateway** — one REST gateway (`INVENTORY_URL` + `INVENTORY_KEY`) serving
`/flights/search`, `/hotels/search|offers`, `/cars/search`, `/klook/search` and more.
Results are cached (with single-flight) and converted to USD.
- **PocketBase** — Google OAuth sign-in, `journeys` (chat + plan persistence) and `bookings`
(demo checkout) collections, plus realtime SSE updates through `/api/realtime`.
- **Journey engine** — deterministic planner that builds the four trip parts, fits picks to
budget, and routes airport transfers when the stay or flight changes.

## 🚀 Getting started

**Prerequisites:** Node.js 20+ (24 recommended), an account on
[fireworks.ai](https://fireworks.ai/) for an API key, and a PocketBase instance.

```bash
# Clone the repository
git clone https://github.com/Werank-agency/hackathon-fireworks.git
cd hackathon-fireworks

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env    # then fill in the values

# Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **"Try the real app live"**.

### Environment variables

| Variable | Purpose |
|---|---|
| `POCKETBASE_URL` / `NEXT_PUBLIC_POCKETBASE_URL` | Your PocketBase host (server / client) |
| `POCKETBASE_ADMIN_EMAIL` / `POCKETBASE_ADMIN_PASSWORD` | Superuser credentials (server-only) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth2 for PocketBase sign-in |
| `FIREWORKS_API_KEY` | Fireworks API key for the AI agent |
| `FIREWORKS_MODEL` | Model id (default: `accounts/fireworks/models/deepseek-v4p1-flash`) |
| `INVENTORY_KEY` / `INVENTORY_URL` | Live inventory gateway auth + base URL |

> Never commit real keys. `.env*` is git-ignored; `.env.example` documents the shape.

### 🐳 Run with Docker

The repo ships with a multi-stage [`Dockerfile`](Dockerfile) (Node 24, Next.js **standalone**
output) and a [`.dockerignore`](.dockerignore). Pass your env vars at run time — never bake
secrets into the image.

```bash
# Build the image
docker build -t doablely .

# Run it (swap in your own values)
docker run -d --name doablely -p 3000:3000 \
  -e POCKETBASE_URL=http://your-pocketbase-host \
  -e NEXT_PUBLIC_POCKETBASE_URL=http://your-pocketbase-host \
  -e FIREWORKS_API_KEY=your-fireworks-key \
  -e INVENTORY_KEY=your-inventory-key \
  -e INVENTORY_URL=https://your-inventory-gateway \
  doablely
```

Open [http://localhost:3000](http://localhost:3000). On **Dokploy / any Docker host**, create
an app from this GitHub repo, pick the **Dockerfile** build type, add the environment
variables above, and point your domain at port `3000` (HTTPS via Let's Encrypt).

For **Cloudflare Workers**, `npm run cf:build && npm run cf:deploy` uses OpenNext instead.

### Production build (without Docker)

```bash
npm run build      # production build (standalone)
npm run start      # serve the production build
```

## 💬 Example conversation

> **Traveller:** *"Find us a relaxing weekend away with good food, £500, 2 adults, 3 nights."*

Doablely researches destinations, picks flights + stay + transport + experiences that fit,
and shows the whole trip at one price — with every step streamed as it works.

> **Traveller:** *"Can we go somewhere warmer instead?"*

The agent re-researches, keeps the budget ceiling, swaps the destination and re-fits every part.

Other things it handles: *"change my budget to 600"*, *"other stays with a swimming pool"*,
*"airport transfer from Oxford Circus"*, *"I want car hire"*, *"a more interesting experience"*.

## ⚠️ Error handling & limitations

- **Graceful fallbacks** — if a live suite (flights/stays/cars/activities) fails, is
rate-limited or returns nothing, that part falls back to clearly-labelled illustrative
options instead of breaking the plan.
- **Budget is a ceiling** — options are filtered server-side by budget and the plan always
shows how much is left under the cap.
- **Demo checkout** — payments are simulated for the hackathon (test card `4242…`, only the
last 4 digits are stored). No real charge is made; booking confirmations and tickets are
generated locally.
- **Demo currency rates** — non-USD prices are converted with fixed demo rates.

## 🔮 Future improvements

- More flight/hotel providers and flexible-date search
- Partnership with more providers
- Real payment processing and provider-side booking
- Multi-city and group trip planning
- Personalised recommendations from past journeys

## 🙌 Credits

- [Fireworks AI](https://fireworks.ai/) — model inference for the travel agent
- [Next.js](https://nextjs.org/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [shadcn](https://ui.shadcn.com/) — UI stack
- [PocketBase](https://pocketbase.io/) — auth & data
- [Leaflet](https://leafletjs.com/) + OpenStreetMap / Nominatim — maps and place search
- [Lucide](https://lucide.dev/) — icons

---

Built with 🔥 for the Fireworks Ultra-fast Buildathon · Powered by [doablely.com](https://doablely.com)
