import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable, priceHistoryTable } from "@workspace/db/schema";
import { eq, and, gte, asc, count } from "drizzle-orm";

const router: IRouter = Router();

function generateHistoryForCard(
  releaseDate: string,
  currentPrice: number,
  volatility: number,
): Array<Record<string, string | number>> {
  const start = new Date(releaseDate);
  const today = new Date();
  const totalDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const growthRate = 0.065 + (Math.random() - 0.3) * 0.05;
  const startPrice = currentPrice / Math.pow(1 + growthRate, totalDays / 365);

  const history: Array<Record<string, string | number>> = [];
  let price = startPrice;

  for (let i = 0; i <= totalDays; i++) {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    const seed = i * 9301 + 49297;
    const pseudo = (seed % 233280) / 233280;
    const noise = (pseudo - 0.5) * volatility * price * 0.22;
    price = Math.max(price * (1 + growthRate / 365) + noise, 0.05);
    const listed = price * (1.04 + pseudo * 0.1);
    const ma = price * (1 + (pseudo - 0.5) * 0.015);
    history.push({
      cardId: 0,
      date: date.toISOString().split("T")[0],
      soldPrice: (Math.round(price * 100) / 100).toString(),
      listedPrice: (Math.round(listed * 100) / 100).toString(),
      movingAverage: (Math.round(ma * 100) / 100).toString(),
      volume: Math.floor(pseudo * 40) + 2,
      granularity: "daily",
    });
  }

  const now = new Date();
  let hPrice = currentPrice * (1 - volatility * 0.4);
  for (let h = 168; h >= 0; h--) {
    const dt = new Date(now.getTime() - h * 60 * 60 * 1000);
    const pseudoH = ((h * 7919 + 29) % 10007) / 10007;
    const change = (pseudoH - 0.5) * volatility * hPrice * 0.012;
    hPrice = Math.max(hPrice + change, 0.01);
    const listed = hPrice * (1.04 + pseudoH * 0.06);
    history.push({
      cardId: 0,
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

const generatingHistory = new Set<number>();

router.get("/:cardId/history", async (req, res) => {
  const cardId = parseInt(req.params.cardId);
  const range = (req.query.range as string) || "90d";
  const granularity = (req.query.granularity as string) || "daily";

  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, cardId)).limit(1);
  if (card.length === 0) {
    return res.status(404).json({ error: "not_found", message: "Card not found" });
  }

  const [{ count: histCount }] = await db
    .select({ count: count() })
    .from(priceHistoryTable)
    .where(eq(priceHistoryTable.cardId, cardId));

  let inMemoryHistory: Array<Record<string, string | number>> | null = null;

  if (histCount === 0) {
    const c = card[0];
    const releaseDate = c.releaseDate ?? "2000-01-01";
    const currentPrice = parseFloat(c.currentPrice as string);
    const volatility = parseFloat(c.volatility as string) || 0.12;
    inMemoryHistory = generateHistoryForCard(releaseDate, currentPrice, volatility).map(h => ({ ...h, cardId }));

    if (!generatingHistory.has(cardId)) {
      generatingHistory.add(cardId);
      const rowsToInsert = inMemoryHistory;
      const BATCH = 500;
      Promise.resolve().then(async () => {
        try {
          for (let i = 0; i < rowsToInsert.length; i += BATCH) {
            await db.insert(priceHistoryTable).values(rowsToInsert.slice(i, i + BATCH) as any);
          }
        } finally {
          generatingHistory.delete(cardId);
        }
      });
    }
  }

  let cutoffStr: string | null = null;
  if (range !== "all") {
    const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "1y" ? 365 : range === "5y" ? 1825 : 90;
    const cutoffDate = new Date();
    if (granularity === "hourly") {
      cutoffDate.setHours(cutoffDate.getHours() - days * 24);
      cutoffStr = cutoffDate.toISOString().slice(0, 16);
    } else {
      cutoffDate.setDate(cutoffDate.getDate() - days);
      cutoffStr = cutoffDate.toISOString().split("T")[0];
    }
  }

  let history: Array<Record<string, string | number | null>>;

  if (inMemoryHistory) {
    history = inMemoryHistory
      .filter(h => h.granularity === granularity)
      .filter(h => !cutoffStr || (h.date as string) >= cutoffStr)
      .sort((a, b) => ((a.date as string) < (b.date as string) ? -1 : 1));
  } else {
    const conditions = [
      eq(priceHistoryTable.cardId, cardId),
      eq(priceHistoryTable.granularity, granularity),
    ];
    if (cutoffStr) conditions.push(gte(priceHistoryTable.date, cutoffStr));
    history = await db
      .select()
      .from(priceHistoryTable)
      .where(and(...conditions))
      .orderBy(asc(priceHistoryTable.date));
  }

  const prices = history.map(h => parseFloat(h.soldPrice as string));
  const currentPrice = parseFloat(card[0].currentPrice as string);

  const metrics = {
    currentPrice,
    avgPrice7d: prices.slice(-7).length > 0 ? prices.slice(-7).reduce((a, b) => a + b, 0) / prices.slice(-7).length : currentPrice,
    avgPrice30d: prices.slice(-30).length > 0 ? prices.slice(-30).reduce((a, b) => a + b, 0) / prices.slice(-30).length : currentPrice,
    minPrice: prices.length > 0 ? Math.min(...prices) : currentPrice,
    maxPrice: prices.length > 0 ? Math.max(...prices) : currentPrice,
    momentum: parseFloat(card[0].momentum as string),
    acceleration: parseFloat(card[0].priceChange7d as string) - parseFloat(card[0].priceChange30d as string),
    volatility: parseFloat(card[0].volatility as string),
    dataPoints: history.length,
    releaseDate: card[0].releaseDate ?? null,
  };

  res.json({
    cardId,
    cardName: card[0].name,
    releaseDate: card[0].releaseDate ?? null,
    history: history.map(h => ({
      date: h.date,
      soldPrice: parseFloat(h.soldPrice as string),
      listedPrice: parseFloat(h.listedPrice as string),
      movingAverage: parseFloat(h.movingAverage as string),
      volume: h.volume,
      granularity: h.granularity,
    })),
    metrics,
  });
});

export default router;
