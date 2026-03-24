import { db } from "@workspace/db";
import { cardsTable, priceHistoryTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const TARGET_SETS = [
  { id: "base1",     name: "Base Set",        releaseDate: "1999-01-09", vintage: true  },
  { id: "base2",     name: "Jungle",           releaseDate: "1999-06-16", vintage: true  },
  { id: "base3",     name: "Fossil",           releaseDate: "1999-10-10", vintage: true  },
  { id: "base4",     name: "Base Set 2",       releaseDate: "2000-02-24", vintage: true  },
  { id: "base5",     name: "Team Rocket",      releaseDate: "2000-04-24", vintage: true  },
  { id: "gym1",      name: "Gym Heroes",       releaseDate: "2000-08-14", vintage: true  },
  { id: "gym2",      name: "Gym Challenge",    releaseDate: "2000-10-16", vintage: true  },
  { id: "neo1",      name: "Neo Genesis",      releaseDate: "2000-12-16", vintage: true  },
  { id: "neo2",      name: "Neo Discovery",    releaseDate: "2001-06-01", vintage: true  },
  { id: "neo3",      name: "Neo Revelation",   releaseDate: "2001-09-21", vintage: true  },
  { id: "neo4",      name: "Neo Destiny",      releaseDate: "2002-02-28", vintage: true  },
  { id: "sm35",      name: "Shining Legends",  releaseDate: "2017-10-06", vintage: false },
  { id: "sm115",     name: "Hidden Fates",     releaseDate: "2019-08-23", vintage: false },
  { id: "swsh45",    name: "Shining Fates",    releaseDate: "2021-02-19", vintage: false },
  { id: "swsh12pt5", name: "Crown Zenith",     releaseDate: "2023-01-20", vintage: false },
  { id: "sv3pt5",    name: "151",              releaseDate: "2023-09-22", vintage: false },
];

function mapRarity(apiRarity: string): string {
  const r = (apiRarity || "").toLowerCase();
  if (r.includes("secret") || r.includes("rainbow") || r.includes("gold") || r.includes("hyper")) return "secret_rare";
  if (r.includes("vmax") || r.includes("vstar") || r.includes("ultra") || r.includes("full art") || r.includes("alt art")) return "ultra_rare";
  if (r.includes("ex") && r.includes("rare")) return "ultra_rare";
  if (r.includes("gx") || r.includes("v ") || r.includes("tag team")) return "ultra_rare";
  if (r.includes("shiny") || r.includes("radiant")) return "ultra_rare";
  if (r.includes("holo") || r.includes("rare holo")) return "holo_rare";
  if (r.includes("promo") || r.includes("classic collection")) return "promo";
  if (r.includes("rare")) return "rare";
  if (r.includes("uncommon")) return "uncommon";
  if (r.includes("common")) return "common";
  return "rare";
}

function generatePrice(rarity: string, vintage: boolean, cardName: string): number {
  const famous = ["charizard", "lugia", "pikachu", "mewtwo", "mew", "umbreon", "espeon", "blastoise", "venusaur", "rayquaza", "gengar", "dragonite"];
  const isFamous = famous.some(n => cardName.toLowerCase().includes(n));
  const multiplier = isFamous ? (vintage ? 8 : 4) : 1;

  const baseRanges: Record<string, [number, number]> = {
    secret_rare: [80, 600],
    ultra_rare:  [25, 300],
    holo_rare:   vintage ? [20, 180] : [8, 80],
    promo:       [5, 120],
    rare:        [3, 30],
    uncommon:    [0.5, 6],
    common:      [0.1, 2.5],
    special:     [5, 50],
  };
  const [min, max] = baseRanges[rarity] ?? [1, 20];
  const base = min + Math.random() * (max - min);
  const price = base * multiplier;
  return Math.round(Math.max(price, 0.1) * 100) / 100;
}

function generateMomentum(rarity: string, price: number): { momentum: number; volatility: number; change7d: number; change30d: number; recommendation: string } {
  const m = (Math.random() - 0.45) * 30;
  const v = 0.05 + Math.random() * 0.2;
  const c7 = m * 0.3 + (Math.random() - 0.5) * 5;
  const c30 = m * 0.7 + (Math.random() - 0.5) * 8;
  let rec = "hold";
  if (m > 10) rec = "buy";
  else if (m < -8) rec = "sell";
  else if (price > 100 && Math.random() > 0.6) rec = "grade";
  return {
    momentum: Math.round(m * 100) / 100,
    volatility: Math.round(v * 10000) / 10000,
    change7d: Math.round(c7 * 100) / 100,
    change30d: Math.round(c30 * 100) / 100,
    recommendation: rec,
  };
}

function generateHistoryFrom(releaseDate: string, currentPrice: number, volatility: number): Array<Record<string, any>> {
  const start = new Date(releaseDate);
  const today = new Date();
  const totalDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const growthRate = 0.07 + (Math.random() - 0.3) * 0.06;
  const startPrice = currentPrice / Math.pow(1 + growthRate, totalDays / 365);
  const history: Array<Record<string, any>> = [];

  let price = startPrice;
  for (let i = 0; i <= totalDays; i++) {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    const seed = i * 9301 + 49297;
    const pseudo = (seed % 233280) / 233280;
    const noise = (pseudo - 0.5) * volatility * price * 0.25;
    const dailyGrowth = growthRate / 365;
    price = Math.max(price * (1 + dailyGrowth) + noise, 0.1);
    const listed = price * (1.04 + (pseudo * 0.1));
    const ma = price * (1 + (pseudo - 0.5) * 0.02);
    history.push({
      date: date.toISOString().split("T")[0],
      soldPrice: (Math.round(price * 100) / 100).toString(),
      listedPrice: (Math.round(listed * 100) / 100).toString(),
      movingAverage: (Math.round(ma * 100) / 100).toString(),
      volume: Math.floor(Math.random() * 40) + 2,
      granularity: "daily",
    });
  }

  const now = new Date();
  let hPrice = currentPrice * (1 - volatility * 0.5);
  for (let h = 168; h >= 0; h--) {
    const dt = new Date(now.getTime() - h * 60 * 60 * 1000);
    const pseudoH = ((h * 7919 + 29) % 10007) / 10007;
    const change = (pseudoH - 0.5) * volatility * hPrice * 0.015;
    hPrice = Math.max(hPrice + change, 0.01);
    const listed = hPrice * (1.04 + pseudoH * 0.06);
    history.push({
      date: dt.toISOString().slice(0, 16),
      soldPrice: (Math.round(hPrice * 100) / 100).toString(),
      listedPrice: (Math.round(listed * 100) / 100).toString(),
      movingAverage: (Math.round(hPrice * 100) / 100).toString(),
      volume: Math.floor(pseudoH * 8) + 1,
      granularity: "hourly",
    });
  }

  return history;
}

function generateEbayListings(name: string, setName: string, price: number) {
  const conditions = [
    { label: "Near Mint", mult: 1.0, filter: "3000" },
    { label: "Excellent",  mult: 0.82, filter: "2750" },
    { label: "Good",       mult: 0.65, filter: "2500" },
    { label: "Auction",    mult: 0.75, filter: "0&LH_Auction=1" },
    { label: "PSA 10",     mult: 3.5,  filter: "3000&LH_ItemCondition=2750" },
    { label: "BGS 9.5",    mult: 2.8,  filter: "3000" },
  ];
  const base = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " " + setName + " Pokemon")}&LH_Sold=1&LH_Complete=1&LH_ItemCondition=`;
  return conditions.map(c => ({
    title: `${name} ${setName} - ${c.label}`,
    price: Math.round(price * c.mult * 100) / 100,
    condition: c.label,
    url: base + c.filter,
    seller: "ebay_search",
    type: c.label.includes("Auction") ? "auction" : c.label.includes("PSA") || c.label.includes("BGS") ? "graded" : "buy_it_now",
  }));
}

async function fetchSetCards(setId: string): Promise<any[]> {
  const url = `https://api.pokemontcg.io/v2/cards?q=set.id:${setId}&pageSize=250&select=id,name,rarity,types,number,images,set`;
  const res = await fetch(url, { headers: { "User-Agent": "EXPShare/1.0" } });
  if (!res.ok) throw new Error(`Failed to fetch set ${setId}: ${res.status}`);
  const json = await res.json() as any;
  return json.data ?? [];
}

async function bulkImport() {
  console.log("Starting bulk import from Pokemon TCG API...");

  const existing = await db.select({ name: cardsTable.name, set: cardsTable.set }).from(cardsTable);
  const existingKeys = new Set(existing.map(c => `${c.name.toLowerCase()}|${c.set.toLowerCase()}`));
  console.log(`Existing cards: ${existingKeys.size}`);

  let totalImported = 0;

  for (const setInfo of TARGET_SETS) {
    console.log(`\n[SET] Fetching ${setInfo.name} (${setInfo.id})...`);
    let cards: any[];
    try {
      cards = await fetchSetCards(setInfo.id);
    } catch (e) {
      console.error(`  Error fetching ${setInfo.id}:`, e);
      continue;
    }
    console.log(`  Found ${cards.length} cards in API`);

    let imported = 0;
    let skipped = 0;

    for (const apiCard of cards) {
      const cardName: string = apiCard.name;
      const setName: string = apiCard.set?.name ?? setInfo.name;
      const key = `${cardName.toLowerCase()}|${setName.toLowerCase()}`;

      if (existingKeys.has(key)) {
        skipped++;
        continue;
      }

      const rarity = mapRarity(apiCard.rarity ?? "");
      const price = generatePrice(rarity, setInfo.vintage, cardName);
      const { momentum, volatility, change7d, change30d, recommendation } = generateMomentum(rarity, price);
      const typeStr = Array.isArray(apiCard.types) ? apiCard.types.join("/") : (apiCard.types ?? "Colorless");
      const imageUrl = apiCard.images?.small ?? null;
      const ebayUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(cardName + " " + setName + " Pokemon card")}&_sop=12`;
      const ebayListings = generateEbayListings(cardName, setName, price);

      try {
        const [card] = await db.insert(cardsTable).values({
          name: cardName,
          set: setName,
          setCode: apiCard.set?.id?.toUpperCase().slice(0, 6) ?? setInfo.id.toUpperCase().slice(0, 6),
          number: apiCard.number ?? "0",
          rarity,
          type: typeStr,
          imageUrl,
          releaseDate: setInfo.releaseDate,
          currentPrice: price.toString(),
          priceChange7d: change7d.toString(),
          priceChange30d: change30d.toString(),
          momentum: momentum.toString(),
          volatility: volatility.toString(),
          recommendation,
          ebayListingUrl: ebayUrl,
          ebayListingsJson: JSON.stringify(ebayListings),
          ebayListingsUpdatedAt: new Date(),
        }).returning();

        const history = generateHistoryFrom(setInfo.releaseDate, price, volatility);
        const BATCH = 500;
        for (let i = 0; i < history.length; i += BATCH) {
          await db.insert(priceHistoryTable).values(
            history.slice(i, i + BATCH).map(h => ({ cardId: card.id, ...h }))
          );
        }

        existingKeys.add(key);
        imported++;
        totalImported++;
        if (imported % 20 === 0) process.stdout.write(`  Imported ${imported}/${cards.length - skipped}...\n`);
      } catch (err: any) {
        console.error(`  Error inserting ${cardName}:`, err.message?.slice(0, 80));
      }
    }

    console.log(`  Done: ${imported} new, ${skipped} skipped (already exist)`);
  }

  console.log(`\n✅ Bulk import complete! Total new cards imported: ${totalImported}`);
}

bulkImport().catch(console.error).finally(() => process.exit(0));
