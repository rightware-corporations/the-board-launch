export type GatewayCustomer = {
  name: string;
  email: string;
  phone: string;
};

export type CreatePaymentSessionInput = {
  merchantReference: string;
  amount: number;
  currency: "MZN";
  description: string;
  customer: GatewayCustomer;
  metadata: Record<string, string | number | boolean>;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
};

export type PaymentSession = {
  paymentSessionId: string;
  gatewayReference?: string;
  checkoutUrl: string;
  status: "payment_session_created" | "payment_pending";
  expiresAt: string;
};

export type GatewayPaymentSnapshot = {
  id: string;
  checkoutSessionId: string;
  externalReference: string;
  status: string;
  effectiveStatus: string;
  amount: number;
  currency: "MZN";
  provider: string | null;
  confirmedAt: string | null;
  manuallyAcceptedAt: string | null;
  manuallyRejectedAt: string | null;
  manualDecisionReason: string | null;
  customerEvidence: unknown;
};

export interface GatewayAdapter {
  createPaymentSession(input: CreatePaymentSessionInput): Promise<PaymentSession>;
  getPaymentStatus(paymentId: string): Promise<GatewayPaymentSnapshot>;
}
