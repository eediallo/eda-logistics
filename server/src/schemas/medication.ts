import { z } from "zod";

export const medicationInput = z.object({
  name: z.string().trim().min(1).max(200),
  dosage: z.string().trim().min(1).max(100),
  stockCount: z.number().int().min(0).max(1_000_000),
});

export const medicationUpdateInput = z
  .object({
    stockCount: z.number().int().min(0).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.stockCount !== undefined || value.isActive !== undefined,
  );

export const prescriptionMappingInput = z.object({
  medicationId: z.string().uuid(),
  externalReference: z.string().trim().min(1).max(120),
});
