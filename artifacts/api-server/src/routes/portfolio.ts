import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable, portfolioTable } from "@workspace/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import type { AuthUser } from "@workspace/api-zod";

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

function buildPortfolioItem(item: typeof portfolioTable.$inferSelect, card: typeof cardsTable.$inferSelect) {
  const cardData = buildCardResponse(card);
  const currentValue = cardData.currentPrice * item.quantity;
  const purchasePrice = parseFloat(item.purchasePrice as string);
  const costBasis = purchasePrice * item.quantity;
  const profitLoss = currentValue - costBasis;
  const profitLossPercent = costBasis > 0 ? (profitLoss / costBasis) * 100 : 0;

  return {
    id: item.id,
    cardId: item.cardId,
    card: cardData,
    quantity: item.quantity,
    purchasePrice,
    purchaseDate: item.purchaseDate,
    condition: item.condition,
    notes: item.notes ?? null,
    currentValue: Math.round(currentValue * 100) / 100,
    profitLoss: Math.round(profitLoss * 100) / 100,
    profitLossPercent: Math.round(profitLossPercent * 100) / 100,
    recommendation: cardData.recommendation,
    createdAt: item.createdAt.toISOString(),
  };
}

router.get("/", async (req, res) => {
  const user = (req as any).user as AuthUser | undefined;
  const userId = user?.id ?? null;

  const conditions = userId
    ? eq(portfolioTable.userId, userId)
    : isNull(portfolioTable.userId);

  const items = await db.select().from(portfolioTable).where(conditions);
  const results = [];

  for (const item of items) {
    const card = await db.select().from(cardsTable).where(eq(cardsTable.id, item.cardId)).limit(1);
    if (card.length > 0) {
      results.push(buildPortfolioItem(item, card[0]));
    }
  }

  const totalValue = results.reduce((sum, i) => sum + i.currentValue, 0);
  const totalCost = results.reduce((sum, i) => sum + parseFloat(i.purchasePrice as unknown as string) * i.quantity, 0);
  const totalProfitLoss = totalValue - totalCost;
  const totalProfitLossPercent = totalCost > 0 ? (totalProfitLoss / totalCost) * 100 : 0;

  res.json({
    items: results,
    totalValue: Math.round(totalValue * 100) / 100,
    totalCost: Math.round(totalCost * 100) / 100,
    totalProfitLoss: Math.round(totalProfitLoss * 100) / 100,
    totalProfitLossPercent: Math.round(totalProfitLossPercent * 100) / 100,
    userId,
  });
});

router.post("/", async (req, res) => {
  const user = (req as any).user as AuthUser | undefined;
  const userId = user?.id ?? null;

  const { cardId, quantity, purchasePrice, purchaseDate, condition, notes } = req.body;

  if (!cardId || !quantity || !purchasePrice || !purchaseDate || !condition) {
    return res.status(400).json({ error: "validation_error", message: "Missing required fields" });
  }

  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, parseInt(cardId))).limit(1);
  if (card.length === 0) {
    return res.status(400).json({ error: "validation_error", message: "Card not found" });
  }

  const [inserted] = await db.insert(portfolioTable).values({
    userId,
    cardId: parseInt(cardId),
    quantity: parseInt(quantity),
    purchasePrice: purchasePrice.toString(),
    purchaseDate,
    condition,
    notes: notes || null,
  }).returning();

  res.status(201).json(buildPortfolioItem(inserted, card[0]));
});

router.put("/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { quantity, purchasePrice, condition, notes } = req.body;

  const existing = await db.select().from(portfolioTable).where(eq(portfolioTable.id, id)).limit(1);
  if (existing.length === 0) {
    return res.status(404).json({ error: "not_found", message: "Portfolio item not found" });
  }

  const updateData: Partial<typeof portfolioTable.$inferInsert> = {};
  if (quantity !== undefined) updateData.quantity = parseInt(quantity);
  if (purchasePrice !== undefined) updateData.purchasePrice = purchasePrice.toString();
  if (condition !== undefined) updateData.condition = condition;
  if (notes !== undefined) updateData.notes = notes;

  const [updated] = await db.update(portfolioTable).set(updateData).where(eq(portfolioTable.id, id)).returning();
  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, updated.cardId)).limit(1);

  res.json(buildPortfolioItem(updated, card[0]));
});

router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(portfolioTable).where(eq(portfolioTable.id, id));
  res.json({ success: true, message: "Portfolio item removed" });
});

export default router;
