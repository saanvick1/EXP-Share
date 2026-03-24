import { pgTable, serial, integer, numeric, timestamp, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { cardsTable } from "./cards";

export const priceHistoryTable = pgTable("price_history", {
  id: serial("id").primaryKey(),
  cardId: integer("card_id").notNull().references(() => cardsTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  soldPrice: numeric("sold_price", { precision: 10, scale: 2 }).notNull(),
  listedPrice: numeric("listed_price", { precision: 10, scale: 2 }).notNull(),
  movingAverage: numeric("moving_average", { precision: 10, scale: 2 }).notNull(),
  volume: integer("volume").notNull().default(0),
  granularity: text("granularity").notNull().default("daily"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPriceHistorySchema = createInsertSchema(priceHistoryTable).omit({ id: true, createdAt: true });
export type InsertPriceHistory = z.infer<typeof insertPriceHistorySchema>;
export type PriceHistory = typeof priceHistoryTable.$inferSelect;
