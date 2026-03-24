import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable, vendorInventoryTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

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

function computeSuggestedPrice(card: ReturnType<typeof buildCardResponse>, costBasis: number) {
  const marketPrice = card.currentPrice;
  const momentum = card.momentum;

  let strategy: "competitive" | "undercut" | "premium";
  let suggestedPrice: number;

  if (momentum > 5) {
    strategy = "premium";
    suggestedPrice = marketPrice * 1.05;
  } else if (momentum < -3) {
    strategy = "undercut";
    suggestedPrice = marketPrice * 0.92;
  } else {
    strategy = "competitive";
    suggestedPrice = marketPrice * 0.97;
  }

  return { strategy, suggestedPrice: Math.round(suggestedPrice * 100) / 100 };
}

function buildInventoryItem(item: typeof vendorInventoryTable.$inferSelect, card: typeof cardsTable.$inferSelect) {
  const cardData = buildCardResponse(card);
  const { strategy, suggestedPrice } = computeSuggestedPrice(cardData, parseFloat(item.costBasis as string));

  return {
    id: item.id,
    cardId: item.cardId,
    card: cardData,
    quantity: item.quantity,
    costBasis: parseFloat(item.costBasis as string),
    listedPrice: parseFloat(item.listedPrice as string),
    condition: item.condition,
    status: item.status,
    suggestedPrice,
    pricingStrategy: strategy,
    notes: item.notes ?? null,
    createdAt: item.createdAt.toISOString(),
  };
}

router.get("/inventory", async (req, res) => {
  const items = await db.select().from(vendorInventoryTable);
  const results = [];

  for (const item of items) {
    const card = await db.select().from(cardsTable).where(eq(cardsTable.id, item.cardId)).limit(1);
    if (card.length > 0) {
      results.push(buildInventoryItem(item, card[0]));
    }
  }

  const totalValue = results.reduce((sum, i) => sum + i.listedPrice * i.quantity, 0);
  const totalCostBasis = results.reduce((sum, i) => sum + i.costBasis * i.quantity, 0);
  const projectedProfit = totalValue - totalCostBasis;

  res.json({
    items: results,
    totalItems: results.length,
    totalValue: Math.round(totalValue * 100) / 100,
    totalCostBasis: Math.round(totalCostBasis * 100) / 100,
    projectedProfit: Math.round(projectedProfit * 100) / 100,
  });
});

router.post("/inventory", async (req, res) => {
  const { cardId, quantity, costBasis, listedPrice, condition, notes } = req.body;

  if (!cardId || !quantity || costBasis === undefined || !listedPrice || !condition) {
    return res.status(400).json({ error: "validation_error", message: "Missing required fields" });
  }

  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, parseInt(cardId))).limit(1);
  if (card.length === 0) {
    return res.status(400).json({ error: "validation_error", message: "Card not found" });
  }

  const [inserted] = await db.insert(vendorInventoryTable).values({
    cardId: parseInt(cardId),
    quantity: parseInt(quantity),
    costBasis: costBasis.toString(),
    listedPrice: listedPrice.toString(),
    condition,
    status: "active",
    notes: notes || null,
  }).returning();

  res.status(201).json(buildInventoryItem(inserted, card[0]));
});

router.put("/inventory/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { quantity, listedPrice, condition, status, notes } = req.body;

  const existing = await db.select().from(vendorInventoryTable).where(eq(vendorInventoryTable.id, id)).limit(1);
  if (existing.length === 0) {
    return res.status(404).json({ error: "not_found", message: "Inventory item not found" });
  }

  const updateData: Partial<typeof vendorInventoryTable.$inferInsert> = {};
  if (quantity !== undefined) updateData.quantity = parseInt(quantity);
  if (listedPrice !== undefined) updateData.listedPrice = listedPrice.toString();
  if (condition !== undefined) updateData.condition = condition;
  if (status !== undefined) updateData.status = status;
  if (notes !== undefined) updateData.notes = notes;

  const [updated] = await db.update(vendorInventoryTable).set(updateData).where(eq(vendorInventoryTable.id, id)).returning();
  const card = await db.select().from(cardsTable).where(eq(cardsTable.id, updated.cardId)).limit(1);

  res.json(buildInventoryItem(updated, card[0]));
});

router.delete("/inventory/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(vendorInventoryTable).where(eq(vendorInventoryTable.id, id));
  res.json({ success: true, message: "Inventory item removed" });
});

router.get("/pricing-suggestions", async (req, res) => {
  const items = await db.select().from(vendorInventoryTable).where(eq(vendorInventoryTable.status, "active"));
  const suggestions = [];

  for (const item of items) {
    const card = await db.select().from(cardsTable).where(eq(cardsTable.id, item.cardId)).limit(1);
    if (card.length === 0) continue;

    const cardData = buildCardResponse(card[0]);
    const costBasis = parseFloat(item.costBasis as string);
    const currentListed = parseFloat(item.listedPrice as string);
    const { strategy, suggestedPrice } = computeSuggestedPrice(cardData, costBasis);
    const potentialProfit = (suggestedPrice - costBasis) * item.quantity;

    const reasoning = strategy === "premium"
      ? `Strong upward momentum (+${cardData.momentum.toFixed(1)}%) — list above market at $${suggestedPrice} to capture hype premium`
      : strategy === "undercut"
      ? `Declining trend (${cardData.momentum.toFixed(1)}%) — undercut competitors at $${suggestedPrice} to sell before further drops`
      : `Stable market — competitive pricing at $${suggestedPrice} (97% of market) for quick sale`;

    suggestions.push({
      inventoryItemId: item.id,
      card: cardData,
      currentListedPrice: currentListed,
      suggestedPrice,
      strategy,
      reasoning,
      potentialProfit: Math.round(potentialProfit * 100) / 100,
    });
  }

  res.json({ suggestions, generatedAt: new Date().toISOString() });
});

export default router;
