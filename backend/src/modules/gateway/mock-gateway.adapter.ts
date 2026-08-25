import { env } from "../../config/env.js";
import { reference } from "../../shared/http.js";
import type { CreatePaymentSessionInput, GatewayAdapter, PaymentSession } from "./gateway.adapter.js";

export class MockGatewayAdapter implements GatewayAdapter {
  async createPaymentSession(input: CreatePaymentSessionInput): Promise<PaymentSession> {
    const paymentSessionId = reference("PAY");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    return {
      paymentSessionId,
      checkoutUrl: `${env.WEB_APP_URL}/confirmacao/${input.merchantReference}?paymentSessionId=${paymentSessionId}`,
      status: "payment_session_created",
      expiresAt,
    };
  }

  async getPaymentStatus(paymentId: string) {
    return {
      id: paymentId,
      checkoutSessionId: paymentId,
      externalReference: "THB-PENDING",
      status: "PENDING",
      effectiveStatus: "PENDING",
      amount: 0,
      currency: "MZN" as const,
      provider: "mock",
      confirmedAt: null,
      manuallyAcceptedAt: null,
      manuallyRejectedAt: null,
      manualDecisionReason: null,
      customerEvidence: null,
    };
  }
}
