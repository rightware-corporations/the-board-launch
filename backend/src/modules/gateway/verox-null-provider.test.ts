import assert from "node:assert/strict";
import test from "node:test";
import { parseVeroxPaymentResponse } from "./verox-gateway.adapter.js";

process.env.NODE_ENV = "test";
process.env.PORT = "4000";
process.env.API_BASE_URL = "http://localhost:4000";
process.env.WEB_APP_URL = "http://localhost:8080";
process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/the_board";
process.env.JWT_SECRET = "x".repeat(32);
process.env.ADMIN_OWNER_EMAIL = "owner@example.com";
process.env.ADMIN_OWNER_PASSWORD = "password123";
process.env.GATEWAY_PROVIDER = "mock";
process.env.GATEWAY_WEBHOOK_SECRET = "gateway-webhook-secret";

const {
  admissionStatusAfterPayment,
  localPaymentStatus,
  validateSnapshotAgainstLocalPayment,
} = await import("./verox-reconciliation.js");

const validResponse = {
  id: "pay_test",
  checkout_session_id: "cs_test",
  external_reference: "THB-TEST",
  status: "PENDING",
  effective_status: "MANUALLY_ACCEPTED",
  amount: 125000,
  currency: "MZN",
  provider: null,
  confirmed_at: null,
  manually_accepted_at: "2026-08-25T00:00:00.000Z",
  manually_rejected_at: null,
  manual_decision_reason: null,
  customer_evidence: { receipt: "present" },
};

const localPayment = {
  gatewayReference: "pay_test",
  paymentSessionId: "cs_test",
  amount: 125000,
  currency: "MZN",
  reservation: {
    reference: "THB-TEST",
    totalAmount: 125000,
    currency: "MZN",
  },
};

test("accepts provider=null for MANUALLY_ACCEPTED and maps to authorized local state", () => {
  const snapshot = parseVeroxPaymentResponse(validResponse);

  assert.equal(snapshot.provider, null);
  assert.doesNotThrow(() =>
    validateSnapshotAgainstLocalPayment(snapshot, localPayment),
  );
  assert.equal(localPaymentStatus(snapshot), "payment_confirmed");
  assert.equal(
    admissionStatusAfterPayment("admission_locked", "payment_confirmed"),
    "admission_available",
  );
});

test("preserves the existing valid provider-string behavior", () => {
  const snapshot = parseVeroxPaymentResponse({
    ...validResponse,
    provider: "verox",
  });

  assert.equal(snapshot.provider, "verox");
  assert.doesNotThrow(() =>
    validateSnapshotAgainstLocalPayment(snapshot, localPayment),
  );
});

const mismatchCases = [
  {
    field: "payment id",
    response: { id: "pay_other" },
    payment: {},
  },
  {
    field: "checkout session id",
    response: { checkout_session_id: "cs_other" },
    payment: {},
  },
  {
    field: "reference",
    response: { external_reference: "THB-OTHER" },
    payment: {},
  },
  {
    field: "amount",
    response: { amount: 125001 },
    payment: {},
  },
  {
    field: "currency",
    response: {},
    payment: {
      currency: "USD",
      reservation: {
        ...localPayment.reservation,
        currency: "USD",
      },
    },
  },
] as const;

for (const { field, response, payment } of mismatchCases) {
  test(`rejects mismatched ${field}`, () => {
    const snapshot = parseVeroxPaymentResponse({
      ...validResponse,
      ...response,
    });

    const mismatchedPayment = {
      ...localPayment,
      ...payment,
    };

    assert.throws(
      () => validateSnapshotAgainstLocalPayment(snapshot, mismatchedPayment),
      /não corresponde ao pagamento local/i,
    );
  });
}

for (const invalidProvider of [123, {}, [], true]) {
  test(`rejects invalid provider type ${JSON.stringify(invalidProvider)}`, () => {
    assert.throws(
      () =>
        parseVeroxPaymentResponse({
          ...validResponse,
          provider: invalidProvider,
        }),
      /invalid provider/i,
    );
  });
}
