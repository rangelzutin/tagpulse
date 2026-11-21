-- CreateTable
CREATE TABLE "financial_account_balances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "account_type" TEXT NOT NULL DEFAULT 'CHECKING',
    "balance" DECIMAL(14,2) NOT NULL,
    "reference_date" DATE NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_account_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_receivables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "description" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "amount" DECIMAL(14,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "confidence" TEXT NOT NULL DEFAULT 'EXPECTED',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_receivables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_payables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "amount" DECIMAL(14,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "confidence" TEXT NOT NULL DEFAULT 'EXPECTED',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manual_payables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_cockpit_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "minimum_reserve" DECIMAL(14,2) NOT NULL DEFAULT 50000.00,
    "projection_horizon_months" INTEGER NOT NULL DEFAULT 6,
    "default_fixed_cost_estimate" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_cockpit_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "financial_account_balances_name_reference_date_idx" ON "financial_account_balances"("name", "reference_date");

-- CreateIndex
CREATE INDEX "manual_receivables_due_date_status_idx" ON "manual_receivables"("due_date", "status");

-- CreateIndex
CREATE INDEX "manual_payables_due_date_status_idx" ON "manual_payables"("due_date", "status");

-- Security Hardening (RLS + Revoke public grants)
ALTER TABLE "financial_account_balances" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "financial_account_balances" FROM anon, authenticated;

ALTER TABLE "manual_receivables" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "manual_receivables" FROM anon, authenticated;

ALTER TABLE "manual_payables" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "manual_payables" FROM anon, authenticated;

ALTER TABLE "financial_cockpit_settings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "financial_cockpit_settings" FROM anon, authenticated;
