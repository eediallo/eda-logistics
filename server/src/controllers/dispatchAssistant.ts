import { Runner, InMemorySessionService } from "@google/adk";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  createAdminAgent,
  createDispatcherAgent,
  createDriverAgent,
} from "../../../agent.js";
import { authenticate, requireRole } from "../auth.js";
import { assistantInput } from "../schemas/aiAssistant.js";
import { z } from "zod";

export const dispatchAssistant = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (
    !user ||
    !(await requireRole(user, ["pharmacy", "driver", "admin"], reply))
  )
    return;
  const parsed = assistantInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });

  const agent =
    user.role === "driver"
      ? createDriverAgent(user.db, user.id)
      : user.role === "admin"
        ? createAdminAgent(user.db)
        : createDispatcherAgent(user.db, user.id);
  const runner = new Runner({
    appName: "pharmacy-delivery",
    agent,
    sessionService: new InMemorySessionService(),
  });
  const events = [];
  for await (const event of runner.runEphemeral({
    userId: user.id,
    newMessage: { role: "user", parts: [{ text: parsed.data.message }] },
  })) {
    if (event.content?.parts)
      events.push(
        ...event.content.parts.flatMap((part) =>
          "text" in part && part.text ? [part.text] : [],
        ),
      );
  }
  return { answer: events.at(-1) ?? "I could not produce a response." };
};
