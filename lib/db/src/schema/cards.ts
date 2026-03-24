import { pgTable, text, serial, numeric, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const rarityEnum = pgEnum("rarity", ["common", "uncommon", "rare", "holo_rare", "ultra_rare", "secret_rare", "promo", "special"]);
export const recommendationEnum = pgEnum("recommendation", ["buy", "sell", "hold", "grade"]);

export const cardsTable = pgTable("cards", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  set: text("set").notNull(),
  setCode: text("set_code").notNull(),
  number: text("number").notNull(),
  rarity: text("rarity").notNull(),
  type: text("type").notNull(),
  imageUrl: text("image_url"),
  releaseDate: text("release_date"),
  currentPrice: numeric("current_price", { precision: 10, scale: 2 }).notNull().default("0"),
  priceChange7d: numeric("price_change_7d", { precision: 10, scale: 4 }).notNull().default("0"),
  priceChange30d: numeric("price_change_30d", { precision: 10, scale: 4 }).notNull().default("0"),
  momentum: numeric("momentum", { precision: 10, scale: 4 }).notNull().default("0"),
  volatility: numeric("volatility", { precision: 10, scale: 4 }).notNull().default("0"),
  recommendation: text("recommendation").notNull().default("hold"),
  ebayListingUrl: text("ebay_listing_url"),
  ebayListingsJson: text("ebay_listings_json"),
  ebayListingsUpdatedAt: timestamp("ebay_listings_updated_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertCardSchema = createInsertSchema(cardsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCard = z.infer<typeof insertCardSchema>;
export type Card = typeof cardsTable.$inferSelect;
