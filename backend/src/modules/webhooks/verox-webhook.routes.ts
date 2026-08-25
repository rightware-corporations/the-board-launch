import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import { fail, ok } from "../../shared/http.js";
import {
  reconcileVeroxPayment,
  VeroxReconciliationError,
} from "../gateway/verox-reconciliation.js";

const VEROX_SIGNATURE_TOLERANCE_SECONDS = 300;

const eventTypeSchema = z.enum([
  "payment.confirmed",
  "payment.manually_accepted",
  "payment.manually_rejected",
]);

const webhookPayloadSchema = z.object({
  data: z
    .object({
      payment_id: z.string().trim().min(1),
    })
    .passthrough(),
}).passthrough();

type RawBodyRequest = FastifyRequest & {
  rawBody?: string;
};

function parseSignature(header: string | undefined) {
  if (!header) return null;

  const match = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(header.trim());
  if (!match) return null;

  const timestamp = Number(match[1]);
  if (!Number.isSafeInteger(timestamp)) return null;

  return {
    timestamp,
    signature: match[2],
  };
}

function verifySignature(
  rawBody: string,
  header: string | undefined,
) {
  const parsed = parseSignature(header);
  if (!parsed || !env.VEROX_WEBHOOK_SIGNING_SECRET) return false;

  const age = Math.abs(Date.now() / 1000 - parsed.timestamp);
  if (age > VEROX_SIGNATURE_TOLERANCE_SECONDS) return false;

  const signedInput = `${parsed.timestamp}.${rawBody}`;
  const expected = createHmac(
    "sha256",
    env.VEROX_WEBHOOK_SIGNING_SECRET,
  )
    .update(signedInput)
    .digest("hex");

  const left = Buffer.from(parsed.signature, "hex");
  const right = Buffer.from(expected, "hex");

  return left.length === right.length && timingSafeEqual(left, right);
}

function rawBodyOf(request: FastifyRequest) {
  return (request as RawBodyRequest).rawBody;
}

export async function veroxWebhookRoutes(app: FastifyInstance) {
  app.post("/api/webhooks/verox", async (request, reply) => {
    const rawBody = rawBodyOf(request);
    const eventId = request.headers["verox-event-id"]?.toString();
    const eventTypeHeader = request.headers["verox-event-type"]?.toString();
    const deliveryId = request.headers["verox-delivery-id"]?.toString();
    const signature = request.headers["verox-signature"]?.toString();

    if (!rawBody) {
      return fail(reply, "Corpo original do webhook indisponível.", 400, "missing_raw_body");
    }

    if (!eventId || !deliveryId || !eventTypeHeader) {
      return fail(reply, "Headers VEROX obrigatórios ausentes.", 400, "invalid_verox_headers");
    }

    if (!verifySignature(rawBody, signature)) {
      return fail(reply, "Assinatura VEROX inválida ou expirada.", 401, "invalid_verox_signature");
    }

    const eventType = eventTypeSchema.safeParse(eventTypeHeader);
    if (!eventType.success) {
      return fail(reply, "Tipo de evento VEROX não suportado.", 400, "unsupported_verox_event");
    }

    const payload = webhookPayloadSchema.safeParse(request.body);
    if (!payload.success) {
      return fail(reply, "Payload VEROX inválido.", 400, "invalid_verox_payload");
    }

    const paymentId = payload.data.data.payment_id;
    const existing = await prisma.webhookEvent.findUnique({
      where: { eventId },
    });

    if (existing?.processed) {
      return ok(reply, { duplicated: true });
    }

    const localPayment = await prisma.payment.findFirst({
      where: {
        gateway: "verox",
        gatewayReference: paymentId,
      },
      select: {
        reservation: {
          select: { reference: true },
        },
      },
    });

    const persistedPayload = {
      eventType: eventType.data,
      deliveryId,
      payload: payload.data,
    } as Prisma.InputJsonValue;

    await prisma.webhookEvent.upsert({
      where: { eventId },
      update: {
        payload: persistedPayload,
        signatureValid: true,
        reference: localPayment?.reservation.reference,
      },
      create: {
        provider: "verox",
        eventId,
        reference: localPayment?.reservation.reference,
        payload: persistedPayload,
        signatureValid: true,
      },
    });

    if (!localPayment) {
      return fail(reply, "Pagamento VEROX não encontrado.", 404, "payment_not_found");
    }

    try {
      const result = await reconcileVeroxPayment(paymentId);

      await prisma.webhookEvent.update({
        where: { eventId },
        data: {
          processed: true,
          processedAt: new Date(),
        },
      });

      return ok(reply, {
        processed: true,
        eventType: eventType.data,
        payment: result,
      });
    } catch (error) {
      if (error instanceof VeroxReconciliationError) {
        return fail(reply, error.message, error.statusCode, error.code);
      }

      request.log.error({ err: error, eventId }, "verox_webhook_processing_failed");
      return fail(reply, "Não foi possível processar o webhook VEROX.", 503, "verox_reconciliation_unavailable");
    }
  });
}
