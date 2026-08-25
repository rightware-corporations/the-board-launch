import {
  CreatePaymentSessionInput,
  GatewayAdapter,
  GatewayPaymentSnapshot,
  PaymentSession,
} from "./gateway.adapter.js";

type VeroxGatewayAdapterOptions = {
  baseUrl: string;
  apiKey: string;
  requireHttpsRedirects?: boolean;
  timeoutMs?: number;
};

type VeroxCheckoutSessionResponse = {
  id: string;
  paymentId: string;
  externalReference: string;
  status: string;
  paymentStatus: string;
  amount: number;
  currency: "MZN";
  description?: string;
  checkoutUrl: string;
  expiresAt: string;
};

const VEROX_PAYMENT_STATUSES = new Set([
  "PENDING",
  "VERIFYING",
  "CONFIRMED",
  "REVIEW_REQUIRED",
  "FAILED",
  "EXPIRED",
]);

const VEROX_EFFECTIVE_STATUSES = new Set([
  ...VEROX_PAYMENT_STATUSES,
  "MANUALLY_ACCEPTED",
  "MANUALLY_REJECTED",
]);

const DEFAULT_TIMEOUT_MS = 15_000;

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("VEROX returned an invalid response body.");
  }
  return value as Record<string, unknown>;
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`VEROX response is missing a valid ${key}.`);
  }
  return value;
}

function parseAmount(value: unknown): number {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error("VEROX response is missing a valid amount.");
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("VEROX returned an invalid amount.");
  }
  return amount;
}

function nullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  if (!(key in record)) {
    return null;
  }

  const value = record[key];

  if (value === null) {
    return null;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`VEROX response contains an invalid ${key}.`);
  }

  return value;
}

function parseVeroxStatus(
  value: unknown,
  key: "status" | "effective_status",
  allowed: Set<string>,
): string {
  if (typeof value !== "string" || !allowed.has(value)) {
    throw new Error(`VEROX response contains an invalid ${key}.`);
  }

  return value;
}

function parseVeroxTimestamp(
  value: string | null,
  key: string,
): string | null {
  if (value === null) {
    return null;
  }

  const timestamp = new Date(value);

  if (Number.isNaN(timestamp.getTime())) {
    throw new Error(`VEROX response contains an invalid ${key}.`);
  }

  return timestamp.toISOString();
}

export function parseVeroxPaymentResponse(
  value: unknown,
): GatewayPaymentSnapshot {
  const record = asRecord(value);
  const currency = requiredString(record, "currency");
  const confirmedAt = nullableString(record, "confirmed_at");
  const manuallyAcceptedAt = nullableString(record, "manually_accepted_at");
  const manuallyRejectedAt = nullableString(record, "manually_rejected_at");
  const manualDecisionReason = nullableString(record, "manual_decision_reason");

  if (currency !== "MZN") {
    throw new Error(`VEROX returned unsupported currency "${currency}".`);
  }

  return {
    id: requiredString(record, "id"),
    checkoutSessionId: requiredString(record, "checkout_session_id"),
    externalReference: requiredString(record, "external_reference"),
    status: parseVeroxStatus(record.status, "status", VEROX_PAYMENT_STATUSES),
    effectiveStatus: parseVeroxStatus(
      record.effective_status,
      "effective_status",
      VEROX_EFFECTIVE_STATUSES,
    ),
    amount: parseAmount(record.amount),
    currency: "MZN",
    provider: nullableString(record, "provider"),
    confirmedAt: parseVeroxTimestamp(confirmedAt, "confirmed_at"),
    manuallyAcceptedAt: parseVeroxTimestamp(
      manuallyAcceptedAt,
      "manually_accepted_at",
    ),
    manuallyRejectedAt: parseVeroxTimestamp(
      manuallyRejectedAt,
      "manually_rejected_at",
    ),
    manualDecisionReason,
    customerEvidence: record.customer_evidence ?? null,
  };
}

function assertAbsoluteUrl(value: string, field: string, requireHttps: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${field} must be an absolute URL.`);
  }
  if (requireHttps && parsed.protocol !== "https:") {
    throw new Error(`${field} must use HTTPS in production.`);
  }
  return parsed;
}

function validateCreateInput(
  input: CreatePaymentSessionInput,
  requireHttpsRedirects: boolean,
) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("VEROX amount must be greater than zero.");
  }
  if (Math.round(input.amount * 100) !== input.amount * 100) {
    throw new Error("VEROX amount supports at most 2 decimal places.");
  }
  if (input.currency !== "MZN") {
    throw new Error("VEROX currently supports MZN only.");
  }
  if (input.merchantReference.length > 160) {
    throw new Error("VEROX external_reference exceeds 160 characters.");
  }
  if (input.description.length > 255) {
    throw new Error("VEROX description exceeds 255 characters.");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("VEROX Idempotency-Key is required.");
  }

  assertAbsoluteUrl(input.successUrl, "VEROX success_url", requireHttpsRedirects);
  assertAbsoluteUrl(input.cancelUrl, "VEROX cancel_url", requireHttpsRedirects);
}

function parseCheckoutSessionResponse(
  value: unknown,
  expected: CreatePaymentSessionInput,
  requireHttpsRedirects: boolean,
): VeroxCheckoutSessionResponse {
  const record = asRecord(value);
  const id = requiredString(record, "id");
  const paymentId = requiredString(record, "payment_id");
  const externalReference = requiredString(record, "external_reference");
  const status = requiredString(record, "status");
  const paymentStatus = requiredString(record, "payment_status");
  const currency = requiredString(record, "currency");
  const checkoutUrl = requiredString(record, "checkout_url");
  const expiresAt = requiredString(record, "expires_at");
  const amount = parseAmount(record.amount);

  if (!id.startsWith("cs_") || !paymentId.startsWith("pay_")) {
    throw new Error("VEROX returned invalid payment or checkout identifiers.");
  }

  if (currency !== "MZN") {
    throw new Error(`VEROX returned unsupported currency "${currency}".`);
  }
  if (externalReference !== expected.merchantReference) {
    throw new Error(
      "VEROX external_reference does not match the Reservation reference.",
    );
  }
  if (amount !== expected.amount) {
    throw new Error("VEROX amount does not match the Reservation amount.");
  }
  if (currency !== expected.currency) {
    throw new Error("VEROX currency does not match the Reservation currency.");
  }

  assertAbsoluteUrl(checkoutUrl, "VEROX checkout_url", requireHttpsRedirects);

  const expiration = new Date(expiresAt);
  if (Number.isNaN(expiration.getTime())) {
    throw new Error("VEROX returned an invalid expires_at.");
  }

  return {
    id,
    paymentId,
    externalReference,
    status,
    paymentStatus,
    amount,
    currency: "MZN",
    description:
      typeof record.description === "string" ? record.description : undefined,
    checkoutUrl,
    expiresAt: expiration.toISOString(),
  };
}

async function readErrorBody(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 500);
  } catch {
    return "";
  }
}

export class VeroxGatewayAdapter implements GatewayAdapter {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly requireHttpsRedirects: boolean;
  private readonly timeoutMs: number;

  constructor(options: VeroxGatewayAdapterOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.apiKey = options.apiKey;
    this.requireHttpsRedirects = options.requireHttpsRedirects ?? false;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async createPaymentSession(
    input: CreatePaymentSessionInput,
  ): Promise<PaymentSession> {
    validateCreateInput(input, this.requireHttpsRedirects);

    const response = await fetch(`${this.baseUrl}/v1/checkout/sessions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "idempotency-key": input.idempotencyKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        amount: input.amount,
        currency: input.currency,
        external_reference: input.merchantReference,
        description: input.description,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status !== 201) {
      const body = await readErrorBody(response);
      const suffix = body ? `: ${body}` : "";
      throw new Error(
        `VEROX checkout session creation failed with HTTP ${response.status}${suffix}`,
      );
    }

    let responseBody: unknown;
    try {
      responseBody = await response.json();
    } catch {
      throw new Error("VEROX returned HTTP 201 with an invalid JSON body.");
    }

    const session = parseCheckoutSessionResponse(
      responseBody,
      input,
      this.requireHttpsRedirects,
    );

    return {
      paymentSessionId: session.id,
      gatewayReference: session.paymentId,
      checkoutUrl: session.checkoutUrl,
      status: "payment_session_created",
      expiresAt: session.expiresAt,
    };
  }

  async getPaymentStatus(
    paymentId: string,
  ): Promise<GatewayPaymentSnapshot> {
    const normalizedPaymentId = paymentId.trim();

    if (!normalizedPaymentId) {
      throw new Error("VEROX payment ID is required.");
    }

    const response = await fetch(
      `${this.baseUrl}/v1/payments/${encodeURIComponent(
        normalizedPaymentId,
      )}`,
      {
        method: "GET",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      },
    );

    if (response.status !== 200) {
      const body = await readErrorBody(response);
      const suffix = body ? `: ${body}` : "";
      throw new Error(
        `VEROX payment retrieval failed with HTTP ${response.status}${suffix}`,
      );
    }

    let responseBody: unknown;

    try {
      responseBody = await response.json();
    } catch {
      throw new Error("VEROX returned HTTP 200 with an invalid JSON body.");
    }

    return parseVeroxPaymentResponse(responseBody);
  }
}
