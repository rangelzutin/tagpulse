-- CreateTable: Configurable active financial accounts (no hardcoded domain names)
CREATE TABLE "financial_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'BANK',
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "financial_accounts_name_key" ON "financial_accounts"("name");
CREATE INDEX "financial_accounts_active_display_order_idx" ON "financial_accounts"("active", "display_order");

-- AlterTable: Link balance history records to configurable accounts (nullable for backwards compatibility)
ALTER TABLE "financial_account_balances" ADD COLUMN "account_id" UUID;
CREATE INDEX "financial_account_balances_account_id_reference_date_idx" ON "financial_account_balances"("account_id", "reference_date");

ALTER TABLE "financial_account_balances"
  ADD CONSTRAINT "financial_account_balances_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: Add fixed_cost_window_months (3 or 6, default 3) to cockpit settings
ALTER TABLE "financial_cockpit_settings" ADD COLUMN "fixed_cost_window_months" INTEGER NOT NULL DEFAULT 3;

-- Seed financial_accounts from existing balance history (preserves current active accounts dynamically)
INSERT INTO "financial_accounts" ("id", "name", "type", "display_order", "active", "created_at", "updated_at")
SELECT
    gen_random_uuid(),
    latest.name,
    latest.account_type,
    CASE LOWER(TRIM(latest.name))
        WHEN 'inter' THEN 1
        WHEN 'c6' THEN 2
        WHEN 'mercado livre' THEN 3
        WHEN 'yapay' THEN 4
        WHEN 'bradesco' THEN 5
        WHEN 'dinheiro' THEN 6
        ELSE 100
    END,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT ON (LOWER(TRIM("name")))
        "name",
        "account_type"
    FROM "financial_account_balances"
    ORDER BY LOWER(TRIM("name")), "reference_date" DESC, "created_at" DESC
) latest
ON CONFLICT ("name") DO NOTHING;

-- Backfill account_id on existing balance history rows
UPDATE "financial_account_balances" b
SET "account_id" = a."id"
FROM "financial_accounts" a
WHERE b."account_id" IS NULL
  AND LOWER(TRIM(b."name")) = LOWER(TRIM(a."name"));

-- Security Hardening (RLS + Revoke public grants when Supabase roles exist)
ALTER TABLE "financial_accounts" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE "financial_accounts" FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE "financial_accounts" FROM authenticated;
    END IF;
END $$;
