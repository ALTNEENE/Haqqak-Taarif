-- CreateEnum
CREATE TYPE "ViolationScope" AS ENUM ('VEHICLE', 'DRIVER_IN_PERSON');

-- CreateEnum
CREATE TYPE "ViolationStatus" AS ENUM ('UNPAID', 'UNDER_APPEAL', 'PAID', 'WAIVED');

-- CreateEnum
CREATE TYPE "ReceiptType" AS ENUM ('VIOLATION_TICKET', 'PAYMENT_RECEIPT', 'APPEAL_RECEIPT');

-- CreateEnum
CREATE TYPE "AuditSeverity" AS ENUM ('INFO', 'WARNING', 'SUSPICIOUS');

-- CreateEnum
CREATE TYPE "SudaPassSessionStatus" AS ENUM ('PENDING', 'VERIFIED', 'CANCELLED', 'EXPIRED');

-- DropForeignKey
ALTER TABLE "Appeal" DROP CONSTRAINT "Appeal_userId_fkey";

-- DropForeignKey
ALTER TABLE "Appeal" DROP CONSTRAINT "Appeal_violationId_fkey";

-- DropForeignKey
ALTER TABLE "Violation" DROP CONSTRAINT "Violation_userId_fkey";

-- DropForeignKey
ALTER TABLE "Violation" DROP CONSTRAINT "Violation_vehicleId_fkey";

-- DropIndex
DROP INDEX "Appeal_userId_key";

-- DropIndex
DROP INDEX "Appeal_violationId_key";

-- DropIndex
DROP INDEX "Payment_idompendty_key_key";

-- DropIndex
DROP INDEX "Payment_violationId_key";

-- DropIndex
DROP INDEX "Vehicle_userId_key";

-- DropIndex
DROP INDEX "Violation_name_createdAt_idx";

-- DropIndex
DROP INDEX "Violation_userId_key";

-- DropIndex
DROP INDEX "Violation_vehicleId_key";

-- AlterTable
ALTER TABLE "Appeal" ADD COLUMN     "adminResponse" TEXT,
ADD COLUMN     "referenceNumber" TEXT NOT NULL,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" UUID,
ALTER COLUMN "userId" SET NOT NULL,
ALTER COLUMN "violationId" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "Payment" DROP COLUMN "idompendty_key",
DROP COLUMN "rejection_reason",
ADD COLUMN     "batchId" UUID,
ADD COLUMN     "idempotencyKey" TEXT NOT NULL,
ADD COLUMN     "rejectionReason" TEXT,
ALTER COLUMN "amount" DROP DEFAULT,
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "badgeNumber" TEXT,
ADD COLUMN     "faceAuthEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "faceDescriptor" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "passkeyEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "totpSecret" TEXT,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "name" SET NOT NULL;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "model" TEXT,
ADD COLUMN     "sudaPassCitizenId" UUID,
ADD COLUMN     "year" INTEGER;

-- AlterTable
ALTER TABLE "Violation" DROP COLUMN "userId",
ADD COLUMN     "citizenId" UUID NOT NULL,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "officerId" UUID NOT NULL,
ADD COLUMN     "plateNumberSnapshot" TEXT,
ADD COLUMN     "referenceNumber" TEXT NOT NULL,
ADD COLUMN     "scope" "ViolationScope" NOT NULL,
ADD COLUMN     "status" "ViolationStatus" NOT NULL DEFAULT 'UNPAID',
ADD COLUMN     "violationTypeId" UUID NOT NULL,
ALTER COLUMN "name" SET NOT NULL,
ALTER COLUMN "vehicleId" DROP NOT NULL,
ALTER COLUMN "amount" DROP DEFAULT,
ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2);

-- CreateTable
CREATE TABLE "SudaPassCitizen" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nationalNumber" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "licenseNumber" TEXT,
    "address" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SudaPassCitizen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SudaPassSession" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "txToken" TEXT NOT NULL,
    "nationalNumber" TEXT NOT NULL,
    "status" "SudaPassSessionStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SudaPassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebAuthnCredential" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "credentialId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "transports" TEXT,
    "deviceName" TEXT,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebAuthnCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficerInvite" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "nationalNumber" TEXT NOT NULL,
    "badgeNumber" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "usedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficerInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ViolationType" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" "ViolationScope" NOT NULL,
    "fixedAmount" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ViolationType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentBatch" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "batchNumber" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "citizenId" UUID NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "channel" "ChannelType" NOT NULL DEFAULT 'BOK',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "receiptNumber" TEXT NOT NULL,
    "type" "ReceiptType" NOT NULL,
    "violationId" UUID NOT NULL,
    "paymentId" UUID,
    "appealId" UUID,
    "issuedById" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "signatureHash" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actorId" UUID,
    "actorRole" "Role",
    "actorName" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "severity" "AuditSeverity" NOT NULL DEFAULT 'INFO',
    "details" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SudaPassCitizen_nationalNumber_key" ON "SudaPassCitizen"("nationalNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SudaPassCitizen_phone_key" ON "SudaPassCitizen"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "SudaPassCitizen_licenseNumber_key" ON "SudaPassCitizen"("licenseNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SudaPassSession_txToken_key" ON "SudaPassSession"("txToken");

-- CreateIndex
CREATE INDEX "SudaPassSession_nationalNumber_status_idx" ON "SudaPassSession"("nationalNumber", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WebAuthnCredential_credentialId_key" ON "WebAuthnCredential"("credentialId");

-- CreateIndex
CREATE INDEX "WebAuthnCredential_userId_idx" ON "WebAuthnCredential"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OfficerInvite_code_key" ON "OfficerInvite"("code");

-- CreateIndex
CREATE UNIQUE INDEX "OfficerInvite_badgeNumber_key" ON "OfficerInvite"("badgeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ViolationType_code_key" ON "ViolationType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentBatch_batchNumber_key" ON "PaymentBatch"("batchNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentBatch_idempotencyKey_key" ON "PaymentBatch"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PaymentBatch_citizenId_createdAt_idx" ON "PaymentBatch"("citizenId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_receiptNumber_key" ON "Receipt"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_paymentId_key" ON "Receipt"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_appealId_key" ON "Receipt"("appealId");

-- CreateIndex
CREATE INDEX "Receipt_receiptNumber_idx" ON "Receipt"("receiptNumber");

-- CreateIndex
CREATE INDEX "Receipt_violationId_idx" ON "Receipt"("violationId");

-- CreateIndex
CREATE INDEX "AuditLog_severity_createdAt_idx" ON "AuditLog"("severity", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Appeal_referenceNumber_key" ON "Appeal"("referenceNumber");

-- CreateIndex
CREATE INDEX "Appeal_userId_status_idx" ON "Appeal"("userId", "status");

-- CreateIndex
CREATE INDEX "Appeal_violationId_idx" ON "Appeal"("violationId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Payment_violationId_status_idx" ON "Payment"("violationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "User_badgeNumber_key" ON "User"("badgeNumber");

-- CreateIndex
CREATE INDEX "Vehicle_userId_idx" ON "Vehicle"("userId");

-- CreateIndex
CREATE INDEX "Vehicle_sudaPassCitizenId_idx" ON "Vehicle"("sudaPassCitizenId");

-- CreateIndex
CREATE UNIQUE INDEX "Violation_referenceNumber_key" ON "Violation"("referenceNumber");

-- CreateIndex
CREATE INDEX "Violation_referenceNumber_idx" ON "Violation"("referenceNumber");

-- CreateIndex
CREATE INDEX "Violation_citizenId_status_idx" ON "Violation"("citizenId", "status");

-- CreateIndex
CREATE INDEX "Violation_officerId_createdAt_idx" ON "Violation"("officerId", "createdAt");

-- AddForeignKey
ALTER TABLE "WebAuthnCredential" ADD CONSTRAINT "WebAuthnCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficerInvite" ADD CONSTRAINT "OfficerInvite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_sudaPassCitizenId_fkey" FOREIGN KEY ("sudaPassCitizenId") REFERENCES "SudaPassCitizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Violation" ADD CONSTRAINT "Violation_violationTypeId_fkey" FOREIGN KEY ("violationTypeId") REFERENCES "ViolationType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Violation" ADD CONSTRAINT "Violation_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Violation" ADD CONSTRAINT "Violation_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Violation" ADD CONSTRAINT "Violation_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentBatch" ADD CONSTRAINT "PaymentBatch_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "PaymentBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_violationId_fkey" FOREIGN KEY ("violationId") REFERENCES "Violation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_violationId_fkey" FOREIGN KEY ("violationId") REFERENCES "Violation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_appealId_fkey" FOREIGN KEY ("appealId") REFERENCES "Appeal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

