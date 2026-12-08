import { authenticate } from "../auth.js";

import type { FastifyReply, FastifyRequest } from "fastify";

export const getOrders = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user) return;
  const { data, error } = await user.db
    .from("delivery_orders")
    .select("id, pharmacy_id, driver_id, status, created_at, updated_at")
    .order("created_at", { ascending: false });
  if (error) {
    request.log.error({ err: error }, "Failed to list delivery orders");
    return reply.code(500).send({ error: "Could not load delivery orders." });
  }
  if (data.length === 0) return { orders: [] };
  const { data: addresses, error: addressError } = await user.db
    .from("delivery_details")
    .select("delivery_order_id, medication_name, dosage, delivery_address")
    .in(
      "delivery_order_id",
      data.map((order) => order.id),
    );
  if (addressError) {
    request.log.error(
      { err: addressError },
      "Failed to load authorized delivery addresses",
    );
    return reply
      .code(500)
      .send({ error: "Could not load delivery addresses." });
  }
  const detailsByOrder = new Map(
    (addresses ?? []).map((row) => [row.delivery_order_id, row]),
  );
  const { data: links, error: linkError } = await user.db
    .from("delivery_prescriptions")
    .select("delivery_order_id, prescription_mapping_id")
    .in(
      "delivery_order_id",
      data.map((order) => order.id),
    );
  if (linkError) {
    request.log.error(
      { err: linkError },
      "Failed to load authorized prescription links",
    );
    return reply.code(500).send({ error: "Could not load delivery records." });
  }
  const mappingIds = (links ?? []).map((link) => link.prescription_mapping_id);
  const { data: mappings, error: mappingError } = mappingIds.length
    ? await user.db
        .from("prescription_mappings")
        .select("id, external_reference")
        .in("id", mappingIds)
    : { data: [], error: null };
  if (mappingError) {
    request.log.error(
      { err: mappingError },
      "Failed to load authorized prescription references",
    );
    return reply.code(500).send({ error: "Could not load delivery records." });
  }
  const mappingByOrder = new Map(
    (links ?? []).map((link) => [
      link.delivery_order_id,
      (mappings ?? []).find(
        (mapping) => mapping.id === link.prescription_mapping_id,
      )?.external_reference ?? null,
    ]),
  );
  return {
    orders: data.map((order) => ({
      ...order,
      ...(detailsByOrder.get(order.id) ?? {
        medication_name: null,
        dosage: null,
        delivery_address: null,
      }),
      prescription_reference: mappingByOrder.get(order.id) ?? null,
    })),
  };
};
