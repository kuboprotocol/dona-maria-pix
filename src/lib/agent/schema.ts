import { z } from "zod";
import { MAX_PRICE_CENTS, MIN_PIX_CENTS } from "../money";

/**
 * Contrato entre o "cérebro" (LLM ou parser de regras) e o executor.
 * Tudo que o modelo devolve passa por aqui antes de tocar no banco ou no Pix.
 */

const name = z.string().trim().min(2).max(60);
const cents = z.number().int().min(1).max(MAX_PRICE_CENTS);

export const ProductSpec = z.object({
  name,
  priceCents: cents,
  description: z.string().trim().max(200).nullish(),
});
export type ProductSpec = z.infer<typeof ProductSpec>;

export const Action = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_store"),
    name,
    ownerName: z.string().trim().max(40).nullish(),
    category: z.string().trim().max(40).nullish(),
    description: z.string().trim().max(200).nullish(),
    products: z.array(ProductSpec).max(30).default([]),
  }),
  z.object({ type: z.literal("add_products"), products: z.array(ProductSpec).min(1).max(30) }),
  z.object({
    type: z.literal("update_product"),
    name,
    priceCents: cents.nullish(),
    description: z.string().trim().max(200).nullish(),
  }),
  z.object({ type: z.literal("remove_product"), name }),
  z.object({
    type: z.literal("update_store"),
    name: name.nullish(),
    description: z.string().trim().max(200).nullish(),
    whatsapp: z.string().trim().max(20).nullish(),
  }),
  z.object({
    type: z.literal("create_charge"),
    amountCents: z.number().int().min(MIN_PIX_CENTS).max(MAX_PRICE_CENTS),
    description: z.string().trim().max(120).nullish(),
    customerName: z.string().trim().max(60).nullish(),
  }),
  z.object({ type: z.literal("sales_summary") }),
  z.object({ type: z.literal("share_link") }),
]);
export type Action = z.infer<typeof Action>;

export const AgentPlan = z.object({
  reply: z.string().trim().max(800).default(""),
  actions: z.array(Action).max(10).default([]),
});
export type AgentPlan = z.infer<typeof AgentPlan>;

export interface CatalogItem {
  name: string;
  priceCents: number;
}
