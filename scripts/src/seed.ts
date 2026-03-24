import { db } from "@workspace/db";
import { cardsTable, priceHistoryTable } from "@workspace/db/schema";

const CARDS = [
  { name: "Charizard", set: "Base Set", setCode: "BS", number: "4", rarity: "holo_rare", type: "Fire", currentPrice: 450.00, momentum: 18.5, volatility: 0.12, priceChange7d: 12.3, priceChange30d: 8.1, recommendation: "buy" },
  { name: "Pikachu", set: "Jungle", setCode: "JU", number: "60", rarity: "common", type: "Electric", currentPrice: 22.50, momentum: 5.2, volatility: 0.05, priceChange7d: 3.1, priceChange30d: 1.8, recommendation: "hold" },
  { name: "Mewtwo", set: "Base Set", setCode: "BS", number: "10", rarity: "holo_rare", type: "Psychic", currentPrice: 185.00, momentum: -3.8, volatility: 0.09, priceChange7d: -4.2, priceChange30d: -2.1, recommendation: "sell" },
  { name: "Blastoise", set: "Base Set", setCode: "BS", number: "2", rarity: "holo_rare", type: "Water", currentPrice: 320.00, momentum: 8.9, volatility: 0.10, priceChange7d: 6.7, priceChange30d: 5.2, recommendation: "buy" },
  { name: "Venusaur", set: "Base Set", setCode: "BS", number: "15", rarity: "holo_rare", type: "Grass", currentPrice: 250.00, momentum: 2.1, volatility: 0.07, priceChange7d: 1.5, priceChange30d: 3.0, recommendation: "hold" },
  { name: "Lugia", set: "Neo Genesis", setCode: "N1", number: "9", rarity: "holo_rare", type: "Psychic/Flying", currentPrice: 890.00, momentum: 22.3, volatility: 0.15, priceChange7d: 18.5, priceChange30d: 12.0, recommendation: "buy" },
  { name: "Ho-Oh", set: "Neo Revelation", setCode: "N3", number: "7", rarity: "holo_rare", type: "Fire/Flying", currentPrice: 320.00, momentum: 11.4, volatility: 0.11, priceChange7d: 9.2, priceChange30d: 7.5, recommendation: "buy" },
  { name: "Umbreon", set: "Neo Discovery", setCode: "N2", number: "13", rarity: "holo_rare", type: "Dark", currentPrice: 195.00, momentum: -6.5, volatility: 0.13, priceChange7d: -7.2, priceChange30d: -4.3, recommendation: "sell" },
  { name: "Espeon", set: "Neo Discovery", setCode: "N2", number: "1", rarity: "holo_rare", type: "Psychic", currentPrice: 165.00, momentum: 3.7, volatility: 0.08, priceChange7d: 2.8, priceChange30d: 4.1, recommendation: "hold" },
  { name: "Rayquaza", set: "EX Deoxys", setCode: "DX", number: "22", rarity: "holo_rare", type: "Dragon/Flying", currentPrice: 275.00, momentum: 15.2, volatility: 0.14, priceChange7d: 12.8, priceChange30d: 9.5, recommendation: "buy" },
  { name: "Mew", set: "Team Rocket", setCode: "TR", number: "009", rarity: "promo", type: "Psychic", currentPrice: 125.00, momentum: -12.3, volatility: 0.18, priceChange7d: -11.5, priceChange30d: -8.2, recommendation: "sell" },
  { name: "Gengar", set: "Fossil", setCode: "FO", number: "5", rarity: "holo_rare", type: "Ghost/Poison", currentPrice: 148.00, momentum: 4.5, volatility: 0.09, priceChange7d: 3.8, priceChange30d: 2.9, recommendation: "hold" },
  { name: "Dragonite", set: "Fossil", setCode: "FO", number: "4", rarity: "holo_rare", type: "Dragon/Flying", currentPrice: 198.00, momentum: 7.8, volatility: 0.11, priceChange7d: 6.5, priceChange30d: 4.8, recommendation: "buy" },
  { name: "Alakazam", set: "Base Set", setCode: "BS", number: "1", rarity: "holo_rare", type: "Psychic", currentPrice: 85.00, momentum: -1.2, volatility: 0.06, priceChange7d: -0.8, priceChange30d: 1.5, recommendation: "hold" },
  { name: "Raichu", set: "Base Set", setCode: "BS", number: "14", rarity: "holo_rare", type: "Electric", currentPrice: 112.00, momentum: 9.1, volatility: 0.10, priceChange7d: 7.3, priceChange30d: 5.6, recommendation: "buy" },
  { name: "Gyarados", set: "Base Set", setCode: "BS", number: "6", rarity: "holo_rare", type: "Water/Flying", currentPrice: 198.00, momentum: -8.9, volatility: 0.16, priceChange7d: -9.4, priceChange30d: -6.1, recommendation: "sell" },
  { name: "Articuno", set: "Fossil", setCode: "FO", number: "2", rarity: "holo_rare", type: "Ice/Flying", currentPrice: 75.00, momentum: 2.3, volatility: 0.07, priceChange7d: 1.9, priceChange30d: 3.4, recommendation: "hold" },
  { name: "Zapdos", set: "Fossil", setCode: "FO", number: "16", rarity: "holo_rare", type: "Electric/Flying", currentPrice: 89.00, momentum: 5.6, volatility: 0.08, priceChange7d: 4.2, priceChange30d: 3.1, recommendation: "hold" },
  { name: "Moltres", set: "Fossil", setCode: "FO", number: "12", rarity: "holo_rare", type: "Fire/Flying", currentPrice: 68.00, momentum: -4.1, volatility: 0.09, priceChange7d: -3.8, priceChange30d: -2.5, recommendation: "hold" },
  { name: "Eevee", set: "Jungle", setCode: "JU", number: "51", rarity: "common", type: "Normal", currentPrice: 35.00, momentum: 13.7, volatility: 0.13, priceChange7d: 11.2, priceChange30d: 8.9, recommendation: "buy" },
];

function generatePriceHistory(basePrice: number, momentum: number, volatility: number, days: number) {
  const history = [];
  let price = basePrice * (1 - (momentum / 100) * (days / 30));

  const today = new Date();

  for (let i = days; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];

    const dailyChange = (momentum / 100 / 30) + (Math.random() - 0.5) * volatility * 0.1;
    price = price * (1 + dailyChange);
    price = Math.max(price, 0.01);

    const listedPrice = price * (1 + 0.05 + Math.random() * 0.1);
    const ma5 = price * (1 + (Math.random() - 0.5) * 0.02);

    history.push({
      date: dateStr,
      soldPrice: Math.round(price * 100) / 100,
      listedPrice: Math.round(listedPrice * 100) / 100,
      movingAverage: Math.round(ma5 * 100) / 100,
      volume: Math.floor(Math.random() * 50) + 5,
    });
  }

  return history;
}

async function seed() {
  console.log("Seeding database...");

  const existingCards = await db.select().from(cardsTable);
  if (existingCards.length > 0) {
    console.log(`Database already has ${existingCards.length} cards. Skipping seed.`);
    return;
  }

  for (const cardData of CARDS) {
    const [card] = await db.insert(cardsTable).values({
      name: cardData.name,
      set: cardData.set,
      setCode: cardData.setCode,
      number: cardData.number,
      rarity: cardData.rarity,
      type: cardData.type,
      currentPrice: cardData.currentPrice.toString(),
      priceChange7d: cardData.priceChange7d.toString(),
      priceChange30d: cardData.priceChange30d.toString(),
      momentum: cardData.momentum.toString(),
      volatility: cardData.volatility.toString(),
      recommendation: cardData.recommendation,
      ebayListingUrl: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(cardData.name + " " + cardData.set + " Pokemon")}`,
    }).returning();

    const history = generatePriceHistory(cardData.currentPrice, cardData.momentum, cardData.volatility, 90);
    for (const point of history) {
      await db.insert(priceHistoryTable).values({
        cardId: card.id,
        date: point.date,
        soldPrice: point.soldPrice.toString(),
        listedPrice: point.listedPrice.toString(),
        movingAverage: point.movingAverage.toString(),
        volume: point.volume,
      });
    }

    console.log(`  Seeded: ${cardData.name}`);
  }

  console.log(`Done! Seeded ${CARDS.length} cards with 90 days of price history each.`);
}

seed().catch(console.error).finally(() => process.exit(0));
