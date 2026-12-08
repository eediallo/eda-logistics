import type { FastifyReply, FastifyRequest } from "fastify";
import { authenticate, requireRole } from "../auth.js";
import { orderInput } from "../schemas/order.js";
import { locationInput } from "../schemas/location.js";
import { z } from "zod";

export const createOrder = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const parsed = orderInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const { data, error } = await user.db.rpc("create_delivery_order", {
    p_prescription_mapping_id: parsed.data.prescriptionMappingId,
    p_delivery_address: parsed.data.deliveryAddress,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "P0002") {
      return reply.code(409).send({
        error:
          "That prescription mapping is unavailable or its medication is out of stock.",
      });
    }
    request.log.error({ err: error }, "Failed to create delivery order");
    return reply
      .code(500)
      .send({ error: "Could not create the delivery order." });
  }
  return reply.code(201).send({ order: data });
};

export const markOrderReady = async (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const { data, error } = await user.db
    .from("delivery_orders")
    .update({ status: "ready" })
    .eq("id", request.params.id)
    .eq("status", "pending")
    .select()
    .maybeSingle();
  if (error) {
    request.log.error({ err: error }, "Failed to mark delivery order ready");
    return reply
      .code(500)
      .send({ error: "Could not update the delivery order." });
  }
  if (!data)
    return reply
      .code(404)
      .send({ error: "Order not found or no longer pending." });
  return { order: data };
};

export const acceptOrder = async (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["driver"], reply))) return;
  const { data, error } = await user.db.rpc("accept_delivery_order", {
    p_delivery_order_id: request.params.id,
  });
  if (error) {
    if (error.code === "P0002")
      return reply
        .code(409)
        .send({ error: "This order is no longer available." });
    request.log.error({ err: error }, "Failed to accept delivery order");
    return reply
      .code(500)
      .send({ error: "Could not accept the delivery order." });
  }
  return { order: data };
};

async function advanceOrder(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
  oldStatus: "ready" | "picked_up",
  newStatus: "picked_up" | "delivered",
) {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["driver"], reply))) return;
  const { data, error } = await user.db
    .from("delivery_orders")
    .update({ status: newStatus })
    .eq("id", request.params.id)
    .eq("status", oldStatus)
    .select()
    .maybeSingle();
  if (error) {
    request.log.error({ err: error }, "Failed to advance delivery order");
    return reply
      .code(500)
      .send({ error: "Could not update the delivery order." });
  }
  if (!data)
    return reply
      .code(404)
      .send({ error: "Order not found or not in the expected status." });
  return { order: data };
}

export const pickUpOrder = (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => advanceOrder(request, reply, "ready", "picked_up");

export const completeOrder = (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => advanceOrder(request, reply, "picked_up", "delivered");

export const recordOrderLocation = async (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["driver"], reply))) return;
  const parsed = locationInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const { data: order, error: orderError } = await user.db
    .from("delivery_orders")
    .select("id,status")
    .eq("id", request.params.id)
    .maybeSingle();
  if (orderError || !order)
    return reply.code(404).send({ error: "Assigned order not found." });
  const { error } = await user.db.from("driver_progress").insert({
    delivery_order_id: request.params.id,
    driver_id: user.id,
    current_lat: parsed.data.latitude,
    current_lng: parsed.data.longitude,
    status: order.status,
  });
  if (error) {
    request.log.error({ err: error }, "Failed to record driver location");
    return reply
      .code(500)
      .send({ error: "Could not record the location update." });
  }
  return reply.code(201).send({ status: "recorded" });
};
