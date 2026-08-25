ALTER TYPE "ReservationStatus" ADD VALUE 'payment_rejected';
ALTER TYPE "PaymentStatus" ADD VALUE 'payment_rejected';

ALTER TABLE "Payment"
ADD COLUMN "providerStatus" TEXT,
ADD COLUMN "providerEffectiveStatus" TEXT;
