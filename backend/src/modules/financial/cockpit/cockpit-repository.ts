import type { PrismaClient } from "@prisma/client";
import type {
  CreateAccountBalanceInput,
  CreateFinancialAccountInput,
  CreateManualPayableInput,
  CreateManualReceivableInput,
  FinancialAccountBalanceDto,
  FinancialAccountDto,
  FinancialCockpitSettingsDto,
  FixedCostWindowMonths,
  ManualPayableDto,
  ManualReceivableDto,
  UpdateCockpitSettingsInput,
  UpdateFinancialAccountInput,
  UpdateManualPayableInput,
  UpdateManualReceivableInput,
} from "./cockpit-types.js";
import {
  CURRENT_OPERATIONAL_REGIME_START_MONTH,
  DRE_CATEGORY_DISPLAY_LABELS,
  FIXED_OPERATIONAL_DRE_CATEGORIES,
  type FlowItem,
  type HistoricalFixedCostInputItem,
} from "./cockpit-calculator.js";
import { classifyFinancialRecordForDre } from "../financial-dre-classifier.js";

export interface CockpitRepository {
  getAccounts?(includeInactive?: boolean): Promise<FinancialAccountDto[]>;
  createAccount?(input: CreateFinancialAccountInput): Promise<FinancialAccountDto>;
  updateAccount?(
    id: string,
    input: UpdateFinancialAccountInput,
  ): Promise<FinancialAccountDto>;

  getLatestAccountBalances(): Promise<FinancialAccountBalanceDto[]>;
  getAllAccountBalancesHistory(): Promise<FinancialAccountBalanceDto[]>;
  createAccountBalance(
    input: CreateAccountBalanceInput,
  ): Promise<FinancialAccountBalanceDto>;

  getManualReceivables(status?: string): Promise<ManualReceivableDto[]>;
  createManualReceivable(
    input: CreateManualReceivableInput,
  ): Promise<ManualReceivableDto>;
  updateManualReceivable(
    id: string,
    input: UpdateManualReceivableInput,
  ): Promise<ManualReceivableDto>;
  deleteManualReceivable(id: string): Promise<void>;

  getManualPayables(status?: string): Promise<ManualPayableDto[]>;
  createManualPayable(
    input: CreateManualPayableInput,
  ): Promise<ManualPayableDto>;
  updateManualPayable(
    id: string,
    input: UpdateManualPayableInput,
  ): Promise<ManualPayableDto>;
  deleteManualPayable(id: string): Promise<void>;

  getSettings(): Promise<FinancialCockpitSettingsDto>;
  updateSettings(
    input: UpdateCockpitSettingsInput,
  ): Promise<FinancialCockpitSettingsDto>;

  getAutomaticReceivables(endDate: string): Promise<FlowItem[]>;
  getAutomaticPayables(endDate: string): Promise<FlowItem[]>;
  getHistoricalFixedCostItems?(
    currentMonthKey: string,
  ): Promise<HistoricalFixedCostInputItem[]>;
}

function normalizeFixedWindow(val: number | null | undefined): FixedCostWindowMonths {
  return val === 6 ? 6 : 3;
}

function nextMonthStartUtc(monthKey: string): Date {
  const parts = monthKey.split("-").map(Number);
  const year = parts[0] ?? new Date().getUTCFullYear();
  const month = parts[1] ?? new Date().getUTCMonth() + 1;
  // month is 1-based; Date.UTC(year, month, 1) gives first day of next month
  return new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
}

export function createPrismaCockpitRepository(
  prisma: PrismaClient,
): CockpitRepository {
  async function loadBudgetPlanNameMap(): Promise<Map<string, string>> {
    try {
      const plans = await prisma.financialBudgetPlan.findMany({
        select: { sourceId: true, description: true },
      });
      return new Map(plans.map((p) => [p.sourceId, p.description]));
    } catch {
      return new Map();
    }
  }

  return {
    async getAccounts(includeInactive = false): Promise<FinancialAccountDto[]> {
      const rows = await prisma.financialAccount.findMany({
        ...(includeInactive ? {} : { where: { active: true } }),
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      });
      return rows.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        displayOrder: a.displayOrder,
        active: a.active,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      }));
    },

    async createAccount(
      input: CreateFinancialAccountInput,
    ): Promise<FinancialAccountDto> {
      const trimmedName = input.name.trim();
      let displayOrder = input.displayOrder;
      if (displayOrder === undefined) {
        const agg = await prisma.financialAccount.aggregate({
          _max: { displayOrder: true },
        });
        displayOrder = (agg._max.displayOrder ?? 0) + 1;
      }
      const created = await prisma.financialAccount.create({
        data: {
          name: trimmedName,
          type: input.type || "BANK",
          displayOrder,
          active: input.active ?? true,
        },
      });
      return {
        id: created.id,
        name: created.name,
        type: created.type,
        displayOrder: created.displayOrder,
        active: created.active,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async updateAccount(
      id: string,
      input: UpdateFinancialAccountInput,
    ): Promise<FinancialAccountDto> {
      const dataToUpdate: Record<string, unknown> = {};
      if (input.name !== undefined) dataToUpdate.name = input.name.trim();
      if (input.type !== undefined) dataToUpdate.type = input.type;
      if (input.displayOrder !== undefined) dataToUpdate.displayOrder = input.displayOrder;
      if (input.active !== undefined) dataToUpdate.active = input.active;

      const updated = await prisma.financialAccount.update({
        where: { id },
        data: dataToUpdate,
      });
      return {
        id: updated.id,
        name: updated.name,
        type: updated.type,
        displayOrder: updated.displayOrder,
        active: updated.active,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async getLatestAccountBalances(): Promise<FinancialAccountBalanceDto[]> {
      const [accounts, allBalances] = await Promise.all([
        prisma.financialAccount.findMany({
          where: { active: true },
          orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        }),
        prisma.financialAccountBalance.findMany({
          orderBy: [{ referenceDate: "desc" }, { createdAt: "desc" }],
        }),
      ]);

      // When configurable active accounts exist, drive Overview order & visibility from FinancialAccount
      if (accounts.length > 0) {
        const latestByAccountId = new Map<string, (typeof allBalances)[number]>();
        const latestByNormName = new Map<string, (typeof allBalances)[number]>();

        for (const b of allBalances) {
          if (b.accountId && !latestByAccountId.has(b.accountId)) {
            latestByAccountId.set(b.accountId, b);
          }
          const normName = b.name.trim().toLowerCase();
          if (!latestByNormName.has(normName)) {
            latestByNormName.set(normName, b);
          }
        }

        const todayStr = new Date().toISOString().slice(0, 10);
        return accounts.map((acc) => {
          const match =
            latestByAccountId.get(acc.id) ??
            latestByNormName.get(acc.name.trim().toLowerCase());

          if (match) {
            return {
              id: match.id,
              accountId: acc.id,
              name: acc.name,
              accountType: acc.type,
              displayOrder: acc.displayOrder,
              active: acc.active,
              balance: Number(match.balance),
              referenceDate: match.referenceDate.toISOString().slice(0, 10),
              notes: match.notes,
              createdAt: match.createdAt.toISOString(),
              updatedAt: match.updatedAt.toISOString(),
            };
          }

          return {
            id: acc.id,
            accountId: acc.id,
            name: acc.name,
            accountType: acc.type,
            displayOrder: acc.displayOrder,
            active: acc.active,
            balance: 0,
            referenceDate: todayStr,
            notes: null,
            createdAt: acc.createdAt.toISOString(),
            updatedAt: acc.updatedAt.toISOString(),
          };
        });
      }

      // Fallback when financial_accounts table has no rows yet
      const seen = new Set<string>();
      const latest: FinancialAccountBalanceDto[] = [];

      for (const item of allBalances) {
        const normName = item.name.trim().toLowerCase();
        if (!seen.has(normName)) {
          seen.add(normName);
          latest.push({
            id: item.id,
            accountId: item.accountId ?? null,
            name: item.name,
            accountType: item.accountType,
            balance: Number(item.balance),
            referenceDate: item.referenceDate.toISOString().slice(0, 10),
            notes: item.notes,
            createdAt: item.createdAt.toISOString(),
            updatedAt: item.updatedAt.toISOString(),
          });
        }
      }

      return latest;
    },

    async getAllAccountBalancesHistory(): Promise<FinancialAccountBalanceDto[]> {
      const all = await prisma.financialAccountBalance.findMany({
        orderBy: [{ referenceDate: "desc" }, { createdAt: "desc" }],
      });

      return all.map((item) => ({
        id: item.id,
        accountId: item.accountId ?? null,
        name: item.name,
        accountType: item.accountType,
        balance: Number(item.balance),
        referenceDate: item.referenceDate.toISOString().slice(0, 10),
        notes: item.notes,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      }));
    },

    async createAccountBalance(
      input: CreateAccountBalanceInput,
    ): Promise<FinancialAccountBalanceDto> {
      const trimmedName = input.name.trim();
      const refDate = input.referenceDate
        ? new Date(`${input.referenceDate}T00:00:00.000Z`)
        : new Date();

      // Resolve or register configurable account without altering historical balances
      let resolvedAccountId: string | null = input.accountId ?? null;
      let resolvedName = trimmedName;
      let resolvedType = input.accountType || "BANK";

      if (resolvedAccountId) {
        const existingById = await prisma.financialAccount.findUnique({
          where: { id: resolvedAccountId },
        });
        if (existingById) {
          resolvedName = existingById.name;
          resolvedType = input.accountType ?? existingById.type;
        } else {
          resolvedAccountId = null;
        }
      }

      if (!resolvedAccountId) {
        const existingAccounts = await prisma.financialAccount.findMany();
        const match = existingAccounts.find(
          (a) => a.name.trim().toLowerCase() === trimmedName.toLowerCase(),
        );
        if (match) {
          resolvedAccountId = match.id;
          resolvedName = match.name;
          resolvedType = input.accountType ?? match.type;
          if (!match.active) {
            await prisma.financialAccount.update({
              where: { id: match.id },
              data: { active: true },
            });
          }
        } else {
          const maxOrder = existingAccounts.reduce(
            (m, a) => Math.max(m, a.displayOrder),
            0,
          );
          const createdAcc = await prisma.financialAccount.create({
            data: {
              name: trimmedName,
              type: resolvedType,
              displayOrder: maxOrder + 1,
              active: true,
            },
          });
          resolvedAccountId = createdAcc.id;
        }
      }

      // Always INSERT new row — never overwrite historical balance rows!
      const created = await prisma.financialAccountBalance.create({
        data: {
          accountId: resolvedAccountId,
          name: resolvedName,
          accountType: resolvedType,
          balance: input.balance,
          referenceDate: refDate,
          notes: input.notes ?? null,
        },
      });

      return {
        id: created.id,
        accountId: created.accountId ?? null,
        name: created.name,
        accountType: created.accountType,
        balance: Number(created.balance),
        referenceDate: created.referenceDate.toISOString().slice(0, 10),
        notes: created.notes,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async getManualReceivables(status?: string): Promise<ManualReceivableDto[]> {
      const records = await prisma.manualReceivable.findMany({
        ...(status ? { where: { status } } : {}),
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      });

      return records.map((r) => ({
        id: r.id,
        description: r.description,
        source: r.source,
        amount: Number(r.amount),
        dueDate: r.dueDate.toISOString().slice(0, 10),
        status: r.status as ManualReceivableDto["status"],
        confidence: r.confidence as ManualReceivableDto["confidence"],
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }));
    },

    async createManualReceivable(
      input: CreateManualReceivableInput,
    ): Promise<ManualReceivableDto> {
      const due = new Date(`${input.dueDate}T00:00:00.000Z`);
      const created = await prisma.manualReceivable.create({
        data: {
          description: input.description.trim(),
          source: input.source || "MANUAL",
          amount: input.amount,
          dueDate: due,
          status: input.status || "OPEN",
          confidence: input.confidence || "EXPECTED",
          notes: input.notes ?? null,
        },
      });

      return {
        id: created.id,
        description: created.description,
        source: created.source,
        amount: Number(created.amount),
        dueDate: created.dueDate.toISOString().slice(0, 10),
        status: created.status as ManualReceivableDto["status"],
        confidence: created.confidence as ManualReceivableDto["confidence"],
        notes: created.notes,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async updateManualReceivable(
      id: string,
      input: UpdateManualReceivableInput,
    ): Promise<ManualReceivableDto> {
      const dataToUpdate: Record<string, unknown> = {};
      if (input.description !== undefined) dataToUpdate.description = input.description.trim();
      if (input.source !== undefined) dataToUpdate.source = input.source;
      if (input.amount !== undefined) dataToUpdate.amount = input.amount;
      if (input.dueDate !== undefined) {
        dataToUpdate.dueDate = new Date(`${input.dueDate}T00:00:00.000Z`);
      }
      if (input.status !== undefined) dataToUpdate.status = input.status;
      if (input.confidence !== undefined) dataToUpdate.confidence = input.confidence;
      if (input.notes !== undefined) dataToUpdate.notes = input.notes;

      const updated = await prisma.manualReceivable.update({
        where: { id },
        data: dataToUpdate,
      });

      return {
        id: updated.id,
        description: updated.description,
        source: updated.source,
        amount: Number(updated.amount),
        dueDate: updated.dueDate.toISOString().slice(0, 10),
        status: updated.status as ManualReceivableDto["status"],
        confidence: updated.confidence as ManualReceivableDto["confidence"],
        notes: updated.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async deleteManualReceivable(id: string): Promise<void> {
      await prisma.manualReceivable.delete({ where: { id } });
    },

    async getManualPayables(status?: string): Promise<ManualPayableDto[]> {
      const records = await prisma.manualPayable.findMany({
        ...(status ? { where: { status } } : {}),
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      });

      return records.map((p) => ({
        id: p.id,
        description: p.description,
        category: p.category,
        amount: Number(p.amount),
        dueDate: p.dueDate.toISOString().slice(0, 10),
        status: p.status as ManualPayableDto["status"],
        confidence: p.confidence as ManualPayableDto["confidence"],
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }));
    },

    async createManualPayable(
      input: CreateManualPayableInput,
    ): Promise<ManualPayableDto> {
      const due = new Date(`${input.dueDate}T00:00:00.000Z`);
      const created = await prisma.manualPayable.create({
        data: {
          description: input.description.trim(),
          category: input.category || "OTHER",
          amount: input.amount,
          dueDate: due,
          status: input.status || "OPEN",
          confidence: input.confidence || "EXPECTED",
          notes: input.notes ?? null,
        },
      });

      return {
        id: created.id,
        description: created.description,
        category: created.category,
        amount: Number(created.amount),
        dueDate: created.dueDate.toISOString().slice(0, 10),
        status: created.status as ManualPayableDto["status"],
        confidence: created.confidence as ManualPayableDto["confidence"],
        notes: created.notes,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    },

    async updateManualPayable(
      id: string,
      input: UpdateManualPayableInput,
    ): Promise<ManualPayableDto> {
      const dataToUpdate: Record<string, unknown> = {};
      if (input.description !== undefined) dataToUpdate.description = input.description.trim();
      if (input.category !== undefined) dataToUpdate.category = input.category;
      if (input.amount !== undefined) dataToUpdate.amount = input.amount;
      if (input.dueDate !== undefined) {
        dataToUpdate.dueDate = new Date(`${input.dueDate}T00:00:00.000Z`);
      }
      if (input.status !== undefined) dataToUpdate.status = input.status;
      if (input.confidence !== undefined) dataToUpdate.confidence = input.confidence;
      if (input.notes !== undefined) dataToUpdate.notes = input.notes;

      const updated = await prisma.manualPayable.update({
        where: { id },
        data: dataToUpdate,
      });

      return {
        id: updated.id,
        description: updated.description,
        category: updated.category,
        amount: Number(updated.amount),
        dueDate: updated.dueDate.toISOString().slice(0, 10),
        status: updated.status as ManualPayableDto["status"],
        confidence: updated.confidence as ManualPayableDto["confidence"],
        notes: updated.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async deleteManualPayable(id: string): Promise<void> {
      await prisma.manualPayable.delete({ where: { id } });
    },

    async getSettings(): Promise<FinancialCockpitSettingsDto> {
      let settings = await prisma.financialCockpitSettings.findUnique({
        where: { id: "default" },
      });

      if (!settings) {
        settings = await prisma.financialCockpitSettings.create({
          data: {
            id: "default",
            minimumReserve: 50000.0,
            projectionHorizonMonths: 6,
            fixedCostWindowMonths: 3,
            defaultFixedCostEstimate: 0.0,
          },
        });
      }

      return {
        minimumReserve: Number(settings.minimumReserve),
        projectionHorizonMonths: settings.projectionHorizonMonths,
        fixedCostWindowMonths: normalizeFixedWindow(settings.fixedCostWindowMonths),
        defaultFixedCostEstimate: Number(settings.defaultFixedCostEstimate),
        updatedAt: settings.updatedAt.toISOString(),
      };
    },

    async updateSettings(
      input: UpdateCockpitSettingsInput,
    ): Promise<FinancialCockpitSettingsDto> {
      const updated = await prisma.financialCockpitSettings.upsert({
        where: { id: "default" },
        update: {
          ...(input.minimumReserve !== undefined
            ? { minimumReserve: input.minimumReserve }
            : {}),
          ...(input.projectionHorizonMonths !== undefined
            ? { projectionHorizonMonths: input.projectionHorizonMonths }
            : {}),
          ...(input.fixedCostWindowMonths !== undefined
            ? { fixedCostWindowMonths: normalizeFixedWindow(input.fixedCostWindowMonths) }
            : {}),
          ...(input.defaultFixedCostEstimate !== undefined
            ? { defaultFixedCostEstimate: input.defaultFixedCostEstimate }
            : {}),
        },
        create: {
          id: "default",
          minimumReserve: input.minimumReserve ?? 50000.0,
          projectionHorizonMonths: input.projectionHorizonMonths ?? 6,
          fixedCostWindowMonths: normalizeFixedWindow(input.fixedCostWindowMonths),
          defaultFixedCostEstimate: input.defaultFixedCostEstimate ?? 0.0,
        },
      });

      return {
        minimumReserve: Number(updated.minimumReserve),
        projectionHorizonMonths: updated.projectionHorizonMonths,
        fixedCostWindowMonths: normalizeFixedWindow(updated.fixedCostWindowMonths),
        defaultFixedCostEstimate: Number(updated.defaultFixedCostEstimate),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async getAutomaticReceivables(endDate: string): Promise<FlowItem[]> {
      const endLimit = new Date(`${endDate}T23:59:59.999Z`);
      // Section 5 & 7: Strictly current operation (TAGPLUS_CURRENT), individual installments by dueDate.
      // HUSTLER_LEGACY_DUMP records remain preserved in DB for history/audit, excluded from current cash flow.
      const records = await prisma.financialRecord.findMany({
        where: {
          sourceSystem: "TAGPLUS_CURRENT",
          type: "ENTRADA",
          isConfirmed: false,
          sourcePresent: true,
          isTransfer: false,
          dueDate: { lte: endLimit },
        },
        orderBy: [{ dueDate: "asc" }, { sourceId: "asc" }],
        select: {
          id: true,
          sourceId: true,
          totalAmount: true,
          originalAmount: true,
          dueDate: true,
          description: true,
          documentNumber: true,
          entityName: true,
          installmentNumber: true,
          installmentCount: true,
          sourceSystem: true,
        },
      });

      return records.map((r) => ({
        id: r.id,
        sourceId: r.sourceId,
        amount: Number(r.totalAmount ?? r.originalAmount),
        dueDate: r.dueDate.toISOString().slice(0, 10),
        source: "TAGPLUS",
        sourceSystem: r.sourceSystem,
        description: r.description ?? "",
        documentNumber: r.documentNumber ?? null,
        entityName: r.entityName ?? null,
        installmentNumber: r.installmentNumber ?? null,
        installmentCount: r.installmentCount ?? null,
        confidence: "CONFIRMED",
      }));
    },

    async getAutomaticPayables(endDate: string): Promise<FlowItem[]> {
      const endLimit = new Date(`${endDate}T23:59:59.999Z`);
      // Section 6 & 7: Strictly current operation (TAGPLUS_CURRENT), individual installments by dueDate.
      const [planMap, records] = await Promise.all([
        loadBudgetPlanNameMap(),
        prisma.financialRecord.findMany({
          where: {
            sourceSystem: "TAGPLUS_CURRENT",
            type: "SAIDA",
            isConfirmed: false,
            sourcePresent: true,
            isTransfer: false,
            dueDate: { lte: endLimit },
          },
          orderBy: [{ dueDate: "asc" }, { sourceId: "asc" }],
          select: {
            id: true,
            sourceId: true,
            type: true,
            isTransfer: true,
            totalAmount: true,
            originalAmount: true,
            discountAmount: true,
            surchargeAmount: true,
            lateInterestAmount: true,
            dueDate: true,
            confirmationDate: true,
            sourceCompetenceDate: true,
            description: true,
            documentNumber: true,
            entityName: true,
            budgetPlanSourceId: true,
            installmentNumber: true,
            installmentCount: true,
            sourceSystem: true,
            operationUnit: true,
          },
        }),
      ]);

      return records.map((r) => {
        const cls = classifyFinancialRecordForDre({
          ...r,
          budgetPlanName: r.budgetPlanSourceId
            ? (planMap.get(r.budgetPlanSourceId) ?? null)
            : null,
        });
        const isFixedOperational = FIXED_OPERATIONAL_DRE_CATEGORIES.has(cls.category);
        const categoryLabel =
          DRE_CATEGORY_DISPLAY_LABELS[cls.category] ?? cls.budgetPlanName ?? "Outros";

        return {
          id: r.id,
          sourceId: r.sourceId,
          amount: Number(r.totalAmount ?? r.originalAmount),
          dueDate: r.dueDate.toISOString().slice(0, 10),
          source: "TAGPLUS",
          sourceSystem: r.sourceSystem,
          category: r.description || categoryLabel,
          categoryLabel,
          dreCategory: cls.category,
          isFixedOperational,
          description: r.description ?? "",
          documentNumber: r.documentNumber ?? null,
          entityName: r.entityName ?? null,
          installmentNumber: r.installmentNumber ?? null,
          installmentCount: r.installmentCount ?? null,
          confidence: "CONFIRMED",
        };
      });
    },

    async getHistoricalFixedCostItems(
      currentMonthKey: string,
    ): Promise<HistoricalFixedCostInputItem[]> {
      const regimeStart = new Date(
        `${CURRENT_OPERATIONAL_REGIME_START_MONTH}-01T00:00:00.000Z`,
      );
      const upperExclusive = nextMonthStartUtc(currentMonthKey);

      const [planMap, records] = await Promise.all([
        loadBudgetPlanNameMap(),
        prisma.financialRecord.findMany({
          where: {
            sourceSystem: "TAGPLUS_CURRENT",
            type: "SAIDA",
            sourcePresent: true,
            isTransfer: false,
            dueDate: {
              gte: regimeStart,
              lt: upperExclusive,
            },
          },
          select: {
            id: true,
            sourceId: true,
            type: true,
            isTransfer: true,
            isConfirmed: true,
            budgetPlanSourceId: true,
            description: true,
            dueDate: true,
            confirmationDate: true,
            sourceCompetenceDate: true,
            originalAmount: true,
            totalAmount: true,
            discountAmount: true,
            surchargeAmount: true,
            lateInterestAmount: true,
            entityName: true,
            sourceSystem: true,
            operationUnit: true,
          },
        }),
      ]);

      const result: HistoricalFixedCostInputItem[] = [];
      for (const r of records) {
        const cls = classifyFinancialRecordForDre({
          ...r,
          budgetPlanName: r.budgetPlanSourceId
            ? (planMap.get(r.budgetPlanSourceId) ?? null)
            : null,
        });
        if (!FIXED_OPERATIONAL_DRE_CATEGORIES.has(cls.category)) {
          continue;
        }
        result.push({
          month: r.dueDate.toISOString().slice(0, 7),
          category: cls.category,
          amount: Number(r.totalAmount ?? r.originalAmount),
          isConfirmed: r.isConfirmed,
        });
      }

      return result;
    },
  };
}
