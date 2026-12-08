import type { FastifyReply, FastifyRequest } from "fastify";
import { authenticate, requireRole } from "../auth.js";

export const getAdminUsers = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["admin"], reply))) return;
  const { data, error } = await user.db
    .from("profiles")
    .select("id,email,display_name,role,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    request.log.error({ err: error }, "Failed to load account list");
    return reply.code(500).send({ error: "Could not load accounts." });
  }
  return { users: data };
};
