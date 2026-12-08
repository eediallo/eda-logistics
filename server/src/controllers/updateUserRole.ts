import { z } from "zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { authenticate, requireRole } from "../auth.js";
import { appRoleInput } from "../schemas/role.js";

export const updateUserRole = async (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["admin"], reply))) return;
  const parsed = z.object({ role: appRoleInput }).safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const { error } = await user.db.rpc("assign_app_role", {
    p_user_id: request.params.id,
    p_role: parsed.data.role,
  });
  if (error) {
    if (error.code === "P0002")
      return reply.code(404).send({ error: "Account not found." });
    request.log.error({ err: error }, "Failed to assign account role");
    return reply.code(500).send({ error: "Could not assign the role." });
  }
  return { status: "updated" };
};
