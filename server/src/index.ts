import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import path from "node:path";
import { env } from "./env.js";
import { getOrders } from "./controllers/getOrders.js";
import { getAdminUsers } from "./controllers/getUsers.js";
import { updateUserRole } from "./controllers/updateUserRole.js";
import {
  createMedication,
  createPrescription,
  getInventory,
  getPrescriptions,
  updateMedication,
} from "./controllers/inventory.js";
import {
  acceptOrder,
  completeOrder,
  createOrder,
  markOrderReady,
  pickUpOrder,
  recordOrderLocation,
} from "./controllers/orderActions.js";
import { getAnalytics } from "./controllers/getAnalytics.js";
import { dispatchAssistant } from "./controllers/dispatchAssistant.js";

const app = Fastify({ logger: true });
await app.register(fastifyStatic, {
  root: path.join(process.cwd(), "dist"),
  prefix: "/",
  wildcard: false,
});

app.addHook("onRequest", async (request, reply) => {
  const origin = request.headers.origin;
  if (origin === env.WEB_ORIGIN) {
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Vary", "Origin");
    reply.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
    reply.header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
  }
  if (request.method === "OPTIONS") return reply.code(204).send();
});

app.get("/health", async () => ({ status: "ok" }));
app.get("/api/admin/users", getAdminUsers);
app.patch<{ Params: { id: string } }>(
  "/api/admin/users/:id/role",
  updateUserRole,
);
app.get("/api/orders", getOrders);
app.get("/api/inventory", getInventory);
app.post("/api/inventory", createMedication);
app.patch<{ Params: { id: string } }>("/api/inventory/:id", updateMedication);
app.get("/api/prescriptions", getPrescriptions);
app.post("/api/prescriptions", createPrescription);
app.post("/api/orders", createOrder);
app.post<{ Params: { id: string } }>("/api/orders/:id/ready", markOrderReady);
app.post<{ Params: { id: string } }>("/api/orders/:id/accept", acceptOrder);
app.post<{ Params: { id: string } }>("/api/orders/:id/pickup", pickUpOrder);
app.post<{ Params: { id: string } }>("/api/orders/:id/complete", completeOrder);
app.post<{ Params: { id: string } }>(
  "/api/orders/:id/location",
  recordOrderLocation,
);
app.get("/api/analytics", getAnalytics);
app.post("/api/assistant/dispatch", dispatchAssistant);

app.setNotFoundHandler((request, reply) => {
  if (request.method === "GET" && !request.url.startsWith("/api/")) {
    return reply.sendFile("index.html");
  }
  return reply.code(404).send({ error: "Not found." });
});

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, "Unhandled request error");
  const errorStatusCode =
    error instanceof Error && "statusCode" in error
      ? error.statusCode
      : undefined;
  const statusCode =
    typeof errorStatusCode === "number" &&
    errorStatusCode >= 400 &&
    errorStatusCode < 500
      ? errorStatusCode
      : 500;
  const message =
    statusCode < 500 && error instanceof Error
      ? error.message
      : "An unexpected server error occurred.";
  return reply.code(statusCode).send({ error: message });
});

await app.listen({ host: "0.0.0.0", port: env.PORT });
