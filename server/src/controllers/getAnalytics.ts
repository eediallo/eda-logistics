import type { FastifyReply, FastifyRequest } from "fastify";
import { authenticate, requireRole } from "../auth.js";

export const getAnalytics = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy", "admin"], reply))) return;
  const statuses = ["pending", "ready", "picked_up", "delivered"] as const;
  const counts = await Promise.all(
    statuses.map(async (status) => {
      const { count, error } = await user.db
        .from("delivery_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", status);
      if (error) throw error;
      return [status, count ?? 0] as const;
    }),
  );
  return { deliveries: Object.fromEntries(counts) };
};
