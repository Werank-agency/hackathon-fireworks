import type {
  FlightLeg,
  FlightSegment,
  JourneyLiveStatus,
  JourneyOption,
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
  JourneyPreferences,
  JourneySelections,
  LiveInventory,
  RoomOffer,
  TransferLeg,
} from "@/lib/journey-types";
import { PART_PROVIDERS } from "@/lib/providers";
import { checkOutFor, defaultCheckIn, normalizeCheckIn } from "@/lib/dates";
import { cityAirportCode, originAirportCode } from "@/lib/airports";
import { CITY_COORDS } from "@/lib/city-coords";

export const MIN_BUDGET = 150;
export const MAX_BUDGET = 50000;
export const DEFAULT_BUDGET = 750;
export const MIN_NIGHTS = 1;
export const MAX_NIGHTS = 30;
export const DEFAULT_NIGHTS = 5;
export const DEFAULT_ORIGIN = "London";

export type CityInfo = {
  country: string;
  city: string;
  blurb: string;
  flightHours: number;
  stayNames: [string, string, string];
  stayAreas: [string, string, string];
  experienceNames: [string, string, string];
  experienceDetails: [string, string, string];
};

const DESTINATIONS: CityInfo[] = [
  {
    country: "Croatia",
    city: "Split",
    blurb: "Diocletian's palace, Adriatic swims and Marjan sunsets.",
    flightHours: 2.7,
    stayNames: ["Varoš room", "Diocletian studio", "Marjan view hotel"],
    stayAreas: ["Varoš", "Old Town", "Marjan"],
    experienceNames: ["Seafood & wine crawl", "Blue Lagoon day trip", "Marjan sunset walk"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + swim", "2h · coastal trail"],
  },
  {
    country: "France",
    city: "Paris",
    blurb: "Bakery mornings, museum afternoons and Seine evenings.",
    flightHours: 1.4,
    stayNames: ["Canal Saint-Martin room", "Le Marais studio", "Saint-Germain hotel"],
    stayAreas: ["Canal Saint-Martin", "Le Marais", "Saint-Germain"],
    experienceNames: ["Bakery & cheese crawl", "Versailles day trip", "Seine sunset cruise"],
    experienceDetails: ["2.5h · six tastings", "Full day · train + palace", "1h · river boat"],
  },
  {
    country: "Germany",
    city: "Berlin",
    blurb: "Street food, gallery courtyards and late-night kiez bars.",
    flightHours: 1.9,
    stayNames: ["Kreuzberg room", "Prenzlauer Berg flat", "Mitte hotel"],
    stayAreas: ["Kreuzberg", "Prenzlauer Berg", "Mitte"],
    experienceNames: ["Street food crawl", "Potsdam day trip", "Spree sunset kayak"],
    experienceDetails: ["2.5h · five stops", "Full day · train + palaces", "2h · river paddle"],
  },
  {
    country: "Greece",
    city: "Athens",
    blurb: "Ancient ruins, rooftop views and long taverna dinners.",
    flightHours: 3.8,
    stayNames: ["Psyrri room", "Plaka studio", "Koukaki rooftop hotel"],
    stayAreas: ["Psyrri", "Plaka", "Koukaki"],
    experienceNames: ["Souvlaki & mezze crawl", "Cape Sounion day trip", "Lycabettus sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · coastal drive", "1.5h · hilltop views"],
  },
  {
    country: "Indonesia",
    city: "Bali",
    blurb: "Rice terraces, surf breaks and clifftop temple sunsets.",
    flightHours: 16,
    stayNames: ["Canggu guesthouse", "Ubud villa", "Uluwatu cliff hotel"],
    stayAreas: ["Canggu", "Ubud", "Uluwatu"],
    experienceNames: ["Warung food crawl", "Nusa Penida day trip", "Uluwatu sunset temple"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + snorkel", "2h · clifftop"],
  },
  {
    country: "Italy",
    city: "Florence",
    blurb: "Renaissance lanes, Tuscan wine and hilltop viewpoints.",
    flightHours: 2.4,
    stayNames: ["Oltrarno room", "Santa Croce studio", "Duomo view hotel"],
    stayAreas: ["Oltrarno", "Santa Croce", "Duomo"],
    experienceNames: ["Tuscan wine tasting", "Chianti day trip", "Piazzale Michelangelo sunset"],
    experienceDetails: ["2h · five pours", "Full day · vineyard tour", "1.5h · sunset walk"],
  },
  {
    country: "Italy",
    city: "Rome",
    blurb: "Ruins, trattorias and gelato on every cobbled corner.",
    flightHours: 2.6,
    stayNames: ["Trastevere room", "Monti loft", "Centro storico hotel"],
    stayAreas: ["Trastevere", "Monti", "Centro Storico"],
    experienceNames: ["Pasta & gelato crawl", "Ostia antica day trip", "Aventine sunset walk"],
    experienceDetails: ["2.5h · six stops", "Half day · train + ruins", "2h · viewpoints"],
  },
  {
    country: "Japan",
    city: "Tokyo",
    blurb: "Neon crossings, quiet shrines and late-night ramen counters.",
    flightHours: 14,
    stayNames: ["Shimokitazawa room", "Asakusa ryokan", "Shinjuku skyline hotel"],
    stayAreas: ["Shimokitazawa", "Asakusa", "Shinjuku"],
    experienceNames: ["Ramen & izakaya crawl", "Hakone day trip", "Shibuya sunset walk"],
    experienceDetails: ["2.5h · four stops", "Full day · ropeway + onsen", "2h · city views"],
  },
  {
    country: "Mexico",
    city: "Mexico City",
    blurb: "Taco stands, leafy colonias and world-class museums.",
    flightHours: 11,
    stayNames: ["Roma room", "Condesa apartment", "Centro hotel"],
    stayAreas: ["Roma", "Condesa", "Centro"],
    experienceNames: ["Taco crawl", "Teotihuacán day trip", "Xochimilco sunset boat"],
    experienceDetails: ["2.5h · five taquerias", "Full day · pyramids", "2h · trajinera"],
  },
  {
    country: "Morocco",
    city: "Marrakech",
    blurb: "Souk colours, riad courtyards and Atlas foothills.",
    flightHours: 3.9,
    stayNames: ["Medina riad room", "Kasbah riad", "Palmeraie hotel"],
    stayAreas: ["Medina", "Kasbah", "Palmeraie"],
    experienceNames: ["Souk street food crawl", "Atlas Mountains day trip", "Agafay sunset camel ride"],
    experienceDetails: ["2.5h · five stops", "Full day · Berber villages", "2h · desert camp"],
  },
  {
    country: "Netherlands",
    city: "Amsterdam",
    blurb: "Canal bridges, brown cafés and easy bike days.",
    flightHours: 1.3,
    stayNames: ["Jordaan room", "De Pijp apartment", "Canal ring hotel"],
    stayAreas: ["Jordaan", "De Pijp", "Canal Ring"],
    experienceNames: ["Stroopwafel & coffee crawl", "Zaanse Schans day trip", "Canal sunset cruise"],
    experienceDetails: ["2h · five stops", "Half day · windmills", "1.5h · open boat"],
  },
  {
    country: "Portugal",
    city: "Lisbon",
    blurb: "Tiled streets, pastel de nata mornings and sunset miradouros.",
    flightHours: 2.6,
    stayNames: ["Baixa private room", "Alfama studio", "Chiado boutique"],
    stayAreas: ["Baixa", "Alfama", "Chiado"],
    experienceNames: ["Pastel de nata crawl", "Sintra day trip", "Sunset sail"],
    experienceDetails: ["2h · six tastings", "Full day · train + palace", "2h · Tagus river"],
  },
  {
    country: "Portugal",
    city: "Porto",
    blurb: "Douro views, azulejo tiles and port cellars.",
    flightHours: 2.4,
    stayNames: ["Bonfim guesthouse", "Ribeira loft", "Cedofeita design flat"],
    stayAreas: ["Bonfim", "Ribeira", "Cedofeita"],
    experienceNames: ["Port wine tasting", "Douro valley trip", "Six bridges cruise"],
    experienceDetails: ["2h · five cellars", "Full day · river cruise", "1h · Douro river"],
  },
  {
    country: "Spain",
    city: "Barcelona",
    blurb: "Gaudí curves, tapas bars and Mediterranean swims.",
    flightHours: 2.2,
    stayNames: ["Gràcia room", "Eixample apartment", "Gothic Quarter hotel"],
    stayAreas: ["Gràcia", "Eixample", "Gothic Quarter"],
    experienceNames: ["Tapas crawl", "Montserrat day trip", "Barceloneta sunset paddle"],
    experienceDetails: ["2.5h · five bars", "Full day · train + monastery", "2h · beach paddle"],
  },
  {
    country: "Spain",
    city: "Madrid",
    blurb: "Late dinners, grand plazas and the Prado.",
    flightHours: 2.5,
    stayNames: ["Malasaña room", "La Latina flat", "Salamanca hotel"],
    stayAreas: ["Malasaña", "La Latina", "Salamanca"],
    experienceNames: ["Tapas & vermouth crawl", "Toledo day trip", "Retiro park picnic"],
    experienceDetails: ["2.5h · four bars", "Full day · high-speed train", "2h · rowboat"],
  },
  {
    country: "Thailand",
    city: "Bangkok",
    blurb: "Night markets, river ferries and golden temples.",
    flightHours: 12,
    stayNames: ["Ari guesthouse", "Riverside inn", "Sukhumvit hotel"],
    stayAreas: ["Ari", "Riverside", "Sukhumvit"],
    experienceNames: ["Street food crawl", "Ayutthaya day trip", "Chao Phraya sunset boat"],
    experienceDetails: ["2.5h · six stalls", "Full day · train + temples", "1.5h · river ferry"],
  },
  {
    country: "United Kingdom",
    city: "Edinburgh",
    blurb: "Old Town closes, castle views and cosy pubs.",
    flightHours: 1.3,
    stayNames: ["Leith room", "Old Town flat", "New Town hotel"],
    stayAreas: ["Leith", "Old Town", "New Town"],
    experienceNames: ["Whisky & pie crawl", "Highlands day trip", "Arthur's Seat sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · lochs + castles", "2h · hill walk"],
  },
  {
    country: "United States",
    city: "New York",
    blurb: "Skyline walks, slice joints and late-night jazz.",
    flightHours: 8,
    stayNames: ["Bushwick room", "West Village apartment", "Midtown hotel"],
    stayAreas: ["Bushwick", "West Village", "Midtown"],
    experienceNames: ["Bagel & pizza crawl", "Storm King day trip", "Brooklyn Bridge sunset walk"],
    experienceDetails: ["2.5h · five stops", "Full day · bus + sculpture park", "2h · skyline views"],
  },
  // ── Expanded catalog ────────────────────────────────────────────────────
  {
    country: "Croatia",
    city: "Dubrovnik",
    blurb: "City walls, marble lanes and Adriatic kayak trips.",
    flightHours: 2.9,
    stayNames: ["Old Town room", "Ploče flat", "Lapad hotel"],
    stayAreas: ["Old Town", "Ploče", "Lapad"],
    experienceNames: ["Seafood & wine crawl", "Elaphiti islands boat day", "City walls sunset walk"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + swim", "1.5h · ramparts"],
  },
  {
    country: "France",
    city: "Lyon",
    blurb: "Bouchon bistros, silk-weaver lanes and Rhône riverbanks.",
    flightHours: 1.6,
    stayNames: ["Croix-Rousse room", "Vieux Lyon studio", "Bellecour hotel"],
    stayAreas: ["Croix-Rousse", "Vieux Lyon", "Bellecour"],
    experienceNames: ["Bouchon food crawl", "Beaujolais wine day trip", "Fourvière sunset walk"],
    experienceDetails: ["2.5h · five bistros", "Half day · vineyard drive", "1.5h · hilltop basilica"],
  },
  {
    country: "France",
    city: "Marseille",
    blurb: "Vieux-Port mornings, Calanques swims and bouillabaisse.",
    flightHours: 1.9,
    stayNames: ["Le Panier room", "Cours Julien flat", "Vieux-Port hotel"],
    stayAreas: ["Le Panier", "Cours Julien", "Vieux-Port"],
    experienceNames: ["Pastis & seafood crawl", "Calanques boat day", "Notre-Dame de la Garde sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · boat + swim", "1.5h · panoramic basilica"],
  },
  {
    country: "France",
    city: "Nice",
    blurb: "Promenade walks, old-town markets and Riviera swims.",
    flightHours: 2,
    stayNames: ["Vieux Nice room", "Port studio", "Promenade hotel"],
    stayAreas: ["Vieux Nice", "Port", "Promenade"],
    experienceNames: ["Niçoise market tasting", "Èze & Monaco day trip", "Colline du Château sunset"],
    experienceDetails: ["2h · six tastings", "Half day · coastal train", "1.5h · hilltop park"],
  },
  {
    country: "Germany",
    city: "Munich",
    blurb: "Beer halls, surfers on the Eisbach and Alpine day trips.",
    flightHours: 1.9,
    stayNames: ["Glockenbach room", "Schwabing flat", "Altstadt hotel"],
    stayAreas: ["Glockenbach", "Schwabing", "Altstadt"],
    experienceNames: ["Beer hall & pretzel crawl", "Neuschwanstein day trip", "Isar river sunset ride"],
    experienceDetails: ["2.5h · four halls", "Full day · train + castle", "2h · riverside cycle"],
  },
  {
    country: "Germany",
    city: "Hamburg",
    blurb: "Harbour ferries, Speicherstadt brick and fish rolls.",
    flightHours: 1.6,
    stayNames: ["Sternschanze room", "HafenCity flat", "Speicherstadt hotel"],
    stayAreas: ["Sternschanze", "HafenCity", "Speicherstadt"],
    experienceNames: ["Harbour street food crawl", "Elbphilharmonie plaza visit", "Alster lake sunset paddle"],
    experienceDetails: ["2.5h · five stops", "1.5h · skyline views", "2h · SUP rental"],
  },
  {
    country: "Greece",
    city: "Santorini",
    blurb: "Whitewashed villages, caldera views and volcanic beaches.",
    flightHours: 3.9,
    stayNames: ["Fira cave room", "Imerovigli suite", "Oia windmill hotel"],
    stayAreas: ["Fira", "Imerovigli", "Oia"],
    experienceNames: ["Caldera wine tasting", "Catamaran volcano cruise", "Oia sunset walk"],
    experienceDetails: ["2h · three wineries", "Half day · swim + hot springs", "1.5h · cliffside paths"],
  },
  {
    country: "Indonesia",
    city: "Jakarta",
    blurb: "Street satay, glitzy malls and old Batavia lanes.",
    flightHours: 15,
    stayNames: ["Menteng room", "Kemang guesthouse", "SCBD hotel"],
    stayAreas: ["Menteng", "Kemang", "SCBD"],
    experienceNames: ["Street satay crawl", "Thousand Islands day trip", "Kota Tua sunset walk"],
    experienceDetails: ["2.5h · five stalls", "Full day · speedboat", "1.5h · colonial square"],
  },
  {
    country: "Italy",
    city: "Venice",
    blurb: "Canal alleys, cicchetti bars and lagoon islands.",
    flightHours: 2.2,
    stayNames: ["Cannaregio room", "Dorsoduro studio", "Grand Canal hotel"],
    stayAreas: ["Cannaregio", "Dorsoduro", "San Marco"],
    experienceNames: ["Cicchetti & spritz crawl", "Murano & Burano day trip", "Rialto sunset gondola"],
    experienceDetails: ["2.5h · five bacari", "Half day · vaporetto + glass", "1h · canal ride"],
  },
  {
    country: "Italy",
    city: "Milan",
    blurb: "Design showrooms, aperitivo hours and Duomo rooftops.",
    flightHours: 1.9,
    stayNames: ["Navigli room", "Brera studio", "Porta Nuova hotel"],
    stayAreas: ["Navigli", "Brera", "Porta Nuova"],
    experienceNames: ["Aperitivo crawl", "Lake Como day trip", "Duomo rooftop sunset"],
    experienceDetails: ["2.5h · five bars", "Full day · train + lake ferry", "1.5h · terraces"],
  },
  {
    country: "Japan",
    city: "Kyoto",
    blurb: "Temple gardens, bamboo groves and kaiseki dinners.",
    flightHours: 14.5,
    stayNames: ["Gion machiya", "Higashiyama ryokan", "Arashiyama hotel"],
    stayAreas: ["Gion", "Higashiyama", "Arashiyama"],
    experienceNames: ["Nishiki market tasting", "Arashiyama bamboo day trip", "Fushimi Inari sunset walk"],
    experienceDetails: ["2h · six stalls", "Half day · train + grove", "2h · shrine trails"],
  },
  {
    country: "Japan",
    city: "Osaka",
    blurb: "Neon canals, takoyaki stalls and castle moats.",
    flightHours: 14,
    stayNames: ["Namba room", "Shinsekai guesthouse", "Umeda hotel"],
    stayAreas: ["Namba", "Shinsekai", "Umeda"],
    experienceNames: ["Dotonbori street food crawl", "Nara deer day trip", "Osaka castle sunset"],
    experienceDetails: ["2.5h · five stalls", "Full day · train + park", "1.5h · moat walk"],
  },
  {
    country: "Mexico",
    city: "Cancún",
    blurb: "Turquoise shallows, cenote swims and Maya ruins.",
    flightHours: 10.5,
    stayNames: ["Downtown room", "Playa hostel", "Hotel Zone resort"],
    stayAreas: ["Downtown", "Playa", "Hotel Zone"],
    experienceNames: ["Taco & marquesita crawl", "Chichén Itzá day trip", "Isla Mujeres sunset sail"],
    experienceDetails: ["2.5h · five stops", "Full day · ruins + cenote", "2h · catamaran"],
  },
  {
    country: "Morocco",
    city: "Casablanca",
    blurb: "Ocean promenades, Art Deco streets and mint tea.",
    flightHours: 3.6,
    stayNames: ["Gauthier room", "Habous riad", "Corniche hotel"],
    stayAreas: ["Gauthier", "Habous", "Corniche"],
    experienceNames: ["Souk & street food crawl", "Rabat day trip", "Hassan II mosque sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · train + medina", "1.5h · oceanfront"],
  },
  {
    country: "Portugal",
    city: "Funchal",
    blurb: "Levada walks, cable cars and Atlantic sunsets.",
    flightHours: 3.8,
    stayNames: ["Zona Velha room", "Monte guesthouse", "Lido hotel"],
    stayAreas: ["Zona Velha", "Monte", "Lido"],
    experienceNames: ["Madeira wine tasting", "Pico do Arieiro day trip", "Funchal harbour sunset"],
    experienceDetails: ["2h · five cellars", "Half day · mountain drive", "1.5h · waterfront walk"],
  },
  {
    country: "Spain",
    city: "Seville",
    blurb: "Orange trees, flamenco tablaos and tapas alleys.",
    flightHours: 2.7,
    stayNames: ["Triana room", "Santa Cruz studio", "Alameda hotel"],
    stayAreas: ["Triana", "Santa Cruz", "Alameda"],
    experienceNames: ["Tapas & sherry crawl", "Córdoba day trip", "Plaza de España sunset"],
    experienceDetails: ["2.5h · five bars", "Full day · high-speed train", "1.5h · park rowboat"],
  },
  {
    country: "Spain",
    city: "Valencia",
    blurb: "Futuristic arts, paella origins and long beach walks.",
    flightHours: 2.4,
    stayNames: ["Ruzafa room", "El Carmen flat", "City of Arts hotel"],
    stayAreas: ["Ruzafa", "El Carmen", "City of Arts"],
    experienceNames: ["Paella cooking class", "Albufera day trip", "Turia gardens sunset ride"],
    experienceDetails: ["2.5h · market + pan", "Half day · boat + rice fields", "2h · bike rental"],
  },
  {
    country: "Spain",
    city: "Mallorca",
    blurb: "Hidden coves, Serra tram rides and old-town markets.",
    flightHours: 2.5,
    stayNames: ["Palma old town room", "Deià guesthouse", "Portixol hotel"],
    stayAreas: ["Palma Old Town", "Deià", "Portixol"],
    experienceNames: ["Sobrassada & wine tasting", "Sóller train day trip", "Cala sunset swim"],
    experienceDetails: ["2h · five stops", "Full day · vintage train + tram", "1.5h · cliff cove"],
  },
  {
    country: "Thailand",
    city: "Chiang Mai",
    blurb: "Temple bells, night bazaars and jungle waterfalls.",
    flightHours: 12.5,
    stayNames: ["Old City room", "Nimman flat", "Riverside resort"],
    stayAreas: ["Old City", "Nimman", "Riverside"],
    experienceNames: ["Night bazaar food crawl", "Doi Inthanon day trip", "Riverside sunset lanterns"],
    experienceDetails: ["2.5h · six stalls", "Full day · waterfalls + temple", "1.5h · riverside bar"],
  },
  {
    country: "Thailand",
    city: "Phuket",
    blurb: "Andaman beaches, longtail boats and old-town shophouses.",
    flightHours: 12.5,
    stayNames: ["Old Town room", "Kata beach bungalow", "Rawai villa"],
    stayAreas: ["Old Town", "Kata", "Rawai"],
    experienceNames: ["Seafood market crawl", "Phi Phi island day trip", "Promthep sunset viewpoint"],
    experienceDetails: ["2.5h · five stalls", "Full day · speedboat + snorkel", "1.5h · clifftop cape"],
  },
  {
    country: "United Kingdom",
    city: "Manchester",
    blurb: "Music venues, industrial heritage and Curry Mile.",
    flightHours: 1,
    stayNames: ["Northern Quarter room", "Ancoats flat", "Castlefield hotel"],
    stayAreas: ["Northern Quarter", "Ancoats", "Castlefield"],
    experienceNames: ["Curry Mile food crawl", "Peak District day trip", "Canal Street sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · train + hills", "1.5h · canalside walk"],
  },
  {
    country: "United Kingdom",
    city: "Glasgow",
    blurb: "Victorian sandstone, live music and friendly pubs.",
    flightHours: 1.3,
    stayNames: ["West End room", "Merchant City flat", "Southside guesthouse"],
    stayAreas: ["West End", "Merchant City", "Southside"],
    experienceNames: ["Whisky & haggis crawl", "Loch Lomond day trip", "Clyde sunset walk"],
    experienceDetails: ["2.5h · five pubs", "Full day · train + loch cruise", "1.5h · riverside"],
  },
  {
    country: "United States",
    city: "Los Angeles",
    blurb: "Palm-lined boulevards, taco trucks and sunset beaches.",
    flightHours: 11,
    stayNames: ["Silver Lake room", "Venice apartment", "Santa Monica hotel"],
    stayAreas: ["Silver Lake", "Venice", "Santa Monica"],
    experienceNames: ["Taco truck crawl", "Griffith Observatory sunset", "Malibu coast day trip"],
    experienceDetails: ["2.5h · five trucks", "1.5h · planetarium views", "Half day · coastal drive"],
  },
  {
    country: "United States",
    city: "Miami",
    blurb: "Art Deco pastels, Cuban coffee and warm Atlantic water.",
    flightHours: 9.5,
    stayNames: ["Little Havana room", "Wynwood flat", "South Beach hotel"],
    stayAreas: ["Little Havana", "Wynwood", "South Beach"],
    experienceNames: ["Cuban coffee & sandwich crawl", "Everglades day trip", "South Beach sunset walk"],
    experienceDetails: ["2.5h · five stops", "Half day · airboat tour", "1.5h · boardwalk"],
  },
  {
    country: "United States",
    city: "San Francisco",
    blurb: "Steep hills, sourdough bakeries and foggy bay views.",
    flightHours: 11,
    stayNames: ["Mission room", "Hayes Valley flat", "Nob Hill hotel"],
    stayAreas: ["Mission", "Hayes Valley", "Nob Hill"],
    experienceNames: ["Mission food crawl", "Muir Woods day trip", "Golden Gate sunset bike"],
    experienceDetails: ["2.5h · five stops", "Half day · ferry + redwoods", "2h · bridge ride"],
  },
  {
    country: "Austria",
    city: "Vienna",
    blurb: "Coffee houses, grand palaces and evening concerts.",
    flightHours: 2.2,
    stayNames: ["Neubau room", "Innere Stadt flat", "Ringstrasse hotel"],
    stayAreas: ["Neubau", "Innere Stadt", "Ringstrasse"],
    experienceNames: ["Coffee & cake crawl", "Schönbrunn day trip", "Naschmarkt sunset wine"],
    experienceDetails: ["2h · five cafés", "Half day · palace + gardens", "1.5h · market stroll"],
  },
  {
    country: "Belgium",
    city: "Brussels",
    blurb: "Waffle stands, comic murals and Art Nouveau cafés.",
    flightHours: 1.3,
    stayNames: ["Saint-Gilles room", "Ixelles flat", "Grand Place hotel"],
    stayAreas: ["Saint-Gilles", "Ixelles", "Grand Place"],
    experienceNames: ["Waffle & beer crawl", "Bruges day trip", "Mont des Arts sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · train + canals", "1.5h · city viewpoints"],
  },
  {
    country: "Czechia",
    city: "Prague",
    blurb: "Spires, riverside cafés and cobbled old-town nights.",
    flightHours: 2,
    stayNames: ["Vinohrady room", "Malá Strana studio", "Old Town hotel"],
    stayAreas: ["Vinohrady", "Malá Strana", "Old Town"],
    experienceNames: ["Beer & goulash crawl", "Kutná Hora day trip", "Charles Bridge sunrise"],
    experienceDetails: ["2.5h · five pubs", "Half day · train + bone church", "1.5h · river walk"],
  },
  {
    country: "Denmark",
    city: "Copenhagen",
    blurb: "Harbour swims, hygge cafés and bike lanes.",
    flightHours: 1.9,
    stayNames: ["Nørrebro room", "Vesterbro flat", "Nyhavn hotel"],
    stayAreas: ["Nørrebro", "Vesterbro", "Nyhavn"],
    experienceNames: ["Smørrebrød & coffee crawl", "Louisiana museum day trip", "Harbour sunset kayak"],
    experienceDetails: ["2h · five stops", "Half day · train + art", "1.5h · canal paddle"],
  },
  {
    country: "Finland",
    city: "Helsinki",
    blurb: "Design shops, sauna culture and Baltic ferries.",
    flightHours: 3,
    stayNames: ["Kallio room", "Punavuori flat", "Esplanadi hotel"],
    stayAreas: ["Kallio", "Punavuori", "Esplanadi"],
    experienceNames: ["Cinnamon bun & coffee crawl", "Suomenlinna ferry day", "Public sauna sunset"],
    experienceDetails: ["2h · five stops", "Half day · ferry + fort", "2h · harbour dip"],
  },
  {
    country: "Hungary",
    city: "Budapest",
    blurb: "Thermal baths, ruin bars and Danube bridges.",
    flightHours: 2.5,
    stayNames: ["Erzsébetváros room", "Buda Hills flat", "Danube hotel"],
    stayAreas: ["Erzsébetváros", "Buda Hills", "Danube"],
    experienceNames: ["Ruin bar crawl", "Széchenyi bath afternoon", "Buda Castle sunset"],
    experienceDetails: ["2.5h · five bars", "2.5h · thermal pools", "1.5h · citadel views"],
  },
  {
    country: "Iceland",
    city: "Reykjavik",
    blurb: "Geothermal pools, wool shops and northern lights.",
    flightHours: 3.2,
    stayNames: ["Laugavegur room", "Vesturbær flat", "Harbour hotel"],
    stayAreas: ["Laugavegur", "Vesturbær", "Harbour"],
    experienceNames: ["Icelandic hot dog & lamb crawl", "Golden Circle day trip", "Sky Lagoon sunset"],
    experienceDetails: ["2h · five stops", "Full day · geysers + waterfall", "2h · geothermal soak"],
  },
  {
    country: "Ireland",
    city: "Dublin",
    blurb: "Literary pubs, Georgian squares and coastal cliffs.",
    flightHours: 1.4,
    stayNames: ["Portobello room", "Temple Bar flat", "Docklands hotel"],
    stayAreas: ["Portobello", "Temple Bar", "Docklands"],
    experienceNames: ["Pub & stew crawl", "Howth cliff day trip", "Ha'penny Bridge sunset"],
    experienceDetails: ["2.5h · five pubs", "Half day · DART + hike", "1.5h · river walk"],
  },
  {
    country: "Norway",
    city: "Oslo",
    blurb: "Fjord ferries, sculpture parks and Nordic bakeries.",
    flightHours: 2.1,
    stayNames: ["Grünerløkka room", "Aker Brygge flat", "Sentrum hotel"],
    stayAreas: ["Grünerløkka", "Aker Brygge", "Sentrum"],
    experienceNames: ["Nordic bakery crawl", "Oslofjord island ferry", "Vigeland sunset walk"],
    experienceDetails: ["2h · five stops", "Half day · ferry + swim", "1.5h · sculpture park"],
  },
  {
    country: "Poland",
    city: "Warsaw",
    blurb: "Rebuilt old town, milk bars and Vistula beaches.",
    flightHours: 2.4,
    stayNames: ["Śródmieście room", "Praga studio", "Old Town hotel"],
    stayAreas: ["Śródmieście", "Praga", "Old Town"],
    experienceNames: ["Pierogi & vodka crawl", "Kraków day trip", "Vistula boulevard sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · express train", "1.5h · riverside"],
  },
  {
    country: "Poland",
    city: "Krakow",
    blurb: "Castle hill, cloth hall and Kazimierz cafés.",
    flightHours: 2.6,
    stayNames: ["Kazimierz room", "Stare Miasto flat", "Podgórze hotel"],
    stayAreas: ["Kazimierz", "Stare Miasto", "Podgórze"],
    experienceNames: ["Zapiekanka & vodka crawl", "Wieliczka salt mine trip", "Wawel sunset walk"],
    experienceDetails: ["2.5h · five stops", "Half day · underground chapel", "1.5h · castle hill"],
  },
  {
    country: "Poland",
    city: "Gdansk",
    blurb: "Amber workshops, shipyard cranes and Baltic dunes.",
    flightHours: 2.2,
    stayNames: ["Main Town room", "Oliwa guesthouse", "Wrzeszcz flat"],
    stayAreas: ["Main Town", "Oliwa", "Wrzeszcz"],
    experienceNames: ["Pierogi & fish crawl", "Sopot beach day trip", "Motława sunset walk"],
    experienceDetails: ["2.5h · five stops", "Half day · train + pier", "1.5h · riverside"],
  },
  {
    country: "Sweden",
    city: "Stockholm",
    blurb: "Island-hopping ferries, fika breaks and old-town alleys.",
    flightHours: 2.3,
    stayNames: ["Södermalm room", "Gamla Stan flat", "Östermalm hotel"],
    stayAreas: ["Södermalm", "Gamla Stan", "Östermalm"],
    experienceNames: ["Fika & cardamom bun crawl", "Vaxholm ferry day trip", "Monteliusvägen sunset"],
    experienceDetails: ["2h · five cafés", "Half day · archipelago ferry", "1.5h · cliff path"],
  },
  {
    country: "Switzerland",
    city: "Zurich",
    blurb: "Lakefront promenades, chocolate shops and Alpine trains.",
    flightHours: 1.7,
    stayNames: ["Kreis 4 room", "Niederdorf flat", "Lakefront hotel"],
    stayAreas: ["Kreis 4", "Niederdorf", "Lakefront"],
    experienceNames: ["Chocolate & cheese crawl", "Lucerne day trip", "Lake Zurich sunset swim"],
    experienceDetails: ["2h · five stops", "Half day · train + old town", "1.5h · lakeside"],
  },
  {
    country: "Türkiye",
    city: "Istanbul",
    blurb: "Ferry crossings, bazaar smells and rooftop call to prayer.",
    flightHours: 3.8,
    stayNames: ["Karaköy room", "Sultanahmet flat", "Bosphorus hotel"],
    stayAreas: ["Karaköy", "Sultanahmet", "Bosphorus"],
    experienceNames: ["Meze & baklava crawl", "Bosphorus sunset cruise", "Hagia Sophia morning"],
    experienceDetails: ["2.5h · five stops", "2h · ferry ride", "1.5h · guided visit"],
  },
  {
    country: "Türkiye",
    city: "Antalya",
    blurb: "Turquoise coves, Roman ruins and long summer nights.",
    flightHours: 4.3,
    stayNames: ["Kaleiçi room", "Lara beach flat", "Old Harbour hotel"],
    stayAreas: ["Kaleiçi", "Lara", "Old Harbour"],
    experienceNames: ["Turkish breakfast spread", "Perge & Aspendos day trip", "Konyaaltı sunset walk"],
    experienceDetails: ["2h · village breakfast", "Half day · ruins + theatre", "1.5h · pebble beach"],
  },
  {
    country: "United Arab Emirates",
    city: "Dubai",
    blurb: "Desert dunes, sky-high views and gold-souk haggling.",
    flightHours: 7,
    stayNames: ["Al Quoz room", "Jumeirah flat", "Marina hotel"],
    stayAreas: ["Al Quoz", "Jumeirah", "Marina"],
    experienceNames: ["Old souk & street food crawl", "Desert dune safari", "Burj Khalifa sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · dunes + BBQ", "1.5h · observation deck"],
  },
  {
    country: "South Korea",
    city: "Seoul",
    blurb: "Palace gates, street tents and neon shopping streets.",
    flightHours: 14,
    stayNames: ["Hongdae room", "Bukchon hanok", "Gangnam hotel"],
    stayAreas: ["Hongdae", "Bukchon", "Gangnam"],
    experienceNames: ["Street food & soju crawl", "DMZ day trip", "Namsan sunset walk"],
    experienceDetails: ["2.5h · five stalls", "Half day · guided tour", "1.5h · cable car"],
  },
  {
    country: "Singapore",
    city: "Singapore",
    blurb: "Hawker centres, supertrees and tropical rainstorms.",
    flightHours: 13,
    stayNames: ["Tiong Bahru room", "Little India flat", "Marina hotel"],
    stayAreas: ["Tiong Bahru", "Little India", "Marina"],
    experienceNames: ["Hawker centre crawl", "Sentosa island day trip", "Marina Bay sunset walk"],
    experienceDetails: ["2.5h · five stalls", "Half day · cable car + beach", "1.5h · light show"],
  },
  {
    country: "Vietnam",
    city: "Hanoi",
    blurb: "Old Quarter motorbikes, pho mornings and lake walks.",
    flightHours: 12.5,
    stayNames: ["Old Quarter room", "Ba Dinh flat", "West Lake hotel"],
    stayAreas: ["Old Quarter", "Ba Đình", "West Lake"],
    experienceNames: ["Street food & egg coffee crawl", "Ha Long Bay day trip", "Hoan Kiem sunset walk"],
    experienceDetails: ["2.5h · five stalls", "Full day · boat + caves", "1.5h · lakeside"],
  },
  {
    country: "Vietnam",
    city: "Ho Chi Minh City",
    blurb: "Coffee rooftops, market alleys and motorbike rivers.",
    flightHours: 12.5,
    stayNames: ["District 1 room", "Binh Thanh flat", "Saigon hotel"],
    stayAreas: ["District 1", "Bình Thạnh", "Saigon"],
    experienceNames: ["Banh mi & coffee crawl", "Mekong Delta day trip", "Saigon rooftop sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + orchard", "1.5h · skyline bar"],
  },
  {
    country: "India",
    city: "Mumbai",
    blurb: "Train rushes, seaside promenades and Bollywood dreams.",
    flightHours: 9.5,
    stayNames: ["Bandra room", "Colaba flat", "Marine Drive hotel"],
    stayAreas: ["Bandra", "Colaba", "Marine Drive"],
    experienceNames: ["Street food & chai crawl", "Elephanta caves day trip", "Marine Drive sunset"],
    experienceDetails: ["2.5h · six stalls", "Half day · ferry + caves", "1.5h · seaside promenade"],
  },
  {
    country: "India",
    city: "New Delhi",
    blurb: "Mughal forts, spice lanes and rooftop chai.",
    flightHours: 9,
    stayNames: ["Hauz Khas room", "Paharganj flat", "Connaught hotel"],
    stayAreas: ["Hauz Khas", "Paharganj", "Connaught Place"],
    experienceNames: ["Chandni Chowk food crawl", "Agra Taj Mahal day trip", "Lodhi Garden sunset"],
    experienceDetails: ["2.5h · six stalls", "Full day · express train", "1.5h · garden walk"],
  },
  {
    country: "Australia",
    city: "Sydney",
    blurb: "Harbour ferries, surf beaches and coastal walks.",
    flightHours: 23,
    stayNames: ["Newtown room", "Manly flat", "Circular Quay hotel"],
    stayAreas: ["Newtown", "Manly", "Circular Quay"],
    experienceNames: ["Coffee & brunch crawl", "Blue Mountains day trip", "Bondi to Coogee sunset walk"],
    experienceDetails: ["2h · five cafés", "Full day · train + cliffs", "2h · coastal trail"],
  },
  {
    country: "Australia",
    city: "Melbourne",
    blurb: "Laneway coffee, street art and tram life.",
    flightHours: 23,
    stayNames: ["Fitzroy room", "St Kilda flat", "CBD hotel"],
    stayAreas: ["Fitzroy", "St Kilda", "CBD"],
    experienceNames: ["Laneway coffee crawl", "Great Ocean Road day trip", "Yarra sunset walk"],
    experienceDetails: ["2h · five cafés", "Full day · coast + cliffs", "1.5h · riverside"],
  },
  {
    country: "Brazil",
    city: "Rio de Janeiro",
    blurb: "Beach volleyball, samba nights and granite peaks.",
    flightHours: 12,
    stayNames: ["Santa Teresa room", "Ipanema flat", "Copacabana hotel"],
    stayAreas: ["Santa Teresa", "Ipanema", "Copacabana"],
    experienceNames: ["Feijoada & caipirinha crawl", "Christ the Redeemer trip", "Arpoador sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · train + viewpoint", "1.5h · beach rocks"],
  },
  {
    country: "Canada",
    city: "Toronto",
    blurb: "Neighbourhood markets, lakefront paths and diverse kitchens.",
    flightHours: 7.5,
    stayNames: ["Kensington room", "Queen West flat", "Harbourfront hotel"],
    stayAreas: ["Kensington", "Queen West", "Harbourfront"],
    experienceNames: ["Kensington Market food crawl", "Niagara Falls day trip", "Toronto Islands sunset"],
    experienceDetails: ["2.5h · six stops", "Full day · train + boat", "1.5h · ferry + beach"],
  },
  {
    country: "Canada",
    city: "Vancouver",
    blurb: "Sea-to-sky views, sushi bars and rainforest trails.",
    flightHours: 10,
    stayNames: ["Mount Pleasant room", "Gastown flat", "Coal Harbour hotel"],
    stayAreas: ["Mount Pleasant", "Gastown", "Coal Harbour"],
    experienceNames: ["Granville market tasting", "Sea to Sky day trip", "Stanley Park sunset bike"],
    experienceDetails: ["2h · five stalls", "Half day · gondola + fjord", "2h · seawall cycle"],
  },
  {
    country: "South Africa",
    city: "Cape Town",
    blurb: "Table Mountain views, wine valleys and penguin beaches.",
    flightHours: 11.5,
    stayNames: ["Bo-Kaap room", "Sea Point flat", "Camps Bay hotel"],
    stayAreas: ["Bo-Kaap", "Sea Point", "Camps Bay"],
    experienceNames: ["Braai & wine crawl", "Cape Peninsula day trip", "Lion's Head sunset hike"],
    experienceDetails: ["2.5h · five stops", "Full day · penguins + cape", "2h · summit trail"],
  },
  {
    country: "Egypt",
    city: "Cairo",
    blurb: "Pyramids on the skyline, Nile cruises and bazaar nights.",
    flightHours: 4.8,
    stayNames: ["Zamalek room", "Garden City flat", "Nile view hotel"],
    stayAreas: ["Zamalek", "Garden City", "Nile Corniche"],
    experienceNames: ["Koshari & street food crawl", "Giza pyramids day trip", "Nile sunset felucca"],
    experienceDetails: ["2.5h · five stops", "Half day · guide + Sphinx", "1.5h · river sail"],
  },
];

export function listCountries(): string[] {
  return [...new Set(DESTINATIONS.map((d) => d.country))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function citiesForCountry(country: string): CityInfo[] {
  return DESTINATIONS.filter((d) => d.country === country);
}

export function findCity(country: string, city: string): CityInfo | undefined {
  const c = country.trim().toLowerCase();
  const cityName = city.trim().toLowerCase();
  return DESTINATIONS.find(
    (d) => d.country.toLowerCase() === c && d.city.toLowerCase() === cityName,
  );
}

export function findCityByCountry(country: string): CityInfo | undefined {
  const c = country.trim().toLowerCase();
  return DESTINATIONS.find((d) => d.country.toLowerCase() === c);
}

/** City names that are also everyday words and only count in travel context. */
const AMBIGUOUS_CITY_WORDS = new Set(["split", "nice"]);

/** Finds any catalog city mentioned in free text (used by the offline planner). */
export function findCityMention(text: string): CityInfo | undefined {
  const lower = text.toLowerCase();
  // Longest name first so "Ho Chi Minh City" wins over shorter city substrings.
  const ordered = [...DESTINATIONS].sort((a, b) => b.city.length - a.city.length);
  return ordered.find((d) => {
    const name = d.city.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (AMBIGUOUS_CITY_WORDS.has(d.city.toLowerCase())) {
      return new RegExp(`\\b(?:to|in|visit|from|via|near|at)\\s+${name}\\b`, "i").test(lower);
    }
    return new RegExp(`\\b${name}\\b`, "i").test(lower);
  });
}

export function getCityInfo(country: string, city: string): CityInfo {
  return (
    findCity(country, city) ?? {
      country: country.trim() || "Your trip",
      city: city.trim() || "Destination",
      blurb: "",
      flightHours: 3,
      stayNames: ["Central room", "Old town studio", "Design hotel"],
      stayAreas: ["Central", "Old town", "Uptown"],
      experienceNames: ["Local food crawl", "Day trip", "Sunset walk"],
      experienceDetails: ["2.5h · five stops", "Full day · guided", "2h · golden hour"],
    }
  );
}

export function clampBudget(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BUDGET;
  return Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, Math.round(value)));
}

export function clampNights(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_NIGHTS;
  return Math.min(MAX_NIGHTS, Math.max(MIN_NIGHTS, Math.round(value)));
}

export function defaultSelections(): JourneySelections {
  return {
    flight: "flex",
    transport: "private",
    stay: "mid",
    experience: "food",
    experiences: ["food"],
  };
}

/** Coords for a catalog city (fallback to a neutral centre when unknown). */
function cityCoordsFor(city: string): { lat: number; lng: number } {
  const entry =
    CITY_COORDS[city] ??
    Object.entries(CITY_COORDS).find(([name]) => name.toLowerCase() === city.toLowerCase())?.[1];
  if (entry) return { lat: entry[0], lng: entry[1] };
  return { lat: 0, lng: 0 };
}

/** Normalises the selected experience ids (supports older plans without `experiences`). */
export function experienceIdsOf(
  selections: Partial<JourneySelections>,
): string[] {
  const list = selections.experiences?.length
    ? selections.experiences
    : selections.experience
      ? [selections.experience]
      : [];
  return [...new Set(list.filter(Boolean))];
}

function roundPrice(value: number) {
  return Math.max(10, Math.round(value / 5) * 5);
}

function formatDuration(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h}h`;
  if (m === 60) return `${h + 1}h`;
  return `${h}h ${m}m`;
}

function titleCase(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

type OptionDef = Omit<JourneyOption, "price"> & { share: number };

type BuildOptions = {
  origin?: string;
  preferences?: JourneyPreferences;
  live?: LiveInventory | null;
};

/** Builds the four trip parts for a destination, reflecting the traveller's preferences. */
export function buildParts(
  info: CityInfo,
  nights: number,
  budget: number,
  opts: BuildOptions = {},
): JourneyPart[] {
  const safeBudget = clampBudget(budget);
  const safeNights = clampNights(nights);
  const stayShare = Math.min(0.44, Math.max(0.28, 0.24 + safeNights * 0.028));
  const duration = formatDuration(info.flightHours);
  const origin = opts.origin?.trim() || DEFAULT_ORIGIN;
  const prefs = opts.preferences ?? {};
  const live = opts.live ?? null;

  // Illustrative fallback flights — carry the same leg shape as live fares
  // fares so the itinerary illustration renders identically when offline.
  const checkIn = opts.preferences?.checkIn ?? "";
  const nightsSafe = safeNights;
  const leg = (
    direction: "outbound" | "return",
    date: string,
    fromCode: string,
    toCode: string,
    fromCity: string,
    toCity: string,
    depTime: string,
    minutes: number,
    carrier: string,
    carrierCode: string,
    flightNumber: string,
    via?: { code: string; city: string; layoverMinutes: number },
  ): FlightLeg => {
    const segments: FlightSegment[] = [];
    const iso = (d: Date) => d.toISOString().slice(0, 19);
    if (via) {
      const split = Math.round(minutes * 0.42);
      const dep1 = new Date(`${date}T${depTime}:00Z`);
      const arr1 = new Date(dep1.getTime() + split * 60000);
      const dep2 = new Date(arr1.getTime() + via.layoverMinutes * 60000);
      const arr2 = new Date(dep2.getTime() + (minutes - split) * 60000);
      segments.push(
        { fromCode, fromCity, toCode: via.code, toCity: via.city, departAt: iso(dep1), arriveAt: iso(arr1), durationMinutes: split, carrier, carrierCode, flightNumber: `${flightNumber}A` },
        { fromCode: via.code, fromCity: via.city, toCode, toCity, departAt: iso(dep2), arriveAt: iso(arr2), durationMinutes: minutes - split, carrier, carrierCode, flightNumber: `${flightNumber}B` },
      );
    } else {
      const dep = new Date(`${date}T${depTime}:00Z`);
      const arr = new Date(dep.getTime() + minutes * 60000);
      segments.push({
        fromCode,
        fromCity,
        toCode,
        toCity,
        departAt: iso(dep),
        arriveAt: iso(arr),
        durationMinutes: minutes,
        carrier,
        carrierCode,
        flightNumber,
      });
    }
    return { direction, date, durationMinutes: minutes, segments };
  };

  const addDays = (iso: string, days: number) => {
    if (!iso) return "";
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const checkOutDate = addDays(checkIn, nightsSafe);
  const originCode = originAirportCode(origin);
  const destCode = cityAirportCode(info.city) || info.city.trim().slice(0, 3).toUpperCase() || originCode;
  const minutesOut = Math.round(info.flightHours * 60);
  const minutesBack = Math.round(info.flightHours * 60 * 1.04);
  const canShowLegs = Boolean(checkIn && checkOutDate);

  const flightDefs: OptionDef[] = [
    {
      id: "direct",
      name: "Direct · carry-on",
      detail: `From ${origin} · hand luggage only · ${duration}`,
      tag: "Fastest",
      provider: PART_PROVIDERS.flight[0],
      meta: ["Nonstop", "Hand luggage", "2.1 kg CO₂"],
      share: 0.44,
      flightLegs: canShowLegs
        ? [
            leg("outbound", checkIn, originCode, destCode, origin, info.city, "08:15", minutesOut, "TAP Air Portugal", "TP", "1350"),
            leg("return", checkOutDate, destCode, originCode, info.city, origin, "11:30", minutesBack, "TAP Air Portugal", "TP", "1351"),
          ]
        : undefined,
    },
    {
      id: "flex",
      name: "1 stop · flexible",
      detail: `From ${origin} · free date changes`,
      tag: "Best value",
      provider: PART_PROVIDERS.flight[1],
      meta: ["1 stop", "Free changes", "4.8 ★"],
      share: 0.36,
      flightLegs: canShowLegs
        ? [
            leg("outbound", checkIn, originCode, destCode, origin, info.city, "06:40", minutesOut + 95, "easyJet", "U2", "7512", { code: "MAD", city: "Madrid", layoverMinutes: 70 }),
            leg("return", checkOutDate, destCode, originCode, info.city, origin, "14:05", minutesBack + 100, "easyJet", "U2", "7513", { code: "MAD", city: "Madrid", layoverMinutes: 80 }),
          ]
        : undefined,
    },
    {
      id: "comfort",
      name: "Direct · checked bag",
      detail: `From ${origin} · 23kg bag included · ${duration}`,
      tag: "Comfort",
      provider: PART_PROVIDERS.flight[2],
      meta: ["Nonstop", "23kg bag", "Extra legroom"],
      share: 0.49,
      flightLegs: canShowLegs
        ? [
            leg("outbound", checkIn, originCode, destCode, origin, info.city, "14:05", minutesOut, "British Airways", "BA", "502"),
            leg("return", checkOutDate, destCode, originCode, info.city, origin, "17:20", minutesBack, "British Airways", "BA", "503"),
          ]
        : undefined,
    },
  ];

  // Illustrative transfer packages: home ↔ departure airport + destination
  // airport ↔ hotel, round trip (4 legs). Live transfers replace
  // these with the same leg shape.
  const home = prefs.homeLocation;
  const homeLabel = home?.label?.trim() || prefs.transportPickup?.trim() || origin;
  const homeAddress = home?.address?.trim() || homeLabel;
  const departureAirport = originCode;
  const destinationAirport = destCode;
  const hotelName = info.stayNames[1];
  const hotelArea = info.stayAreas[1];
  const hotelLabel = `${hotelName}, ${hotelArea}`;
  const homeTimeOut = "05:30";
  const homeTimeBack = "15:15";
  const airportArriveOut = "12:30";
  const airportDepartBack = "09:00";

  const illustrativeLegs = (shareFactor: number): TransferLeg[] | undefined => {
    if (!canShowLegs) return undefined;
    const legPrice = (factor: number) => roundPrice(shareFactor * safeBudget * factor);
    return [
      {
        direction: "outbound",
        route: `Home → ${departureAirport}`,
        from: homeAddress,
        to: `${departureAirport} departures`,
        dateTime: `${checkIn}T${homeTimeOut}:00`,
        service: "Home pickup",
        price: legPrice(0.35),
        currency: "USD",
      },
      {
        direction: "outbound",
        route: `${destinationAirport} → Hotel`,
        from: `${destinationAirport} arrivals`,
        to: hotelLabel,
        dateTime: `${checkIn}T${airportArriveOut}:00`,
        service: "Airport pickup",
        price: legPrice(0.35),
        currency: "USD",
      },
      {
        direction: "return",
        route: `Hotel → ${destinationAirport}`,
        from: hotelLabel,
        to: `${destinationAirport} departures`,
        dateTime: `${checkOutDate}T${airportDepartBack}:00`,
        service: "Hotel pickup",
        price: legPrice(0.15),
        currency: "USD",
      },
      {
        direction: "return",
        route: `${departureAirport} → Home`,
        from: `${departureAirport} arrivals`,
        to: homeAddress,
        dateTime: `${checkOutDate}T${homeTimeBack}:00`,
        service: "Airport pickup",
        price: legPrice(0.15),
        currency: "USD",
      },
    ];
  };

  const transportDefs: OptionDef[] = [
    {
      id: "private",
      name: "Private transfers · door to door",
      detail: `Home ↔ ${departureAirport} + ${destinationAirport} ↔ ${hotelName} · round trip`,
      tag: "Recommended",
      location: homeAddress,
      features: ["Meet & greet", "Door to door", "Flight tracked"],
      provider: PART_PROVIDERS.transport[0],
      meta: ["4 legs", "Round trip", "Private car"],
      share: 0.1,
      transferLegs: illustrativeLegs(0.1),
    },
    {
      id: "shared",
      name: "Shared shuttle · airport transfers",
      detail: `Home ↔ ${departureAirport} + ${destinationAirport} ↔ ${hotelName} · shared`,
      tag: "Lowest price",
      provider: PART_PROVIDERS.transport[1],
      features: ["Shared ride", "Fixed price", "Flight tracked"],
      meta: ["4 legs", "Round trip", "Shared shuttle"],
      share: 0.065,
      transferLegs: illustrativeLegs(0.065),
    },
    {
      id: "express",
      name: "Airport express + taxi",
      detail: `Taxi to ${departureAirport}, express train, taxi to ${hotelName}`,
      tag: "Easy",
      provider: PART_PROVIDERS.transport[2],
      features: ["Train + taxi", "Fixed price", "Flexible times"],
      meta: ["4 legs", "Round trip", "Express train"],
      share: 0.05,
      transferLegs: illustrativeLegs(0.05),
    },
  ];

  const stayFeatureSets: [string[], string[], string[]] = [
    ["free Wi-Fi", "self check-in"],
    ["swimming pool", "free Wi-Fi", "breakfast option"],
    ["swimming pool", "spa", "rooftop view", "breakfast included"],
  ];

  const stayImages = [
    "/demo/stay-baixa.jpg",
    "/demo/stay-alfama.jpg",
    "/demo/stay-chiado.jpg",
  ];
  const cityCentre = cityCoordsFor(info.city);
  const stayAddress = (area: string) => `${titleCase(area)} · ${info.city}`;
  const stayCoords = (offset: [number, number]) => ({
    lat: Number((cityCentre.lat + offset[0]).toFixed(5)),
    lng: Number((cityCentre.lng + offset[1]).toFixed(5)),
  });
  const stayDefs: OptionDef[] = [
    {
      id: "value",
      name: info.stayNames[0],
      detail: `${info.stayAreas[0]} · ${safeNights} nights`,
      tag: "Lowest price",
      features: stayFeatureSets[0],
      image: stayImages[0],
      provider: PART_PROVIDERS.stay[0],
      meta: ["4.5 ★", "Superhost"],
      address: stayAddress(info.stayAreas[0]),
      coords: stayCoords([0.004, 0.006]),
      share: stayShare * 0.68,
    },
    {
      id: "mid",
      name: info.stayNames[1],
      detail: `${info.stayAreas[1]} · ${safeNights} nights`,
      tag: "Guest favourite",
      features: stayFeatureSets[1],
      image: stayImages[1],
      provider: PART_PROVIDERS.stay[1],
      meta: ["4.8 ★", "Guest favourite"],
      address: stayAddress(info.stayAreas[1]),
      coords: stayCoords([-0.006, -0.004]),
      share: stayShare,
    },
    {
      id: "premium",
      name: info.stayNames[2],
      detail: `${info.stayAreas[2]} · ${safeNights} nights`,
      features: stayFeatureSets[2],
      image: stayImages[2],
      provider: PART_PROVIDERS.stay[2],
      meta: ["4.9 ★", "Breakfast incl."],
      address: stayAddress(info.stayAreas[2]),
      coords: stayCoords([0.009, -0.008]),
      share: stayShare * 1.32,
    },
  ];

  const expImages = [
    "/demo/exp-food.jpg",
    "/demo/exp-sintra.jpg",
    "/demo/exp-sail.jpg",
  ];
  const experienceDefs: OptionDef[] = [
    {
      id: "food",
      name: info.experienceNames[0],
      detail: info.experienceDetails[0],
      tag: "Popular",
      image: expImages[0],
      provider: PART_PROVIDERS.experience[0],
      meta: ["4.8 ★", "Free cancellation"],
      share: 0.06,
    },
    {
      id: "daytrip",
      name: info.experienceNames[1],
      detail: info.experienceDetails[1],
      image: expImages[1],
      provider: PART_PROVIDERS.experience[1],
      meta: ["4.7 ★", "Small group"],
      share: 0.095,
    },
    {
      id: "sunset",
      name: info.experienceNames[2],
      detail: info.experienceDetails[2],
      image: expImages[2],
      provider: PART_PROVIDERS.experience[2],
      meta: ["4.9 ★", "Likely to sell out"],
      share: 0.08,
    },
  ];

  // Extra stay option matching requested features (e.g. "with a swimming pool").
  const stayFeatures = (prefs.stayFeatures ?? [])
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  if (stayFeatures.length) {
    const already = stayDefs.some((def) =>
      stayFeatures.every((feature) =>
        (def.features ?? []).some((tag) => tag.toLowerCase().includes(feature)),
      ),
    );
    if (!already) {
      stayDefs.push({
        id: `feature-${slugify(stayFeatures.join("-")) || "stay"}`,
        name: `${info.stayNames[1]} · ${titleCase(stayFeatures[0])}`,
        detail: `${info.stayAreas[1]} · ${safeNights} nights`,
        tag: titleCase(stayFeatures[0]),
        features: stayFeatures,
        image: stayImages[2],
        provider: PART_PROVIDERS.stay[3],
        meta: ["4.9 ★", titleCase(stayFeatures[0])],
        address: stayAddress(info.stayAreas[1]),
        coords: stayCoords([0.002, 0.01]),
        share: stayShare * 1.1,
      });
    }
  }

  // Extra experience matching the traveller's interests (e.g. camels, boats).
  const interests = (prefs.experienceInterests ?? [])
    .map((i) => i.trim().toLowerCase())
    .filter(Boolean);
  for (const interest of interests) {
    const id = `interest-${slugify(interest)}`;
    if (!id || experienceDefs.some((def) => def.id === id)) continue;
    const preset = interestPreset(interest);
    experienceDefs.push({
      id,
      name: preset.name,
      detail: preset.detail,
      tag: "For you",
      features: [interest],
      image: expImages[1],
      provider: PART_PROVIDERS.experience[2],
      meta: ["4.8 ★", "Local host"],
      share: preset.share,
    });
  }

  const price = (defs: OptionDef[]): JourneyOption[] =>
    defs.map(({ share, ...option }) => ({
      ...option,
      price: roundPrice(share * safeBudget),
      source: "illustrative" as const,
    }));

  const illustrativeTransport = price(transportDefs);
  const illustrativeStay = price(stayDefs);
  const illustrativeExperience = price(experienceDefs);
  const illustrativeFlight = price(flightDefs);

  // Live options replace the illustrative ones part-by-part:
  //  - Flights, stays and car hire come from live inventory
  //  - Experiences come from live activities
  const liveTransportOptions = [
    ...(live?.transports ?? []),
    ...(live?.carHire ?? []),
  ];
  const flightOptions = live?.flights?.length ? live.flights : illustrativeFlight;
  const transportOptions = liveTransportOptions.length
    ? liveTransportOptions
    : illustrativeTransport;
  const stayOptions = live?.stays?.length ? live.stays : illustrativeStay;
  const experienceOptions = live?.experiences?.length
    ? live.experiences
    : illustrativeExperience;

  // Live options stay complete here; feature/interest preferences pick the best
  // matching option in `pickPreferred` and notes explain when live inventory has
  // no facility-level match in the live catalog.
  return [
    { key: "flight", label: "Flight", options: flightOptions },
    { key: "stay", label: "Stay", options: stayOptions },
    { key: "transport", label: "Transportation", options: transportOptions },
    { key: "experience", label: "Experience", options: experienceOptions },
  ];
}

/** Does an option match a stay feature (checks features, meta, name and detail)? */
function matchesStayFeature(option: JourneyOption, feature: string): boolean {
  const haystack = [
    option.name,
    option.detail,
    ...(option.features ?? []),
    ...(option.meta ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(feature.toLowerCase());
}

function matchesInterest(option: JourneyOption, interest: string): boolean {
  const haystack = [option.name, option.detail, ...(option.features ?? [])]
    .join(" ")
    .toLowerCase();
  return haystack.includes(interest.toLowerCase());
}

function liveStatusFor(
  parts: JourneyPart[],
  prefs: JourneyPreferences,
  baseNotes?: string[] | null,
): JourneyLiveStatus {
  const hasLive = (key: JourneyPartKey) =>
    parts.find((p) => p.key === key)?.options.some((o) => o.source === "live") ?? false;
  const transportOptions = parts.find((p) => p.key === "transport")?.options ?? [];
  const notes = [...(baseNotes ?? [])];

  const stay = parts.find((p) => p.key === "stay");
  const stayFeatures = prefs.stayFeatures ?? [];
  if (
    stay &&
    hasLive("stay") &&
    stayFeatures.length &&
    !stay.options.some((o) => stayFeatures.every((f) => matchesStayFeature(o, f)))
  ) {
    notes.push(
      `Live stays could not be filtered by ${stayFeatures.join(", ")} — showing all live options.`,
    );
  }

  const exp = parts.find((p) => p.key === "experience");
  const interests = prefs.experienceInterests ?? [];
  if (
    exp &&
    hasLive("experience") &&
    interests.length &&
    !exp.options.some((o) => interests.some((i) => matchesInterest(o, i)))
  ) {
    notes.push(
      `No live experience matched ${interests.join(", ")} — showing all live options.`,
    );
  }

  return {
    flights: hasLive("flight"),
    stays: hasLive("stay"),
    experiences: hasLive("experience"),
    transportation: transportOptions.some(
      (o) => o.category === "transfer" || o.category === "car-hire",
    ),
    carHire: transportOptions.some((o) => o.category === "car-hire"),
    notes: notes.length ? notes : undefined,
  };
}

function interestPreset(interest: string): {
  name: string;
  detail: string;
  share: number;
} {
  const lower = interest.toLowerCase();
  if (lower.includes("camel")) {
    return { name: "Camel ride & desert sunset", detail: "2h · guided camel trek", share: 0.085 };
  }
  if (lower.includes("boat") || lower.includes("sail") || lower.includes("cruise")) {
    return { name: "Sunset boat cruise", detail: "2h · on the water", share: 0.08 };
  }
  if (lower.includes("wine")) {
    return { name: "Local wine tasting", detail: "2h · five pours", share: 0.075 };
  }
  if (lower.includes("surf")) {
    return { name: "Beginner surf lesson", detail: "2h · board included", share: 0.07 };
  }
  if (lower.includes("hike") || lower.includes("mountain")) {
    return { name: "Guided hill hike", detail: "3h · local guide", share: 0.065 };
  }
  if (lower.includes("museum") || lower.includes("art")) {
    return { name: "Museum & art walk", detail: "2.5h · skip-the-line", share: 0.06 };
  }
  if (lower.includes("food") || lower.includes("eat")) {
    return { name: "Local food crawl", detail: "2.5h · five stops", share: 0.06 };
  }
  if (lower.includes("night") || lower.includes("bar")) {
    return { name: "Rooftop bar crawl", detail: "3h · three bars", share: 0.07 };
  }
  return {
    name: `${titleCase(interest)} experience`,
    detail: "2h · local host",
    share: 0.075,
  };
}

/** Returns the currently applied room-rate for a live stay option (if any). */
export function roomOf(option: JourneyOption, roomId?: string): RoomOffer | undefined {
  if (!option.rooms?.length) return undefined;
  return option.rooms.find((r) => r.id === (roomId ?? option.selectedRoomId)) ?? option.rooms[0];
}

/** Returns a copy of a stay option with the given room-rate applied (price, board, rateKey). */
export function optionWithRoom(option: JourneyOption, roomId: string): JourneyOption {
  const room = option.rooms?.find((r) => r.id === roomId);
  if (!room) return option;
  const features = [room.board, room.cancellation].filter(Boolean);
  return {
    ...option,
    price: room.price,
    originalPrice: room.originalPrice,
    currency: room.currency,
    rateKey: room.rateKey,
    rateType: room.rateType,
    selectedRoomId: room.id,
    features,
    cancellation: room.cancellation,
  };
}

export function priceOf(
  parts: JourneyPart[],
  selections: Partial<JourneySelections>,
  key: JourneyPartKey,
) {
  const part = parts.find((p) => p.key === key);
  if (!part) return 0;
  if (key === "experience") {
    return experienceIdsOf(selections).reduce(
      (sum, id) =>
        sum + (part.options.find((o) => o.id === id)?.price ?? 0),
      0,
    );
  }
  const id = selections[key];
  const option = part.options.find((o) => o.id === id);
  if (!option) return 0;
  if (key === "stay" && option.rooms?.length) {
    return roomOf(option, selections.stayRoom)?.price ?? option.price;
  }
  return option.price;
}

/** Applies the chosen room-rate (if any) to the stay option so prices/features stay in sync. */
export function applyRoomSelection(parts: JourneyPart[], selections: JourneySelections): JourneyPart[] {
  if (!selections.stayRoom) return parts;
  return parts.map((part) => {
    if (part.key !== "stay") return part;
    return {
      ...part,
      options: part.options.map((o) => {
        if (o.id !== selections.stay) return o;
        if (!o.rooms?.some((r) => r.id === selections.stayRoom)) return o;
        return optionWithRoom(o, selections.stayRoom!);
      }),
    };
  });
}

export function computeTotal(
  parts: JourneyPart[],
  selections: Partial<JourneySelections>,
) {
  return parts.reduce((sum, part) => sum + priceOf(parts, selections, part.key), 0);
}

/** Keeps a selection valid and fits the total within budget. */
export function fitSelections(
  parts: JourneyPart[],
  budget: number,
  requested: Partial<JourneySelections>,
): JourneySelections {
  const defaults = defaultSelections();
  const cheapestId = (key: JourneyPartKey) => {
    const part = parts.find((p) => p.key === key);
    if (!part?.options.length) return undefined;
    return [...part.options].sort((a, b) => a.price - b.price)[0]?.id;
  };
  const selections: JourneySelections = {
    flight: cheapestId("flight") ?? defaults.flight,
    transport: cheapestId("transport") ?? defaults.transport,
    stay: cheapestId("stay") ?? defaults.stay,
    experience: cheapestId("experience") ?? defaults.experience,
    experiences: [cheapestId("experience") ?? defaults.experience],
  };
  for (const part of parts) {
    if (part.key === "experience") continue;
    const id = requested[part.key];
    if (id && part.options.some((o) => o.id === id)) {
      selections[part.key] = id;
    }
  }
  // Stay room-rate: keep a valid requested room for the selected hotel, otherwise
  // default to that hotel's cheapest room.
  const stayPartInit = parts.find((p) => p.key === "stay");
  const selectedStayInit = stayPartInit?.options.find((o) => o.id === selections.stay);
  if (selectedStayInit?.rooms?.length) {
    const requestedRoom = requested.stayRoom;
    const room = selectedStayInit.rooms.find((r) => r.id === requestedRoom);
    const cheapestRoom = [...selectedStayInit.rooms].sort((a, b) => a.price - b.price)[0];
    selections.stayRoom = (room ?? cheapestRoom)?.id;
  } else {
    delete selections.stayRoom;
  }

  // Experiences: keep every valid requested id (at least one).
  const expPart = parts.find((p) => p.key === "experience");
  if (expPart) {
    const valid = experienceIdsOf(requested).filter((id) =>
      expPart.options.some((o) => o.id === id),
    );
    const fallback = cheapestId("experience") ?? expPart.options[0]?.id;
    const list = valid.length ? valid : fallback ? [fallback] : [];
    selections.experiences = list;
    selections.experience = list[0] ?? fallback ?? defaults.experience;
  }

  let guard = 0;
  while (computeTotal(parts, selections) > budget && guard++ < 24) {
    // 0. First try downgrading the selected stay to a cheaper room-rate in the
    // same hotel (keeps the traveller's preferred property).
    const stayPart = parts.find((p) => p.key === "stay");
    if (stayPart) {
      const stayOption = stayPart.options.find((o) => o.id === selections.stay);
      if (stayOption?.rooms?.length) {
        const currentRoom = roomOf(stayOption, selections.stayRoom);
        const cheapestRoom = [...stayOption.rooms].sort((a, b) => a.price - b.price)[0];
        if (cheapestRoom && currentRoom && cheapestRoom.price < currentRoom.price) {
          selections.stayRoom = cheapestRoom.id;
          continue;
        }
      }
    }

    // 1. Drop extra experiences (most expensive first) before touching other parts.
    const expIds = selections.experiences ?? [];
    if (expPart && expIds.length > 1) {
      const extras = expIds.slice(1).map((id) => ({
        id,
        price: expPart.options.find((o) => o.id === id)?.price ?? 0,
      }));
      extras.sort((a, b) => b.price - a.price);
      const drop = extras[0];
      if (drop && drop.price > 0) {
        const remaining = expIds.filter((id) => id !== drop.id);
        selections.experiences = remaining;
        selections.experience = remaining[0];
        continue;
      }
    }

    // 2. Otherwise downgrade the priciest pick to its cheapest option.
    let bestKey: JourneyPartKey | null = null;
    let bestId: string | null = null;
    let bestSaving = 0;
    for (const part of parts) {
      if (part.key === "experience") continue;
      const current = priceOf(parts, selections, part.key);
      const cheapest = [...part.options].sort((a, b) => a.price - b.price)[0];
      const saving = current - cheapest.price;
      if (saving > bestSaving) {
        bestSaving = saving;
        bestKey = part.key;
        bestId = cheapest.id;
      }
    }
    if (!bestKey || !bestId) {
      // Last resort: swap the single experience to the cheapest one.
      if (expPart) {
        const currentExp = priceOf(parts, selections, "experience");
        const cheapest = [...expPart.options].sort((a, b) => a.price - b.price)[0];
        if (cheapest && cheapest.price < currentExp) {
          selections.experiences = [cheapest.id];
          selections.experience = cheapest.id;
          continue;
        }
      }
      break;
    }
    selections[bestKey] = bestId;
  }
  return selections;
}

export function defaultSummary(info: CityInfo, nights: number, budget: number) {
  return `A ${nights}-night trip to ${info.city} with flights, transportation, stay and experiences all within your $${budget.toLocaleString("en-US")} budget.`;
}

/** Selects the best default options for live parts. */
function defaultLiveSelections(parts: JourneyPart[]): Partial<JourneySelections> {
  const picks: Partial<JourneySelections> = {};
  const byPrice = (options: JourneyOption[]) =>
    [...options].sort((a, b) => a.price - b.price);

  const flight = parts.find((p) => p.key === "flight");
  if (flight?.options.some((o) => o.source === "live")) {
    // Cheapest live fare by default; upgrades can be picked on the cards.
    const sorted = byPrice(flight.options);
    picks.flight = sorted[0]?.id;
  }

  const stay = parts.find((p) => p.key === "stay");
  if (stay?.options.some((o) => o.source === "live")) {
    // Mid-priced live stay (or cheapest when there are fewer than 3).
    const sorted = byPrice(stay.options);
    picks.stay = sorted[Math.min(1, sorted.length - 1)]?.id;
  }

  const transport = parts.find((p) => p.key === "transport");
  if (transport?.options.some((o) => o.source === "live")) {
    const liveTransfers = transport.options.filter((o) => o.category === "transfer");
    const liveCars = transport.options.filter((o) => o.category === "car-hire");
    const pool = liveTransfers.length ? liveTransfers : liveCars;
    const sorted = byPrice(pool);
    picks.transport = sorted[0]?.id;
  }

  const experience = parts.find((p) => p.key === "experience");
  if (experience?.options.some((o) => o.source === "live")) {
    const sorted = byPrice(experience.options);
    const first = sorted[0]?.id ?? experience.options[0]?.id;
    if (first) {
      picks.experience = first;
      picks.experiences = [first];
    }
  }
  return picks;
}

export function createPlan(
  info: CityInfo,
  nights: number,
  budget: number,
  requested?: Partial<JourneySelections>,
  summary?: string,
  opts: BuildOptions = {},
): JourneyPlan {
  const safeNights = clampNights(nights);
  const safeBudget = clampBudget(budget);
  const origin = opts.origin?.trim() || DEFAULT_ORIGIN;
  const preferences: JourneyPreferences = {
    adults: 2,
    children: 0,
    ...(opts.preferences ?? {}),
    origin,
  };
  preferences.adults = Math.max(1, Math.round(preferences.adults ?? 2));
  preferences.children = Math.max(0, Math.round(preferences.children ?? 0));
  const checkIn = normalizeCheckIn(preferences.checkIn ?? defaultCheckIn());
  const checkOut = checkOutFor(checkIn, safeNights);
  preferences.checkIn = checkIn;
  const live = opts.live ?? null;
  const parts = buildParts(info, safeNights, safeBudget, { origin, preferences, live });
  const liveDefaults = defaultLiveSelections(parts);
  // Requested ids that do not exist in the current parts (e.g. illustrative
  // ids like "mid" when live inventory replaced them) must not override the
  // live defaults — only valid requested picks win over them.
  const validRequested: Partial<JourneySelections> = {};
  if (requested) {
    for (const [key, value] of Object.entries(requested) as Array<
      [keyof JourneySelections, string | string[] | undefined]
    >) {
      if (value === undefined) continue;
      if (key === "experiences" || key === "experience" || key === "stayRoom") {
        (validRequested as Record<string, unknown>)[key] = value;
        continue;
      }
      const part = parts.find((p) => p.key === key);
      if (part && typeof value === "string" && part.options.some((o) => o.id === value)) {
        (validRequested as Record<string, unknown>)[key] = value;
      }
    }
  }
  const baseSelections = { ...defaultSelections(), ...liveDefaults, ...validRequested };
  const selections = fitSelections(parts, safeBudget, baseSelections);
  const syncedParts = applyRoomSelection(parts, selections);
  return {
    origin,
    country: info.country,
    city: info.city,
    nights: safeNights,
    checkIn,
    checkOut,
    budget: safeBudget,
    summary: summary?.trim() || defaultSummary(info, safeNights, safeBudget),
    parts: syncedParts,
    selections,
    preferences,
    total: computeTotal(syncedParts, selections),
    live: liveStatusFor(syncedParts, preferences, live?.failures),
    updatedAt: new Date().toISOString(),
  };
}

/** Best option for a part that matches the preferences (e.g. pool, pickup). */
function pickPreferred(
  parts: JourneyPart[],
  prefs: JourneyPreferences,
  current: JourneySelections,
  explicit?: Partial<JourneySelections>,
): Partial<JourneySelections> {
  const next: Partial<JourneySelections> = { ...current };
  const stay = parts.find((p) => p.key === "stay");
  const stayFeatures = prefs.stayFeatures ?? [];
  if (stay && stayFeatures.length && !explicit?.stay) {
    const matches = stay.options.filter((option) =>
      stayFeatures.every((feature) => matchesStayFeature(option, feature)),
    );
    if (matches.length) {
      // Prefer the cheapest matching option that is different from the current one if possible.
      const others = matches.filter((m) => m.id !== current.stay);
      const pool = others.length ? others : matches;
      pool.sort((a, b) => a.price - b.price);
      next.stay = pool[0].id;
    }
  }

  const exp = parts.find((p) => p.key === "experience");
  const interests = prefs.experienceInterests ?? [];
  if (exp && interests.length && !explicit?.experience && !explicit?.experiences) {
    const matches = exp.options.filter((option) =>
      interests.some((interest) => matchesInterest(option, interest)),
    );
    if (matches.length) {
      const pick = matches.find((m) => m.id !== current.experience) ?? matches[0];
      next.experience = pick.id;
      next.experiences = [pick.id];
    }
  }

  if (!explicit?.transport) {
    const transportPart = parts.find((p) => p.key === "transport");
    const has = (id: string) => transportPart?.options.some((o) => o.id === id) ?? false;
    const pickCheapestTransfer = () => {
      const transfers = transportPart?.options.filter((o) => o.category === "transfer") ?? [];
      const pool = transfers.length ? transfers : (transportPart?.options ?? []);
      const sorted = [...pool].sort((a, b) => a.price - b.price);
      if (sorted[0]) next.transport = sorted[0].id;
    };
    if (prefs.transportPickup || prefs.transportMode === "taxi" || prefs.transportMode === "transfer") {
      if (has("private")) next.transport = "private";
      else pickCheapestTransfer();
    }
  }

  if (!explicit?.flight) {
    if (prefs.flightPreference === "cheapest") next.flight = "flex";
    if (prefs.flightPreference === "direct") next.flight = "direct";
    if (prefs.flightPreference === "checked-bag") next.flight = "comfort";
    if (prefs.flightPreference === "flexible") next.flight = "flex";
  }

  return next;
}

export type PlanChanges = {
  country?: string;
  city?: string;
  nights?: number;
  checkIn?: string;
  budget?: number;
  origin?: string;
  selections?: Partial<JourneySelections>;
  preferences?: Partial<JourneyPreferences>;
  /** Fresh live inventory. Stays and cars on a budget change; every suite on a date change. */
  live?: LiveInventory | null;
  /** Drop previous live catalogs even when a suite in `live` came back empty. */
  replaceLive?: boolean;
  /** Refreshed transport options (e.g. after changing stay or flight). */
  transports?: JourneyOption[] | null;
  /** Reset preferences that were explicitly cleared */
  summary?: string;
  note?: string;
};

/** Applies any chat/tool request to a plan while keeping every price within budget. */
export function applyChanges(
  plan: JourneyPlan,
  changes: PlanChanges,
): JourneyPlan {
  const currentInfo = getCityInfo(plan.country, plan.city);
  const nextInfo =
    changes.city || changes.country
      ? findCity(changes.country ?? plan.country, changes.city ?? plan.city) ??
        (changes.country && !changes.city
          ? findCityByCountry(changes.country) ?? currentInfo
          : getCityInfo(changes.country ?? plan.country, changes.city ?? plan.city))
      : currentInfo;

  const destinationChanged =
    nextInfo.city.toLowerCase() !== plan.city.toLowerCase() ||
    nextInfo.country.toLowerCase() !== plan.country.toLowerCase();

  const nights = clampNights(changes.nights ?? plan.nights);
  const budget = clampBudget(changes.budget ?? plan.budget);
  const origin = (changes.origin ?? plan.origin ?? plan.preferences.origin ?? DEFAULT_ORIGIN).trim();
  const previousCheckIn = normalizeCheckIn(plan.checkIn ?? plan.preferences.checkIn ?? defaultCheckIn());
  const checkIn = normalizeCheckIn(changes.checkIn ?? previousCheckIn);
  const datesChanged = checkIn !== previousCheckIn;
  const nightsChanged = nights !== plan.nights;
  const inventoryChanged = destinationChanged || datesChanged || nightsChanged;

  const mergedPreferences: JourneyPreferences = {
    ...plan.preferences,
    ...(changes.preferences ?? {}),
    origin,
    checkIn,
  };
  // Destination change resets destination-specific preferences that weren't re-requested.
  if (destinationChanged) {
    mergedPreferences.stayFeatures = changes.preferences?.stayFeatures;
    mergedPreferences.experienceInterests = changes.preferences?.experienceInterests;
    mergedPreferences.transportPickup = changes.preferences?.transportPickup;
    mergedPreferences.transportDropoff = changes.preferences?.transportDropoff;
    mergedPreferences.transportMode = changes.preferences?.transportMode;
    mergedPreferences.flightPreference = changes.preferences?.flightPreference;
  }

  // Fresh live inventory always rebuilds parts. Otherwise preserve existing live
  // options across budget/origin/selection amendments (zero new API calls).
  const nextLive = changes.live ?? (inventoryChanged ? null : undefined);
  const hasLiveParts = plan.parts.some((part) => part.options.some((o) => o.source === "live"));
  const forceLiveRebuild = changes.live != null;
  let parts: JourneyPart[];
  if (!forceLiveRebuild && !inventoryChanged && hasLiveParts) {
    parts = plan.parts;
  } else {
    parts = buildParts(nextInfo, nights, budget, {
      origin,
      preferences: mergedPreferences,
      live: nextLive ?? null,
    });
    // A failed suite keeps its previous live catalog only when the dates did not
    // change. A new budget reloads stays and cars; a new date replaces every suite.
    const scheduleChanged = datesChanged || nightsChanged;
    if (changes.live && !destinationChanged && !scheduleChanged && !changes.replaceLive) {
      parts = parts.map((part) => {
        if (part.options.some((option) => option.source === "live")) return part;
        const previous = plan.parts.find((candidate) => candidate.key === part.key);
        const previousLive = previous?.options.filter((option) => option.source === "live") ?? [];
        return previousLive.length ? { ...part, options: previousLive } : part;
      });
    }
  }
  // A stay/flight change refreshes only the transport part, keeping every
  // other live option and price intact.
  const refreshedTransports = changes.transports ?? null;
  if (refreshedTransports?.length && !inventoryChanged && hasLiveParts) {
    parts = parts.map((part) =>
      part.key === "transport" ? { ...part, options: refreshedTransports } : part,
    );
  }
  const checkOut = checkOutFor(checkIn, nights);
  const live = liveStatusFor(
    parts,
    mergedPreferences,
    nextLive ? nextLive.failures : (changes.live === null ? [] : plan.live?.notes),
  );

  const baseExperiences = destinationChanged
    ? [...(defaultSelections().experiences ?? ["food"])]
    : experienceIdsOf(plan.selections);
  const incomingSelections = changes.selections ?? {};
  const mergedExperiences = incomingSelections.experiences
    ? [...incomingSelections.experiences]
    : incomingSelections.experience
      ? [incomingSelections.experience]
      : baseExperiences;

  let requested: Partial<JourneySelections> =
    destinationChanged || (inventoryChanged && Boolean(changes.live))
      ? { ...defaultSelections(), ...defaultLiveSelections(parts), ...incomingSelections }
      : {
          ...plan.selections,
          ...incomingSelections,
          experiences: mergedExperiences,
          experience: mergedExperiences[0] ?? plan.selections.experience,
        };
  // When transports were refreshed (stay/flight changed), the old transport id
  // may no longer exist — let pickPreferred/defaultLiveSelections choose again.
  if (refreshedTransports?.length && !incomingSelections.transport) {
    const transportPart = parts.find((p) => p.key === "transport");
    if (!transportPart?.options.some((o) => o.id === requested.transport)) {
      const liveTransfers = transportPart?.options.filter((o) => o.category === "transfer") ?? [];
      const pool = liveTransfers.length ? liveTransfers : (transportPart?.options ?? []);
      const cheapest = [...pool].sort((a, b) => a.price - b.price)[0];
      if (cheapest) requested.transport = cheapest.id;
    }
  }

  requested = pickPreferred(
    parts,
    mergedPreferences,
    requested as JourneySelections,
    changes.selections,
  );
  // Keep the primary experience and the multi-select list in sync after prefs.
  if (requested.experiences?.length) {
    requested.experience = requested.experiences[0];
  } else if (requested.experience) {
    requested.experiences = [requested.experience];
  }

  // "other stays" / feature requests: if the currently selected option already matches
  // and another matching option exists, prefer switching when explicitly asked.
  const stayFeatures = (mergedPreferences.stayFeatures ?? []).map((f) =>
    f.toLowerCase(),
  );
  if (stayFeatures.length && !changes.selections?.stay) {
    const stayPart = parts.find((p) => p.key === "stay");
    if (stayPart) {
      const matching = stayPart.options
        .filter((option) => stayFeatures.every((feature) => matchesStayFeature(option, feature)))
        .sort((a, b) => a.price - b.price);
      const currentHasAll = matching.some((m) => m.id === requested.stay);
      if (matching.length && !currentHasAll) requested.stay = matching[0].id;
    }
  }

  const selections = fitSelections(parts, budget, requested);
  const syncedParts = applyRoomSelection(parts, selections);
  const summary =
    changes.summary?.trim() ||
    changes.note?.trim() ||
    (destinationChanged || nights !== plan.nights || budget !== plan.budget
      ? defaultSummary(nextInfo, nights, budget)
      : plan.summary);

  return {
    origin,
    country: nextInfo.country,
    city: nextInfo.city,
    nights,
    checkIn,
    checkOut,
    budget,
    summary,
    parts: syncedParts,
    selections,
    preferences: mergedPreferences,
    total: computeTotal(syncedParts, selections),
    live,
    updatedAt: new Date().toISOString(),
  };
}

export function selectedOptions(plan: JourneyPlan): Array<{
  category: string;
  name: string;
  price: number;
  detail: string;
}> {
  return plan.parts.map((part) => {
    if (part.key === "experience") {
      const chosen = experienceIdsOf(plan.selections)
        .map((id) => part.options.find((o) => o.id === id))
        .filter((o): o is JourneyOption => Boolean(o));
      return {
        category: part.label,
        name: chosen.map((o) => o.name).join(" + ") || part.options[0]?.name || "",
        price: chosen.reduce((sum, o) => sum + o.price, 0),
        detail: chosen.map((o) => o.detail).join(" · "),
      };
    }
    const option =
      part.options.find((o) => o.id === plan.selections[part.key]) ??
      part.options[0];
    return {
      category: part.label,
      name: option?.name ?? "",
      price: option?.price ?? 0,
      detail: option?.detail ?? "",
    };
  });
}
