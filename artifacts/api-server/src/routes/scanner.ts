import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable } from "@workspace/db/schema";
import { like, or } from "drizzle-orm";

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

router.post("/identify", async (req, res) => {
  const { cardName, setName, condition, notes } = req.body;

  if (!cardName) {
    return res.status(400).json({ error: "validation_error", message: "Card name is required" });
  }

  const conditions = [like(cardsTable.name, `%${cardName}%`)];
  const cards = await db.select().from(cardsTable)
    .where(or(...conditions))
    .limit(5);

  const estimatedCondition = condition || "Near Mint";
  const conditionMultiplier = estimatedCondition === "Near Mint" ? 1.0
    : estimatedCondition === "Lightly Played" ? 0.85
    : estimatedCondition === "Moderately Played" ? 0.70
    : estimatedCondition === "Heavily Played" ? 0.50
    : 0.30;

  if (cards.length === 0) {
    return res.json({
      identified: false,
      confidence: 0,
      card: null,
      estimatedCondition,
      estimatedValue: null,
      recommendation: "hold",
      reasoning: `No matching card found for "${cardName}". Try searching with different terms or check the spelling.`,
      ebayListings: [],
    });
  }

  const bestMatch = cards[0];
  const cardData = buildCardResponse(bestMatch);
  const estimatedValue = Math.round(cardData.currentPrice * conditionMultiplier * 100) / 100;
  const confidence = cardName.toLowerCase() === cardData.name.toLowerCase() ? 0.98 : 0.82;

  const momentum = cardData.momentum;
  const reasoning = momentum > 5
    ? `${cardData.name} is showing strong upward momentum (+${momentum.toFixed(1)}%). Current market value is $${estimatedValue} in ${estimatedCondition} condition. Consider grading if condition warrants PSA submission.`
    : momentum < -5
    ? `${cardData.name} is declining (${momentum.toFixed(1)}% weekly). If you own this, selling soon may minimize losses.`
    : `${cardData.name} is trading stably around $${estimatedValue}. Good hold candidate.`;

  const ebaySearch = encodeURIComponent(`${cardData.name} ${cardData.set} Pokemon card`);
  const ebayListings = [
    {
      title: `${cardData.name} - ${cardData.set} - Near Mint`,
      price: Math.round(cardData.currentPrice * 0.95 * 100) / 100,
      condition: "Near Mint",
      listingType: "buy_it_now" as const,
      url: `https://www.ebay.com/sch/i.html?_nkw=${ebaySearch}&LH_BIN=1`,
      imageUrl: null,
      seller: "top_collectibles",
    },
    {
      title: `${cardData.name} ${cardData.set} Auction`,
      price: Math.round(cardData.currentPrice * 0.80 * 100) / 100,
      condition: "Good",
      listingType: "auction" as const,
      url: `https://www.ebay.com/sch/i.html?_nkw=${ebaySearch}&LH_Auction=1`,
      imageUrl: null,
      seller: "card_auctions_daily",
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    },
  ];

  res.json({
    identified: true,
    confidence,
    card: cardData,
    estimatedCondition,
    estimatedValue,
    recommendation: cardData.recommendation as "buy" | "sell" | "hold" | "grade",
    reasoning,
    ebayListings,
  });
});

export default router;
