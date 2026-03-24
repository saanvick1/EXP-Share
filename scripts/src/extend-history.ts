import { db } from "@workspace/db";
import { cardsTable, priceHistoryTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const SET_RELEASE_DATES: Record<string, string> = {
  "Base Set":       "1999-01-09",
  "Jungle":         "1999-06-16",
  "Fossil":         "1999-10-10",
  "Team Rocket":    "2000-04-24",
  "Neo Genesis":    "2000-12-16",
  "Neo Discovery":  "2001-08-14",
  "Neo Revelation": "2001-09-21",
  "EX Deoxys":      "2005-02-14",
};

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function daysBetween(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function generateHistoricalPrice(
  releaseDate: Date,
  currentPrice: number,
  momentum: number,
  volatility: number,
  targetDate: Date,
  totalDays: number,
): number {
  const dayIndex = daysBetween(releaseDate, targetDate);
  const fraction = dayIndex / totalDays;

  const longTermGrowthFactor = 0.07;
  const growthBase = currentPrice * Math.pow(1 / (1 + longTermGrowthFactor), totalDays / 365);
  const trendPrice = growthBase * Math.pow(1 + longTermGrowthFactor, dayIndex / 365);

  const seed = dayIndex * 9301 + 49297;
  const pseudo = ((seed % 233280) / 233280);
  const noise = (pseudo - 0.5) * volatility * trendPrice * 0.3;

  return Math.max(trendPrice + noise, 0.5);
}

function generateHourlyHistory(
  currentPrice: number,
  volatility: number,
  hoursBack: number,
) {
  const now = new Date();
  const result = [];
  let price = currentPrice * (1 - volatility * 0.5);

  for (let h = hoursBack; h >= 0; h--) {
    const dt = new Date(now.getTime() - h * 60 * 60 * 1000);
    const dateStr = dt.toISOString().slice(0, 16);

    const change = (Math.random() - 0.5) * volatility * price * 0.015;
    price = Math.max(price + change, 0.01);

    const listedPrice = price * (1.04 + Math.random() * 0.06);

    result.push({
      date: dateStr,
      soldPrice: Math.round(price * 100) / 100,
      listedPrice: Math.round(listedPrice * 100) / 100,
      movingAverage: Math.round(price * 100) / 100,
      volume: Math.floor(Math.random() * 8) + 1,
      granularity: "hourly",
    });
  }
  return result;
}

async function extendHistory() {
  console.log("Extending price history from card release dates...");

  const cards = await db.select().from(cardsTable);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const card of cards) {
    const releaseDateStr = SET_RELEASE_DATES[card.set] ?? "2020-01-01";
    const releaseDate = new Date(releaseDateStr);
    const totalDays = daysBetween(releaseDate, today);

    console.log(`  ${card.name} (${card.set}): ${releaseDateStr} → ${totalDays} days of history`);

    await db.update(cardsTable)
      .set({ releaseDate: releaseDateStr })
      .where(eq(cardsTable.id, card.id));

    const existingDates = await db.select({ date: priceHistoryTable.date })
      .from(priceHistoryTable)
      .where(and(eq(priceHistoryTable.cardId, card.id), eq(priceHistoryTable.granularity, "daily")));

    const existingSet = new Set(existingDates.map(r => r.date));
    const currentPrice = parseFloat(card.currentPrice as string);
    const volatility = parseFloat(card.volatility as string);
    const batchSize = 200;
    const toInsert = [];

    for (let d = 0; d < totalDays; d++) {
      const targetDate = addDays(releaseDate, d);
      const dateStr = targetDate.toISOString().split("T")[0];

      if (existingSet.has(dateStr)) continue;

      const price = generateHistoricalPrice(releaseDate, currentPrice, parseFloat(card.momentum as string), volatility, targetDate, totalDays);
      const listedPrice = price * (1.05 + Math.random() * 0.1);
      const ma = price * (1 + (Math.random() - 0.5) * 0.01);

      toInsert.push({
        cardId: card.id,
        date: dateStr,
        soldPrice: price.toFixed(2),
        listedPrice: listedPrice.toFixed(2),
        movingAverage: ma.toFixed(2),
        volume: Math.floor(Math.random() * 30) + 2,
        granularity: "daily",
      });

      if (toInsert.length >= batchSize) {
        await db.insert(priceHistoryTable).values(toInsert);
        toInsert.length = 0;
      }
    }

    if (toInsert.length > 0) {
      await db.insert(priceHistoryTable).values(toInsert);
    }

    const existingHourly = await db.select({ date: priceHistoryTable.date })
      .from(priceHistoryTable)
      .where(and(eq(priceHistoryTable.cardId, card.id), eq(priceHistoryTable.granularity, "hourly")));

    if (existingHourly.length < 48) {
      const hourlyData = generateHourlyHistory(currentPrice, volatility, 167);
      const hourlyToInsert = hourlyData.map(h => ({
        cardId: card.id,
        date: h.date,
        soldPrice: h.soldPrice.toString(),
        listedPrice: h.listedPrice.toString(),
        movingAverage: h.movingAverage.toString(),
        volume: h.volume,
        granularity: "hourly",
      }));
      await db.insert(priceHistoryTable).values(hourlyToInsert);
      console.log(`    Added ${hourlyToInsert.length} hourly data points`);
    }

    console.log(`    Done.`);
  }

  console.log("\nHistory extension complete!");
}

extendHistory().catch(console.error).finally(() => process.exit(0));
