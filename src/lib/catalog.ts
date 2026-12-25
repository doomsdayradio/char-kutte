import { z } from "zod";
import { categorySchema } from "./design";

export const catalogImageSchema = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("tmdb"), path: z.string().regex(/^\/[a-zA-Z0-9_-]+\.jpg$/) }).strict(),
  z.object({ provider: z.literal("openlibrary"), id: z.number().int().positive().max(1000000000) }).strict(),
]);
export const catalogItemSchema = z.object({
  id: z.string(),
  category: categorySchema,
  title: z.string().min(1).max(100),
  detail: z.string(),
  image: catalogImageSchema.optional(),
});
export const catalogResultSchema = z.object({ items: z.array(catalogItemSchema).max(12) });
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export const catalogQuerySchema = z.object({
  category: categorySchema,
  q: z.string().trim().min(2).max(80),
});
