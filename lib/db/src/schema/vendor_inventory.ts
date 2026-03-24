import { pgTable, serial, integer, numeric, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { cardsTable } from "./cards";

export const vendorInventoryTable = pgTable("vendor_inventory", {
  id: serial("id").primaryKey(),
  cardId: integer("card_id").notNull().references(() => cardsTable.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull().default(1),
  costBasis: numeric("cost_basis", { precision: 10, scale: 2 }).notNull(),
  listedPrice: numeric("listed_price", { precision: 10, scale: 2 }).notNull(),
  condition: text("condition").notNull().default("near_mint"),
  status: text("status").notNull().default("active"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertVendorInventorySchema = createInsertSchema(vendorInventoryTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertVendorInventory = z.infer<typeof insertVendorInventorySchema>;
export type VendorInventory = typeof vendorInventoryTable.$inferSelect;
