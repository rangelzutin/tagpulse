import type { PrismaClient } from "@prisma/client";
import type {
  CreateAccountBalanceInput,
  CreateManualPayableInput,
  CreateManualReceivableInput,
  FinancialAccountBalanceDto,
  FinancialCockpitSettingsDto,
  ManualPayableDto,
  ManualReceivableDto,
  UpdateCockpitSettingsInput,
  UpdateManualPayableInput,
  UpdateManualReceivableInput,
} from "./cockpit-types.js";
import type { FlowItem } from "./cockpit-calculator.js";

export interface CockpitRepository {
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
}

export function createPrismaCockpitRepository(
  prisma: PrismaClient,
): CockpitRepository {
  return {
    async getLatestAccountBalances(): Promise<FinancialAccountBalanceDto[]> {
      const all = await prisma.financialAccountBalance.findMany({
        orderBy: [{ referenceDate: "desc" }, { createdAt: "desc" }],
      });

      const seen = new Set<string>();
      const latest: FinancialAccountBalanceDto[] = [];

      for (const item of all) {
        const normName = item.name.trim().toLowerCase();
        if (!seen.has(normName)) {
          seen.add(normName);
          latest.push({
            id: item.id,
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
      const refDate = input.referenceDate
        ? new Date(`${input.referenceDate}T00:00:00.000Z`)
        : new Date();

      const created = await prisma.financialAccountBalance.create({
        data: {
          name: input.name.trim(),
          accountType: input.accountType || "CHECKING",
          balance: input.balance,
          referenceDate: refDate,
          notes: input.notes ?? null,
        },
      });

      return {
        id: created.id,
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
            defaultFixedCostEstimate: 0.0,
          },
        });
      }

      return {
        minimumReserve: Number(settings.minimumReserve),
        projectionHorizonMonths: settings.projectionHorizonMonths,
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
          ...(input.defaultFixedCostEstimate !== undefined
            ? { defaultFixedCostEstimate: input.defaultFixedCostEstimate }
            : {}),
        },
        create: {
          id: "default",
          minimumReserve: input.minimumReserve ?? 50000.0,
          projectionHorizonMonths: input.projectionHorizonMonths ?? 6,
          defaultFixedCostEstimate: input.defaultFixedCostEstimate ?? 0.0,
        },
      });

      return {
        minimumReserve: Number(updated.minimumReserve),
        projectionHorizonMonths: updated.projectionHorizonMonths,
        defaultFixedCostEstimate: Number(updated.defaultFixedCostEstimate),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async getAutomaticReceivables(endDate: string): Promise<FlowItem[]> {
      const endLimit = new Date(`${endDate}T23:59:59.999Z`);
      const records = await prisma.financialRecord.findMany({
        where: {
          type: "ENTRADA",
          isConfirmed: false,
          sourcePresent: true,
          isTransfer: false,
          dueDate: { lte: endLimit },
        },
        select: {
          totalAmount: true,
          originalAmount: true,
          dueDate: true,
          description: true,
        },
      });

      return records.map((r) => ({
        amount: Number(r.totalAmount ?? r.originalAmount),
        dueDate: r.dueDate.toISOString().slice(0, 10),
        source: "TAGPLUS",
      }));
    },

    async getAutomaticPayables(endDate: string): Promise<FlowItem[]> {
      const endLimit = new Date(`${endDate}T23:59:59.999Z`);
      const records = await prisma.financialRecord.findMany({
        where: {
          type: "SAIDA",
          isConfirmed: false,
          sourcePresent: true,
          isTransfer: false,
          dueDate: { lte: endLimit },
        },
        select: {
          totalAmount: true,
          originalAmount: true,
          dueDate: true,
          description: true,
          budgetPlanSourceId: true,
        },
      });

      return records.map((r) => ({
        amount: Number(r.totalAmount ?? r.originalAmount),
        dueDate: r.dueDate.toISOString().slice(0, 10),
        category: r.description || "FORNECEDORES",
      }));
    },
  };
}
