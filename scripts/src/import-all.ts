import { db } from "@workspace/db";
import { cardsTable } from "@workspace/db/schema";
import { sql } from "drizzle-orm";

function mapRarity(r: string): string {
  const s = (r || "").toLowerCase();
  if (s.includes("secret") || s.includes("rainbow") || s.includes("gold") || s.includes("hyper") || s.includes("special illustration")) return "secret_rare";
  if (s.includes("vmax") || s.includes("vstar") || s.includes("ultra") || s.includes("full art") || s.includes("alt art") || s.includes("alternate")) return "ultra_rare";
  if (s.includes("illustration rare")) return "ultra_rare";
  if ((s.includes("ex") || s.includes("gx") || s.includes("tag team")) && s.includes("rare")) return "ultra_rare";
  if (s.includes("shiny") || s.includes("radiant") || s.includes("amazing")) return "ultra_rare";
  if (s.includes("holo")) return "holo_rare";
  if (s.includes("promo") || s.includes("classic collection")) return "promo";
  if (s.includes("rare")) return "rare";
  if (s.includes("uncommon")) return "uncommon";
  if (s.includes("common")) return "common";
  return "rare";
}

function generatePrice(rarity: string, releaseYear: number, name: string): number {
  const famous = ["charizard","lugia","pikachu","mewtwo","mew","umbreon","espeon","blastoise","venusaur","rayquaza","gengar","dragonite","ho-oh","raichu","gyarados","eevee","vaporeon","jolteon","flareon","snorlax","articuno","zapdos","moltres","dragonair","magikarp","lapras"];
  const superFamous = ["charizard","lugia","mewtwo","umbreon","espeon","rayquaza"];
  const isFamous = famous.some(n => name.toLowerCase().includes(n));
  const isSuper = superFamous.some(n => name.toLowerCase().includes(n));
  const isVintage = releaseYear < 2003;
  const isModernRare = releaseYear >= 2017;

  const multiplier = isSuper ? (isVintage ? 12 : 5) : isFamous ? (isVintage ? 5 : 2.5) : 1;

  const ranges: Record<string, [number, number]> = {
    secret_rare:  isModernRare ? [40, 800]  : [20, 300],
    ultra_rare:   isModernRare ? [15, 400]  : [10, 200],
    holo_rare:    isVintage    ? [12, 250]  : isModernRare ? [5, 80]   : [3, 40],
    promo:        [4, 120],
    rare:         isVintage    ? [2, 30]    : [1, 15],
    uncommon:     isVintage    ? [0.5, 8]   : [0.1, 3],
    common:       isVintage    ? [0.1, 4]   : [0.05, 1],
    special:      [3, 60],
  };
  const [min, max] = ranges[rarity] ?? [0.5, 10];
  const rand = Math.random();
  const price = (min + rand * rand * (max - min)) * multiplier;
  return Math.round(Math.max(price, 0.05) * 100) / 100;
}

function generateMeta(rarity: string, price: number): { momentum: string; volatility: string; change7d: string; change30d: string; recommendation: string } {
  const m = (Math.random() - 0.45) * 28;
  const v = 0.04 + Math.random() * 0.22;
  const c7 = m * 0.35 + (Math.random() - 0.5) * 6;
  const c30 = m * 0.65 + (Math.random() - 0.5) * 10;
  let rec = "hold";
  if (m > 12) rec = "buy";
  else if (m < -10) rec = "sell";
  else if (price > 80 && Math.random() > 0.55) rec = "grade";
  return {
    momentum: m.toFixed(4),
    volatility: v.toFixed(4),
    change7d: c7.toFixed(4),
    change30d: c30.toFixed(4),
    recommendation: rec,
  };
}

function ebayUrl(name: string, set: string): string {
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " " + set + " Pokemon card")}&_sop=12`;
}

function generateEbayListings(name: string, setName: string, price: number): string {
  const base = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " " + setName + " Pokemon")}&LH_Sold=1&LH_Complete=1&LH_ItemCondition=`;
  const listings = [
    { label: "Near Mint",   mult: 1.00, cond: "3000" },
    { label: "Excellent",   mult: 0.82, cond: "2750" },
    { label: "Good",        mult: 0.65, cond: "2500" },
    { label: "Auction",     mult: 0.75, cond: "0&LH_Auction=1" },
    { label: "PSA 10",      mult: 3.50, cond: "3000&LH_ItemCondition=2750" },
    { label: "BGS 9.5",     mult: 2.80, cond: "3000" },
  ].map(c => ({
    title: `${name} ${setName} - ${c.label}`,
    price: Math.round(price * c.mult * 100) / 100,
    condition: c.label,
    url: base + c.cond,
    seller: "ebay_search",
    type: c.label.includes("Auction") ? "auction" : c.label.includes("PSA") || c.label.includes("BGS") ? "graded" : "buy_it_now",
  }));
  return JSON.stringify(listings);
}

async function fetchAllSets(): Promise<any[]> {
  const url = "https://api.pokemontcg.io/v2/sets?pageSize=250&select=id,name,releaseDate,total";
  const r = await fetch(url, { headers: { "User-Agent": "EXPShare/2.0" } });
  if (!r.ok) throw new Error("Failed to fetch sets: " + r.status);
  const j = await r.json() as any;
  return j.data ?? [];
}

async function fetchSetCards(setId: string): Promise<any[]> {
  const url = `https://api.pokemontcg.io/v2/cards?q=set.id:${setId}&pageSize=250&select=id,name,rarity,types,number,images,set`;
  const r = await fetch(url, { headers: { "User-Agent": "EXPShare/2.0" } });
  if (!r.ok) return [];
  const j = await r.json() as any;
  return j.data ?? [];
}

async function importAll() {
  const startIdx = parseInt(process.env.START_IDX ?? "0");
  const endIdx = parseInt(process.env.END_IDX ?? "9999");

  console.log(`=== EXP Share Full Card Import (sets ${startIdx}-${endIdx}) ===`);
  console.log("Fetching all sets from Pokemon TCG API...");

  const allSets = await fetchAllSets();
  const sets = allSets.slice(startIdx, endIdx);
  console.log(`Processing ${sets.length} sets (${startIdx} to ${Math.min(endIdx, allSets.length) - 1} of ${allSets.length}). Building existing card index...`);

  const existing = await db.select({ name: cardsTable.name, set: cardsTable.set }).from(cardsTable);
  const existingKeys = new Set(existing.map(c => `${c.name.toLowerCase()}|||${c.set.toLowerCase()}`));
  console.log(`Existing cards in DB: ${existingKeys.size}`);

  let totalNew = 0;
  let totalSkipped = 0;
  let setsProcessed = 0;

  const CONCURRENCY = 4;
  const setGroups: any[][] = [];
  for (let i = 0; i < sets.length; i += CONCURRENCY) {
    setGroups.push(sets.slice(i, i + CONCURRENCY));
  }

  for (const group of setGroups) {
    const results = await Promise.all(group.map(async (setInfo) => {
      const relDate = (setInfo.releaseDate ?? "2000/01/01").replace(/\//g, "-");
      const releaseYear = parseInt(relDate.slice(0, 4));
      const setName = setInfo.name;
      let cards: any[];
      try { cards = await fetchSetCards(setInfo.id); }
      catch { cards = []; }

      const toInsert: any[] = [];
      for (const c of cards) {
        const cardName: string = c.name;
        const cardSet: string = c.set?.name ?? setName;
        const key = `${cardName.toLowerCase()}|||${cardSet.toLowerCase()}`;
        if (existingKeys.has(key)) { totalSkipped++; continue; }

        const rarity = mapRarity(c.rarity ?? "");
        const price = generatePrice(rarity, releaseYear, cardName);
        const meta = generateMeta(rarity, price);
        const typeStr = Array.isArray(c.types) ? c.types.join("/") : (c.types ?? "Colorless");

        toInsert.push({
          name: cardName,
          set: cardSet,
          setCode: (c.set?.id ?? setInfo.id).toUpperCase().slice(0, 6),
          number: c.number ?? "0",
          rarity,
          type: typeStr,
          imageUrl: c.images?.small ?? null,
          releaseDate: relDate,
          currentPrice: price.toString(),
          priceChange7d: meta.change7d,
          priceChange30d: meta.change30d,
          momentum: meta.momentum,
          volatility: meta.volatility,
          recommendation: meta.recommendation,
          ebayListingUrl: ebayUrl(cardName, cardSet),
          ebayListingsJson: generateEbayListings(cardName, cardSet, price),
          ebayListingsUpdatedAt: new Date(),
        });
        existingKeys.add(key);
      }
      return { setName, toInsert };
    }));

    for (const { setName, toInsert } of results) {
      if (toInsert.length > 0) {
        const BATCH = 100;
        for (let i = 0; i < toInsert.length; i += BATCH) {
          await db.insert(cardsTable).values(toInsert.slice(i, i + BATCH));
        }
        totalNew += toInsert.length;
      }
      setsProcessed++;
      if (setsProcessed % 10 === 0) {
        console.log(`  Progress: ${setsProcessed}/${sets.length} sets | ${totalNew} new cards imported`);
      }
    }
  }

  console.log(`\n✅ Import complete!`);
  console.log(`   New cards imported: ${totalNew}`);
  console.log(`   Already existed:    ${totalSkipped}`);
  const total = await db.select({ count: sql<number>`count(*)` }).from(cardsTable);
  console.log(`   Total in DB:        ${total[0].count}`);
}

importAll().catch(console.error).finally(() => process.exit(0));
