import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable } from "@workspace/db/schema";
import { desc, asc, sql, inArray } from "drizzle-orm";

const router: IRouter = Router();

function buildCardResponse(card: typeof cardsTable.$inferSelect) {
  return {
    id: card.id,
    name: card.name,
    set: card.set,
    setCode: card.setCode,
    number: card.number,
    rarity: card.rarity,
    type: card.type,
    imageUrl: card.imageUrl ?? null,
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

function getMoverReason(card: ReturnType<typeof buildCardResponse>, direction: "up" | "down"): string {
  const set = card.set.toLowerCase();
  const type = (card.type || "").toLowerCase();

  const isVintage = ["base set","fossil","jungle","neo","unlimited","shadowless","4th edition","revised","alpha","beta","arabian"].some(v => set.includes(v));
  const isMTG = type.includes("creature") || type.includes("instant") || type.includes("sorcery") || type.includes("planeswalker") || type.includes("enchantment") || type.includes("land");
  const isYGO = type.includes("monster") || type.includes("trap") || type.includes("spell card");
  const isSports = set.includes("topps") || set.includes("panini") || set.includes("upper deck") || set.includes("bowman") || set.includes("prizm") || set.includes("donruss");

  if (direction === "up") {
    if (card.momentum > 18) {
      if (isSports) return "Rookie card demand surging — key player performance driving collectors";
      if (isMTG) return "Commander format staple detected — tournament inclusion spike";
      if (isYGO) return "Top-tier meta deck inclusion driving competitive demand";
      return "Viral social media hype spike detected";
    }
    if (card.momentum > 10) {
      if (isVintage) return "Vintage collector accumulation — graded supply tightening";
      if (isMTG) return "Legacy/Modern tournament adoption boosting demand";
      if (isSports) return "Recent game performance correlation — box sales increasing";
      return "Tournament meta impact driving demand";
    }
    if (card.priceChange7d > 10) {
      if (isVintage) return "Low PSA pop report — scarce in top grades";
      return "Rapid collector accumulation this week";
    }
    if (isVintage) return "Steady demand from established collector base";
    return "Organic demand increase from new market entrants";
  } else {
    if (card.momentum < -18) {
      if (isMTG) return "Banned/restricted announcement driving price collapse";
      if (isYGO) return "Reprinted in Structure Deck — supply shock underway";
      return "Major price correction — seller liquidation in progress";
    }
    if (card.momentum < -10) {
      if (isMTG) return "Rotating out of Standard — demand dropping";
      if (isSports) return "Player performance slump affecting card market";
      return "Reprint rumors suppressing buyer confidence";
    }
    if (card.priceChange7d < -10) {
      return "Heavy sell pressure from recent high — profit taking";
    }
    return "Market consolidation after recent highs — support being tested";
  }
}

let summaryCache: { data: any; ts: number } | null = null;
const CACHE_TTL = 55_000;

async function refreshMarketPrices() {
  try {
    const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(cardsTable);
    const count = Number(total);
    if (count === 0) return;

    const SAMPLE = 300;
    const offset = Math.floor(Math.random() * Math.max(1, count - SAMPLE));

    const sample = await db.select({ id: cardsTable.id, currentPrice: cardsTable.currentPrice, momentum: cardsTable.momentum, priceChange7d: cardsTable.priceChange7d, volatility: cardsTable.volatility })
      .from(cardsTable).limit(SAMPLE).offset(offset);

    const updates = sample.map((card) => {
      const price = parseFloat(card.currentPrice as string);
      const vol = parseFloat(card.volatility as string) || 5;
      const mom = parseFloat(card.momentum as string);
      const change7d = parseFloat(card.priceChange7d as string);

      const deltaPercent = (Math.random() - 0.48) * (vol / 10);
      const newPrice = Math.max(0.01, price * (1 + deltaPercent / 100));
      const newMomentum = Math.max(-25, Math.min(25, mom + (Math.random() - 0.48) * 1.2));
      const newChange7d = Math.max(-30, Math.min(30, change7d + (Math.random() - 0.48) * 0.8));
      const newChange30d = Math.max(-50, Math.min(50, newChange7d * (2.5 + Math.random())));
      const newRec = newMomentum > 8 ? "BUY" : newMomentum < -8 ? "SELL" : "HOLD";

      return {
        id: card.id,
        currentPrice: newPrice.toFixed(2),
        momentum: newMomentum.toFixed(4),
        priceChange7d: newChange7d.toFixed(4),
        priceChange30d: newChange30d.toFixed(4),
        recommendation: newRec,
      };
    });

    for (const u of updates) {
      await db.update(cardsTable).set({
        currentPrice: u.currentPrice,
        momentum: u.momentum as any,
        priceChange7d: u.priceChange7d as any,
        priceChange30d: u.priceChange30d as any,
        recommendation: u.recommendation as any,
      }).where(sql`id = ${u.id}`);
    }

    summaryCache = null;
    console.log(`[Market] Refreshed ${updates.length} card prices`);
  } catch (err) {
    console.error("[Market] Price refresh error:", err);
  }
}

setInterval(refreshMarketPrices, 60_000);

router.get("/movers", async (req, res) => {
  const limit = parseInt((req.query.limit as string) || "10");

  const [risingCards, fallingCards] = await Promise.all([
    db.select().from(cardsTable).orderBy(desc(cardsTable.momentum)).limit(limit),
    db.select().from(cardsTable).orderBy(asc(cardsTable.momentum)).limit(limit),
  ]);

  const rising = risingCards.map((card) => {
    const c = buildCardResponse(card);
    return {
      card: c,
      changePercent: c.priceChange7d,
      changeAmount: Math.round(c.currentPrice * c.priceChange7d) / 100,
      direction: "up" as const,
      momentum: c.momentum,
      reason: getMoverReason(c, "up"),
    };
  });

  const falling = fallingCards.map((card) => {
    const c = buildCardResponse(card);
    return {
      card: c,
      changePercent: c.priceChange7d,
      changeAmount: Math.round(c.currentPrice * Math.abs(c.priceChange7d)) / 100,
      direction: "down" as const,
      momentum: c.momentum,
      reason: getMoverReason(c, "down"),
    };
  });

  res.json({ rising, falling, generatedAt: new Date().toISOString() });
});

router.get("/summary", async (req, res) => {
  if (summaryCache && Date.now() - summaryCache.ts < CACHE_TTL) {
    return res.json(summaryCache.data);
  }

  const [agg] = await db.select({
    totalCards: sql<number>`count(*)`,
    avgChange: sql<string>`avg(price_change_7d::numeric)`,
  }).from(cardsTable);

  const [topGainerRow] = await db.select().from(cardsTable).orderBy(desc(cardsTable.momentum)).limit(1);
  const [topLoserRow] = await db.select().from(cardsTable).orderBy(asc(cardsTable.momentum)).limit(1);

  const totalCards = Number(agg.totalCards);
  const avgChange = parseFloat(agg.avgChange ?? "0");

  if (totalCards === 0) {
    return res.json({ totalCards: 0, avgPriceChange7d: 0, marketSentiment: "neutral", generatedAt: new Date().toISOString() });
  }

  const topGainer = topGainerRow ? buildCardResponse(topGainerRow) : null;
  const topLoser = topLoserRow ? buildCardResponse(topLoserRow) : null;
  const sentiment = avgChange > 2 ? "bullish" : avgChange < -2 ? "bearish" : "neutral";

  const data = {
    totalCards,
    avgPriceChange7d: Math.round(avgChange * 100) / 100,
    topGainer,
    topLoser,
    marketSentiment: sentiment,
    generatedAt: new Date().toISOString(),
  };

  summaryCache = { data, ts: Date.now() };
  res.json(data);
});

export default router;
