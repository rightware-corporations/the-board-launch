import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { createGatewayAdapter } from "./index.js";
import type { GatewayPaymentSnapshot } from "./gateway.adapter.js";

const PROVIDER = "verox";

type LocalPaymentStatus =
  | "payment_pending"
  | "payment_processing"
  | "payment_confirmed"
  | "payment_failed"
  | "payment_cancelled"
  | "payment_rejected"
  | "payment_expired";

type LocalReservationStatus =
  | "payment_pending"
  | "payment_confirmed"
  | "payment_failed"
  | "payment_cancelled"
  | "payment_rejected"
  | "expired";

type LocalAdmissionStatus =
  | "admission_locked"
  | "admission_available"
  | "admission_submitted"
  | "admission_under_review"
  | "admission_approved"
  | "admission_rejected"
  | "credential_issued";

type ReconciliationResult = {
  paymentId: string;
  reservationReference: string;
  providerStatus: string;
  providerEffectiveStatus: string;
  paymentStatus: LocalPaymentStatus;
  admissionStatus: LocalAdmissionStatus;
  applied: boolean;
};

type ReconciliationErrorCode =
  | "payment_not_found"
  | "verox_unavailable"
  | "verox_invalid_snapshot"
  | "verox_identity_mismatch";

export class VeroxReconciliationError extends Error {
  readonly code: ReconciliationErrorCode;
  readonly statusCode: number;

  constructor(
    message: string,
    code: ReconciliationErrorCode,
    statusCode: number,
  ) {
    super(message);
    this.name = "VeroxReconciliationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function isFinanciallyAuthorized(snapshot: GatewayPaymentSnapshot) {
  return (
    snapshot.status === "CONFIRMED" ||
    snapshot.effectiveStatus === "MANUALLY_ACCEPTED"
  );
}

function assertSnapshotSemantics(snapshot: GatewayPaymentSnapshot) {
  if (
    snapshot.status === "CONFIRMED" &&
    snapshot.effectiveStatus !== "CONFIRMED"
  ) {
    throw new VeroxReconciliationError(
      "VEROX returned an inconsistent confirmed payment state.",
      "verox_invalid_snapshot",
      502,
    );
  }

  if (
    snapshot.effectiveStatus === "MANUALLY_REJECTED" &&
    snapshot.status === "CONFIRMED"
  ) {
    throw new VeroxReconciliationError(
      "VEROX returned an inconsistent manually rejected payment state.",
      "verox_invalid_snapshot",
      502,
    );
  }

  if (
    snapshot.effectiveStatus !== "MANUALLY_ACCEPTED" &&
    snapshot.effectiveStatus !== "MANUALLY_REJECTED" &&
    snapshot.effectiveStatus !== snapshot.status
  ) {
    throw new VeroxReconciliationError(
      "VEROX status and effective_status do not match their contract.",
      "verox_invalid_snapshot",
      502,
    );
  }
}

export function localPaymentStatus(
  snapshot: GatewayPaymentSnapshot,
): LocalPaymentStatus {
  if (isFinanciallyAuthorized(snapshot)) {
    return "payment_confirmed";
  }

  if (snapshot.effectiveStatus === "MANUALLY_REJECTED") {
    return "payment_rejected";
  }

  switch (snapshot.status) {
    case "PENDING":
      return "payment_pending";
    case "VERIFYING":
    case "REVIEW_REQUIRED":
      return "payment_processing";
    case "FAILED":
      return "payment_failed";
    case "EXPIRED":
      return "payment_expired";
    default:
      throw new VeroxReconciliationError(
        "VEROX returned an unsupported payment state.",
        "verox_invalid_snapshot",
        502,
      );
  }
}

function localReservationStatus(
  paymentStatus: LocalPaymentStatus,
): LocalReservationStatus {
  switch (paymentStatus) {
    case "payment_confirmed":
      return "payment_confirmed";
    case "payment_failed":
      return "payment_failed";
    case "payment_cancelled":
      return "payment_cancelled";
    case "payment_rejected":
      return "payment_rejected";
    case "payment_expired":
      return "expired";
    case "payment_processing":
    case "payment_pending":
      return "payment_pending";
  }
}

export function admissionStatusAfterPayment(
  currentStatus: LocalAdmissionStatus,
  paymentStatus: LocalPaymentStatus,
): LocalAdmissionStatus {
  if (currentStatus !== "admission_locked") {
    return currentStatus;
  }

  return paymentStatus === "payment_confirmed"
    ? "admission_available"
    : "admission_locked";
}

function providerStateRank(status: string) {
  switch (status) {
    case "PENDING":
      return 10;
    case "VERIFYING":
      return 20;
    case "REVIEW_REQUIRED":
      return 30;
    case "MANUALLY_REJECTED":
      return 40;
    case "FAILED":
    case "EXPIRED":
      return 50;
    case "MANUALLY_ACCEPTED":
      return 60;
    case "CONFIRMED":
      return 70;
    default:
      return -1;
  }
}

function shouldApplySnapshot(
  currentPayment: {
    status: string;
    providerStatus: string | null;
    providerEffectiveStatus: string | null;
  },
  snapshot: GatewayPaymentSnapshot,
) {
  const incomingEffective = snapshot.effectiveStatus;
  const currentEffective = currentPayment.providerEffectiveStatus;

  if (
    currentPayment.status === "payment_confirmed" &&
    !isFinanciallyAuthorized(snapshot)
  ) {
    return false;
  }

  if (
    ["payment_failed", "payment_cancelled", "payment_rejected", "payment_expired"].includes(
      currentPayment.status,
    ) &&
    !isFinanciallyAuthorized(snapshot)
  ) {
    return false;
  }

  if (!currentEffective) {
    return true;
  }

  if (
    currentEffective === "MANUALLY_REJECTED" &&
    incomingEffective !== "MANUALLY_ACCEPTED" &&
    incomingEffective !== "CONFIRMED"
  ) {
    return false;
  }

  return providerStateRank(incomingEffective) >= providerStateRank(currentEffective);
}

function financialTimestamp(snapshot: GatewayPaymentSnapshot) {
  if (snapshot.status === "CONFIRMED") {
    return snapshot.confirmedAt;
  }

  if (snapshot.effectiveStatus === "MANUALLY_ACCEPTED") {
    return snapshot.manuallyAcceptedAt;
  }

  return null;
}

async function findLocalPayment(paymentId: string) {
  const payment = await prisma.payment.findFirst({
    where: {
      gateway: PROVIDER,
      gatewayReference: paymentId,
    },
    include: {
      reservation: true,
    },
  });

  if (!payment) {
    throw new VeroxReconciliationError(
      "Pagamento VEROX não encontrado no THE BOARD.",
      "payment_not_found",
      404,
    );
  }

  return payment;
}

async function fetchSnapshot(paymentId: string) {
  try {
    return await createGatewayAdapter().getPaymentStatus(paymentId);
  } catch (error) {
    if (error instanceof VeroxReconciliationError) {
      throw error;
    }

    throw new VeroxReconciliationError(
      "Não foi possível consultar o pagamento VEROX.",
      "verox_unavailable",
      502,
    );
  }
}

export function validateSnapshotAgainstLocalPayment(
  snapshot: GatewayPaymentSnapshot,
  payment: {
    gatewayReference: string | null;
    paymentSessionId: string | null;
    amount: number;
    currency: string;
    reservation: {
      reference: string;
      totalAmount: number;
      currency: string;
    };
  },
) {
  if (
    (snapshot.provider !== null &&
      snapshot.provider.toLowerCase() !== PROVIDER) ||
    !snapshot.id.startsWith("pay_") ||
    !snapshot.checkoutSessionId.startsWith("cs_") ||
    snapshot.id !== payment.gatewayReference ||
    snapshot.checkoutSessionId !== payment.paymentSessionId ||
    snapshot.externalReference !== payment.reservation.reference ||
    snapshot.amount !== payment.amount ||
    snapshot.amount !== payment.reservation.totalAmount ||
    snapshot.currency !== payment.currency ||
    snapshot.currency !== payment.reservation.currency
  ) {
    throw new VeroxReconciliationError(
      "A resposta VEROX não corresponde ao pagamento local.",
      "verox_identity_mismatch",
      409,
    );
  }
}

async function applySnapshot(
  paymentId: string,
  snapshot: GatewayPaymentSnapshot,
): Promise<ReconciliationResult> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const currentPayment = await tx.payment.findUnique({
            where: { id: paymentId },
            include: {
              reservation: {
                include: {
                  payments: {
                    orderBy: { createdAt: "desc" },
                    select: { id: true },
                  },
                },
              },
            },
          });

          if (!currentPayment) {
            throw new VeroxReconciliationError(
              "Pagamento local não encontrado.",
              "payment_not_found",
              404,
            );
          }

          const paymentStatus = localPaymentStatus(snapshot);
          const apply = shouldApplySnapshot(
            currentPayment,
            snapshot,
          );

          if (!apply) {
            return {
              paymentId: currentPayment.id,
              reservationReference: currentPayment.reservation.reference,
              providerStatus:
                currentPayment.providerStatus ?? snapshot.status,
              providerEffectiveStatus:
                currentPayment.providerEffectiveStatus ??
                snapshot.effectiveStatus,
              paymentStatus: currentPayment.status as LocalPaymentStatus,
              admissionStatus:
                currentPayment.reservation.admissionStatus as LocalAdmissionStatus,
              applied: false,
            };
          }

          const isLatestPaymentAttempt =
            currentPayment.reservation.payments[0]?.id === currentPayment.id;
          const shouldUpdateReservation =
            isFinanciallyAuthorized(snapshot) ||
            (isLatestPaymentAttempt &&
              currentPayment.reservation.paymentStatus !== "payment_confirmed");
          const nextAdmissionStatus = admissionStatusAfterPayment(
            currentPayment.reservation.admissionStatus as LocalAdmissionStatus,
            paymentStatus,
          );
          const nextReservationStatus =
            currentPayment.reservation.status === "payment_confirmed" &&
            paymentStatus !== "payment_confirmed"
              ? currentPayment.reservation.status
              : localReservationStatus(paymentStatus);
          const paidAt = financialTimestamp(snapshot);

          await tx.payment.update({
            where: { id: currentPayment.id },
            data: {
              providerStatus: snapshot.status,
              providerEffectiveStatus: snapshot.effectiveStatus,
              status: paymentStatus,
              paidAt: paidAt ? new Date(paidAt) : currentPayment.paidAt,
            },
          });

          if (shouldUpdateReservation) {
            await tx.reservation.update({
              where: { id: currentPayment.reservationId },
              data: {
                paymentStatus,
                status: nextReservationStatus,
                admissionStatus: nextAdmissionStatus,
              },
            });
          }

          return {
            paymentId: currentPayment.id,
            reservationReference: currentPayment.reservation.reference,
            providerStatus: snapshot.status,
            providerEffectiveStatus: snapshot.effectiveStatus,
            paymentStatus,
            admissionStatus: shouldUpdateReservation
              ? nextAdmissionStatus
              : (currentPayment.reservation.admissionStatus as LocalAdmissionStatus),
            applied: true,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034" &&
        attempt === 0
      ) {
        continue;
      }

      throw error;
    }
  }

  throw new Error("Reconciliation transaction retry limit reached.");
}

export async function reconcileVeroxPayment(
  paymentId: string,
): Promise<ReconciliationResult> {
  const localPayment = await findLocalPayment(paymentId);
  const snapshot = await fetchSnapshot(paymentId);

  validateSnapshotAgainstLocalPayment(snapshot, localPayment);
  assertSnapshotSemantics(snapshot);

  return applySnapshot(localPayment.id, snapshot);
}
