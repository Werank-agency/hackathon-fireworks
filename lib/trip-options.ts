export type PartKey = "flight" | "transport" | "stay" | "experiences";

export type TripOption = {
  id: string;
  name: string;
  detail: string;
  price: number;
  tag?: string;
  image?: string;
  airline?: string;
  depart?: string;
  arrive?: string;
  from?: string;
  to?: string;
  duration?: string;
  stops?: string;
  route?: string;
};

export type TripPart = {
  key: PartKey;
  label: string;
  options: TripOption[];
};

type OptionDef = Omit<TripOption, "price"> & { share: number };

/**
 * Each option is priced as a share of the traveller's budget, rounded to $5.
 * The default picks (flex + taxis + studio + food) add up to 88% of the budget,
 * leaving a sensible buffer, and every option stays in a realistic range.
 */
const flightDefs: OptionDef[] = [
  {
    id: "direct",
    name: "Direct · carry-on",
    detail: "Hand luggage only",
    tag: "Fastest",
    airline: "TAP Air Portugal",
    depart: "08:15",
    arrive: "10:45",
    from: "LHR",
    to: "LIS",
    duration: "2h 30m",
    stops: "Nonstop",
    share: 0.44,
  },
  {
    id: "flex",
    name: "1 stop · flexible",
    detail: "Free date changes",
    tag: "Best value",
    airline: "easyJet",
    depart: "06:40",
    arrive: "11:20",
    from: "LHR",
    to: "LIS",
    duration: "4h 40m",
    stops: "1 stop · MAD",
    share: 0.36,
  },
  {
    id: "comfort",
    name: "Direct · checked bag",
    detail: "23kg bag included",
    airline: "TAP Air Portugal",
    depart: "14:05",
    arrive: "16:35",
    from: "LHR",
    to: "LIS",
    duration: "2h 30m",
    stops: "Nonstop",
    share: 0.49,
  },
];

const transportDefs: OptionDef[] = [
  {
    id: "taxis",
    name: "Airport transfer + 2 city rides",
    detail: "Door to door, 3 rides",
    tag: "Recommended",
    route: "Airport → Alfama",
    share: 0.08,
  },
  {
    id: "metro",
    name: "Metro & tram pass",
    detail: "5 days, unlimited",
    tag: "Lowest price",
    route: "Airport → city",
    share: 0.04,
  },
  {
    id: "transfer",
    name: "Airport transfer + walks",
    detail: "1 transfer, mostly on foot",
    route: "Airport → Baixa",
    share: 0.055,
  },
];

const stayDefs: OptionDef[] = [
  {
    id: "studio",
    name: "Alfama studio",
    detail: "Entire studio · 5 nights",
    tag: "Guest favourite",
    image: "/demo/stay-alfama.jpg",
    route: "Alfama · 5 nights",
    share: 0.38,
  },
  {
    id: "hostel",
    name: "Baixa private room",
    detail: "Private room · 5 nights",
    tag: "Lowest price",
    image: "/demo/stay-baixa.jpg",
    route: "Baixa · 5 nights",
    share: 0.25,
  },
  {
    id: "boutique",
    name: "Chiado boutique",
    detail: "Design hotel · 5 nights",
    image: "/demo/stay-chiado.jpg",
    route: "Chiado · 5 nights",
    share: 0.5,
  },
];

const experienceDefs: OptionDef[] = [
  {
    id: "food",
    name: "Pastel de nata crawl",
    detail: "2h · six tastings",
    tag: "Popular",
    image: "/demo/exp-food.jpg",
    route: "Alfama · 2h",
    share: 0.06,
  },
  {
    id: "sintra",
    name: "Sintra day trip",
    detail: "Full day · train + palace",
    image: "/demo/exp-sintra.jpg",
    route: "Sintra · full day",
    share: 0.095,
  },
  {
    id: "sail",
    name: "Sunset sail",
    detail: "2h · Tagus river",
    image: "/demo/exp-sail.jpg",
    route: "Tagus · 2h",
    share: 0.08,
  },
];

export const MIN_BUDGET = 450;
export const MAX_BUDGET = 1200;
export const DEFAULT_BUDGET = 750;

function roundPrice(value: number) {
  return Math.max(10, Math.round(value / 5) * 5);
}

function priceOptions(defs: OptionDef[], budget: number): TripOption[] {
  return defs.map(({ share, ...option }) => ({
    ...option,
    price: roundPrice(share * budget),
  }));
}

/** Builds the option set for a given budget so every price scales with what the traveller can spend. */
export function buildTripOptions(budget: number): TripPart[] {
  const safeBudget = Math.min(Math.max(budget, MIN_BUDGET), MAX_BUDGET);
  return [
    {
      key: "flight",
      label: "Flight",
      options: priceOptions(flightDefs, safeBudget),
    },
    {
      key: "transport",
      label: "Transportation",
      options: priceOptions(transportDefs, safeBudget),
    },
    {
      key: "stay",
      label: "Stay",
      options: priceOptions(stayDefs, safeBudget),
    },
    {
      key: "experiences",
      label: "Experience",
      options: priceOptions(experienceDefs, safeBudget),
    },
  ];
}
