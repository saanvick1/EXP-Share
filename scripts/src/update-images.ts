import { db } from "@workspace/db";
import { cardsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const CARD_TCG_IDS: Record<string, string> = {
  "Charizard-Base Set":      "base1-4",
  "Pikachu-Jungle":          "base2-60",
  "Mewtwo-Base Set":         "base1-10",
  "Blastoise-Base Set":      "base1-2",
  "Venusaur-Base Set":       "base1-15",
  "Lugia-Neo Genesis":       "neo1-9",
  "Ho-Oh-Neo Revelation":    "neo3-7",
  "Umbreon-Neo Discovery":   "neo2-13",
  "Espeon-Neo Discovery":    "neo2-1",
  "Rayquaza-EX Deoxys":      "ex13-22",
  "Mew-Team Rocket":         "base3-9",
  "Gengar-Fossil":           "base3-5",
  "Dragonite-Fossil":        "base3-4",
  "Alakazam-Base Set":       "base1-1",
  "Raichu-Base Set":         "base1-14",
  "Gyarados-Base Set":       "base1-6",
  "Articuno-Fossil":         "base3-2",
  "Zapdos-Fossil":           "base3-15",
  "Moltres-Fossil":          "base3-12",
  "Eevee-Jungle":            "base2-51",
};

async function fetchCardImage(tcgId: string): Promise<{ small: string; large: string } | null> {
  const res = await fetch(`https://api.pokemontcg.io/v2/cards/${tcgId}`);
  if (!res.ok) return null;
  const data = await res.json() as { data: { images: { small: string; large: string } } };
  return data.data?.images ?? null;
}

async function updateImages() {
  const cards = await db.select().from(cardsTable);
  console.log(`Updating images for ${cards.length} cards...`);

  for (const card of cards) {
    const key = `${card.name}-${card.set}`;
    const tcgId = CARD_TCG_IDS[key];

    if (!tcgId) {
      console.log(`  No TCG ID for: ${key}`);
      continue;
    }

    const images = await fetchCardImage(tcgId);
    if (!images) {
      console.log(`  Failed to fetch image for ${key} (${tcgId})`);
      continue;
    }

    await db.update(cardsTable)
      .set({ imageUrl: images.large })
      .where(eq(cardsTable.id, card.id));

    console.log(`  Updated: ${card.name} -> ${images.large}`);
    await new Promise((r) => setTimeout(r, 100));
  }

  console.log("Done!");
}

updateImages().catch(console.error).finally(() => process.exit(0));
