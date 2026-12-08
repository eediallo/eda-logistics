import type { FastifyReply, FastifyRequest } from "fastify";
import { authenticate, requireRole } from "../auth.js";
import {
  medicationInput,
  medicationUpdateInput,
  prescriptionMappingInput,
} from "../schemas/medication.js";
import { z } from "zod";

export const getInventory = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const { data, error } = await user.db
    .from("medications")
    .select("id, name, dosage, stock_count, is_active, created_at")
    .order("name");
  if (error) {
    request.log.error({ err: error }, "Failed to load pharmacy inventory");
    return reply
      .code(500)
      .send({ error: "Could not load medication inventory." });
  }
  return { medications: data };
};

export const createMedication = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const parsed = medicationInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const { data, error } = await user.db
    .from("medications")
    .insert({
      pharmacy_id: user.id,
      name: parsed.data.name,
      dosage: parsed.data.dosage,
      stock_count: parsed.data.stockCount,
    })
    .select()
    .single();
  if (error) {
    request.log.error({ err: error }, "Failed to add pharmacy medication");
    return reply.code(500).send({ error: "Could not add the medication." });
  }
  return reply.code(201).send({ medication: data });
};

export const updateMedication = async (
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const parsed = medicationUpdateInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const updates = {
    ...(parsed.data.stockCount === undefined
      ? {}
      : { stock_count: parsed.data.stockCount }),
    ...(parsed.data.isActive === undefined
      ? {}
      : { is_active: parsed.data.isActive }),
  };
  const { data, error } = await user.db
    .from("medications")
    .update(updates)
    .eq("id", request.params.id)
    .select()
    .maybeSingle();
  if (error) {
    request.log.error({ err: error }, "Failed to update medication inventory");
    return reply
      .code(500)
      .send({ error: "Could not update medication inventory." });
  }
  if (!data) return reply.code(404).send({ error: "Medication not found." });
  return { medication: data };
};

export const getPrescriptions = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const { data, error } = await user.db
    .from("prescription_mappings")
    .select("id, medication_id, external_reference, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    request.log.error({ err: error }, "Failed to load prescription mappings");
    return reply
      .code(500)
      .send({ error: "Could not load prescription mappings." });
  }
  if (data.length === 0) return { prescriptions: [] };
  const { data: medications, error: medicationError } = await user.db
    .from("medications")
    .select("id, name, dosage, stock_count, is_active")
    .in(
      "id",
      data.map((mapping) => mapping.medication_id),
    );
  if (medicationError) {
    request.log.error(
      { err: medicationError },
      "Failed to load mapped medications",
    );
    return reply
      .code(500)
      .send({ error: "Could not load prescription details." });
  }
  const medicationById = new Map(
    (medications ?? []).map((medication) => [medication.id, medication]),
  );
  return {
    prescriptions: data.map((mapping) => ({
      ...mapping,
      medication: medicationById.get(mapping.medication_id),
    })),
  };
};

export const createPrescription = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  const user = await authenticate(request, reply);
  if (!user || !(await requireRole(user, ["pharmacy"], reply))) return;
  const parsed = prescriptionMappingInput.safeParse(request.body);
  if (!parsed.success)
    return reply.code(400).send({ error: z.treeifyError(parsed.error) });
  const { data, error } = await user.db
    .from("prescription_mappings")
    .insert({
      pharmacy_id: user.id,
      medication_id: parsed.data.medicationId,
      external_reference: parsed.data.externalReference,
    })
    .select()
    .single();
  if (error) {
    request.log.error({ err: error }, "Failed to add prescription mapping");
    return reply
      .code(500)
      .send({ error: "Could not add the prescription reference." });
  }
  return reply.code(201).send({ prescription: data });
};
