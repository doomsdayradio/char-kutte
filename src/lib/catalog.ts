import { z } from "zod";
import { categorySchema, imageSchema } from "./design";

export const catalogItemSchema = z.object({
  id: z.string(),
  category: categorySchema,
  title: z.string().min(1).max(100),
  detail: z.string(),
  image: imageSchema.optional(),
});
export const catalogResultSchema = z.object({ items: z.array(catalogItemSchema).max(12) });
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export const catalogQuerySchema = z.object({
  category: categorySchema,
  q: z.string().trim().min(2).max(80),
});
