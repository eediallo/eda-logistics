import { z } from "zod";

export const orderInput = z.object({
  prescriptionMappingId: z.string().uuid(),
  deliveryAddress: z.string().trim().min(5).max(500),
});
