import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable, priceHistoryTable } from "@workspace/db/schema";
import { eq, and, desc, asc, ilike, sql } from "drizzle-orm";
import { searchTcgApi, upsertTcgCard } from "../lib/tcg-api";
import { analyzeCard } from "../lib/ai-analysis";

const router: IRouter = Router();

export function buildCardResponse(card: typeof cardsTable.$inferSelect) {
  return {
    id: card.id,
    name: card.name,
    set: card.set,
    setCode: card.setCode,
    number: card.number,
    rarity: card.rarity,
    type: card.type,
    imageUrl: card.imageUrl ?? null,
    releaseDate: card.releaseDate ?? null,
    currentPrice: parseFloat(card.currentPrice as string),
    priceChange7d: parseFloat(card.priceChange7d as string),
    priceChange30d: parseFloat(card.priceChange30d as string),
    momentum: parseFloat(card.momentum as string),
    volatility: parseFloat(card.volatility as string),
    recommendation: card.recommendation,
    ebayListingUrl: card.ebayListingUrl ?? null,
    createdAt: card.createdAt.toISOString(),
  };
}

function detectGameLabel(set: string, type: string): string {
  const s = set.toLowerCase();
  const t = (type || "").toLowerCase();
  if (s.includes("topps") || s.includes("panini") || s.includes("bowman") || s.includes("upper deck") || s.includes("prizm") || s.includes("donruss") || s.includes("fleer") || s.includes("score") || s.includes("mosaic")) return "sports card";
  if (t.includes("creature") || t.includes("instant") || t.includes("sorcery") || t.includes("planeswalker") || t.includes("enchantment") || t.includes("artifact") || t.includes("land")) return "MTG card";
  if (t.includes("monster") || t.includes("trap") || t.includes("spell card") || t.includes("fusion") || t.includes("synchro") || t.includes("xyz") || t.includes("link")) return "YuGiOh card";
  if (s.includes("yu-gi-oh") || s.includes("ygo")) return "YuGiOh card";
  return "Pokemon card";
}

function buildEbayListings(name: string, set: string, price: number, type: string = "") {
  const gameLabel = detectGameLabel(set, type);
  const searchQuery = `${name} ${set} ${gameLabel}`;
  const encodedSearch = encodeURIComponent(searchQuery);
  const baseUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodedSearch}&_sop=12`;

  return [
    {
      title: `${name} - ${set} - Near Mint`,
      price: Math.round(price * 0.92 * 100) / 100,
      condition: "Near Mint",
      listingType: "buy_it_now",
      url: baseUrl + "&LH_BIN=1",
      seller: "collectibles_pro",
    },
    {
      title: `${name} ${set} - Excellent Condition`,
      price: Math.round(price * 0.85 * 100) / 100,
      condition: "Excellent",
      listingType: "buy_it_now",
      url: baseUrl + "&LH_BIN=1&LH_PrefLoc=1",
      seller: "card_kingdom_trades",
    },
    {
      title: `${name} - ${set} - Auction Ends Soon`,
      price: Math.round(price * 0.72 * 100) / 100,
      condition: "Good",
      listingType: "auction",
      url: baseUrl + "&LH_Auction=1",
      seller: "rare_finds_shop",
      endTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      title: `PSA 10 ${name} ${set} GRADED GEM MINT`,
      price: Math.round(price * 3.2 * 100) / 100,
      condition: "PSA 10",
      listingType: "graded",
      url: baseUrl + "&LH_BIN=1&LH_ItemCondition=2750",
      seller: "graded_gems_vault",
    },
    {
      title: `${name} ${set} BGS 9.5`,
      price: Math.round(price * 2.4 * 100) / 100,
      condition: "BGS 9.5",
      listingType: "graded",
      url: baseUrl + "&LH_BIN=1",
      seller: "bgs_certified_cards",
    },
    {
      title: `BULK LOT - ${name} ${set} x3 Cards`,
      price: Math.round(price * 2.5 * 100) / 100,
      condition: "Mixed",
      listingType: "buy_it_now",
      url: baseUrl + "&LH_BIN=1&LH_ItemCondition=1000",
      seller: "bulk_card_warehouse",
    },
  ];
}

async function getCachedEbayListings(card: typeof cardsTable.$inferSelect) {
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const isFresh = card.ebayListingsUpdatedAt && card.ebayListingsUpdatedAt > oneDayAgo;

  if (isFresh && card.ebayListingsJson) {
    try {
      return JSON.parse(card.ebayListingsJson);
    } catch {}
  }

  const listings = buildEbayListings(card.name, card.set, parseFloat(card.currentPrice as string), card.type ?? "");
  const json = JSON.stringify(listings);
  await db.update(cardsTable)
    .set({ ebayListingsJson: json, ebayListingsUpdatedAt: new Date() })
    .where(eq(cardsTable.id, card.id));

  return listings;
}

let cachedTotalCount: { value: number; at: number } | null = null;

async function getFastTotal(where: ReturnType<typeof and> | undefined): Promise<number> {
  if (!where) {
    const now = Date.now();
    if (cachedTotalCount && now - cachedTotalCount.at < 60_000) {
      return cachedTotalCount.value;
    }
    const [{ total }] = await db.select({ total: sql<number>`reltuples::bigint` })
      .from(sql`pg_class`)
      .where(sql`relname = 'cards'`);
    const value = Number(total) || 0;
    cachedTotalCount = { value, at: now };
    return value;
  }
  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(cardsTable).where(where);
  return Number(total);
}

router.get("/", async (req, res) => {
  const { search, set, rarity, limit = "20", offset = "0" } = req.query as Record<string, string>;
  const lim = Math.min(parseInt(limit) || 20, 100);
  const off = parseInt(offset) || 0;

  const conditions = [];
  if (search) conditions.push(ilike(cardsTable.name, `%${search}%`));
  if (set) conditions.push(ilike(cardsTable.set, `%${set}%`));
  if (rarity) conditions.push(ilike(cardsTable.rarity, `%${rarity}%`));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  let localCards = await db.select().from(cardsTable)
    .where(where)
    .orderBy(desc(cardsTable.updatedAt))
    .limit(lim)
    .offset(off);

  if (search && localCards.length < 5) {
    try {
      const tcgResults = await searchTcgApi(search, 20);
      const newCards = [];
      for (const tcgCard of tcgResults) {
        if (newCards.length >= 15) break;
        const cached = await upsertTcgCard(tcgCard);
        if (cached) newCards.push(cached);
      }
      if (newCards.length > 0) {
        localCards = await db.select().from(cardsTable)
          .where(ilike(cardsTable.name, `%${search}%`))
          .orderBy(desc(cardsTable.updatedAt))
          .limit(lim)
          .offset(off);
      }
    } catch (err) {
      req.log.warn({ err }, "TCG API lookup failed");
    }
  }

  const total = await getFastTotal(where);

  res.json({
    cards: localCards.map(buildCardResponse),
    total,
    limit: lim,
    offset: off,
  });
});

router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, id)).limit(1);

  if (card.length === 0) {
    return res.status(404).json({ error: "not_found", message: "Card not found" });
  }

  const history = await db.select().from(priceHistoryTable)
    .where(eq(priceHistoryTable.cardId, id))
    .orderBy(asc(priceHistoryTable.date));

  const cardData = buildCardResponse(card[0]);
  const priceHistory = history.map((h) => ({
    date: h.date,
    soldPrice: parseFloat(h.soldPrice as string),
    listedPrice: parseFloat(h.listedPrice as string),
    movingAverage: parseFloat(h.movingAverage as string),
    volume: h.volume,
    granularity: h.granularity,
  }));

  const analysis = analyzeCard(
    cardData.name,
    cardData.set,
    cardData.rarity,
    cardData.currentPrice,
    priceHistory,
    cardData.momentum,
    cardData.volatility,
    cardData.type ?? "",
  );

  if (analysis.recommendation !== cardData.recommendation) {
    await db.update(cardsTable)
      .set({ recommendation: analysis.recommendation })
      .where(eq(cardsTable.id, id));
  }

  const ebayListings = await getCachedEbayListings(card[0]);

  res.json({
    card: { ...cardData, recommendation: analysis.recommendation },
    priceHistory,
    ebayListings,
    analysis,
  });
});

export default router;
