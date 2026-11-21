import type {
  CockpitOverviewDto,
  CreateAccountBalanceInput,
  CreateManualPayableInput,
  CreateManualReceivableInput,
  FinancialAccountBalanceDto,
  FinancialCockpitSettingsDto,
  ManualPayableDto,
  ManualReceivableDto,
  SimulationInput,
  SimulationResultDto,
  UpdateCockpitSettingsInput,
  UpdateManualPayableInput,
  UpdateManualReceivableInput,
} from "./cockpit-types.js";
import type { CockpitRepository } from "./cockpit-repository.js";
import {
  calculateCompositions,
  calculateInvestmentCapacities,
  calculateProjectedBalance30Days,
  calculateProjectedFlow,
  generateDeterministicAlerts,
  generateHorizonMonths,
  simulateInvestment,
} from "./cockpit-calculator.js";

export interface CockpitService {
  getOverview(horizonMonths?: number): Promise<CockpitOverviewDto>;
  simulate(
    input: SimulationInput,
    horizonMonths?: number,
  ): Promise<SimulationResultDto>;

  getAccountBalances(): Promise<FinancialAccountBalanceDto[]>;
  getAccountBalancesHistory(): Promise<FinancialAccountBalanceDto[]>;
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
}

export function createCockpitService(
  repository: CockpitRepository,
): CockpitService {
  return {
    async getOverview(horizonMonths?: number): Promise<CockpitOverviewDto> {
      const settings = await repository.getSettings();
      const horizon = horizonMonths ?? settings.projectionHorizonMonths ?? 6;

      const activeBalances = await repository.getLatestAccountBalances();
      const availableCash = round2(
        activeBalances.reduce((sum, b) => sum + b.balance, 0),
      );

      // Current reference date (today YYYY-MM-DD)
      const now = new Date();
      const refDateStr = now.toISOString().slice(0, 10);

      // Generate horizon months to find end limit
      const months = generateHorizonMonths(refDateStr, horizon);
      const lastMonth = months[months.length - 1];
      const endDate = `${lastMonth}-31`; // cover through end of last month

      // Fetch open automatic and manual records
      const [
        autoRecs,
        allManualRecs,
        autoPays,
        allManualPays,
      ] = await Promise.all([
        repository.getAutomaticReceivables(endDate),
        repository.getManualReceivables("OPEN"),
        repository.getAutomaticPayables(endDate),
        repository.getManualPayables("OPEN"),
      ]);

      // Filter manual items within horizon
      const manualRecs = allManualRecs.filter((r) => r.dueDate <= endDate);
      const manualPays = allManualPays.filter((p) => p.dueDate <= endDate);

      const totalAutoRecs = round2(
        autoRecs.reduce((sum, r) => sum + r.amount, 0),
      );
      const totalManualRecs = round2(
        manualRecs.reduce((sum, r) => sum + r.amount, 0),
      );
      const totalReceivables = round2(totalAutoRecs + totalManualRecs);

      const totalAutoPays = round2(
        autoPays.reduce((sum, p) => sum + p.amount, 0),
      );
      const totalManualPays = round2(
        manualPays.reduce((sum, p) => sum + p.amount, 0),
      );
      const totalPayables = round2(totalAutoPays + totalManualPays);

      // Calculate projected flow
      const projectedFlow = calculateProjectedFlow({
        availableCash,
        horizonMonths: horizon,
        referenceDate: refDateStr,
        automaticReceivables: autoRecs,
        manualReceivables: manualRecs,
        automaticPayables: autoPays,
        manualPayables: manualPays,
        defaultFixedCostEstimate: settings.defaultFixedCostEstimate,
        minimumReserve: settings.minimumReserve,
      });

      // Find min projected balance and most critical month
      let minBalance = projectedFlow[0]?.finalBalance ?? availableCash;
      let minMonth = projectedFlow[0]?.monthLabel ?? "";
      for (const f of projectedFlow) {
        if (f.finalBalance < minBalance) {
          minBalance = f.finalBalance;
          minMonth = f.monthLabel;
        }
      }
      minBalance = round2(minBalance);

      // Investment capacities
      const capacities = calculateInvestmentCapacities(
        minBalance,
        settings.minimumReserve,
      );

      // 30 days balance
      const projectedBalance30Days = calculateProjectedBalance30Days(
        availableCash,
        refDateStr,
        [...autoRecs, ...manualRecs],
        [...autoPays, ...manualPays],
      );

      // Compositions
      const compositions = calculateCompositions(
        autoRecs,
        manualRecs,
        autoPays,
        manualPays,
      );

      // Deterministic alerts
      const alerts = generateDeterministicAlerts(
        projectedFlow,
        settings.minimumReserve,
        capacities.safeCapacity,
      );

      // Last manual update timestamp
      const timestamps: number[] = [];
      for (const b of activeBalances) {
        timestamps.push(new Date(b.updatedAt).getTime());
      }
      for (const r of allManualRecs) {
        timestamps.push(new Date(r.updatedAt).getTime());
      }
      for (const p of allManualPays) {
        timestamps.push(new Date(p.updatedAt).getTime());
      }
      timestamps.push(new Date(settings.updatedAt).getTime());

      const maxTime = timestamps.length > 0 ? Math.max(...timestamps) : null;
      const lastManualUpdate = maxTime
        ? new Date(maxTime).toISOString()
        : null;

      const inflowsTotal = round2(
        compositions.inflowsByOrigin.tagplus +
          compositions.inflowsByOrigin.card +
          compositions.inflowsByOrigin.manual +
          compositions.inflowsByOrigin.other,
      );
      const outflowsTotal = round2(
        compositions.outflowsByCategory.suppliers +
          compositions.outflowsByCategory.fixedCosts +
          compositions.outflowsByCategory.taxes +
          compositions.outflowsByCategory.loans +
          compositions.outflowsByCategory.other,
      );

      const inflowsWithTotal = {
        ...compositions.inflowsByOrigin,
        total: inflowsTotal,
      };
      const outflowsWithTotal = {
        ...compositions.outflowsByCategory,
        total: outflowsTotal,
      };

      const mappedFlow = projectedFlow.map((f) => ({
        ...f,
        monthKey: f.month,
        netFlow: f.netCashFlow,
        monthlySafeCapacity: f.safeInvestmentCapacity,
        isNegativeBalance: f.isNegative,
      }));

      const mappedAlerts = alerts.map((a) => ({
        ...a,
        severity: a.type,
        title:
          a.type === "DANGER"
            ? "Alerta Crítico"
            : a.type === "WARNING"
            ? "Atenção"
            : "Informativo",
        monthKey: a.month,
      }));

      const kpis = {
        availableCash,
        totalReceivables,
        automaticReceivables: totalAutoRecs,
        manualReceivables: totalManualRecs,
        totalPayables,
        automaticPayables: totalAutoPays,
        manualPayables: totalManualPays,
        projectedBalance30Days,
        minProjectedBalance: minBalance,
        minProjectedBalanceMonth: minMonth,
        minimumReserve: settings.minimumReserve,
        safeInvestmentCapacity: capacities.safeCapacity,
        highestPressureMonth: minMonth,
        highestPressureMonthNetFlow: minBalance,
      };

      const capacityTiers = {
        safeCapacity: capacities.safeCapacity,
        moderateCapacity: capacities.moderateCapacity,
        theoreticalMaxCapacity: capacities.theoreticalMaxCapacity,
      };

      const composition = {
        inflowsByOrigin: inflowsWithTotal,
        outflowsByCategory: outflowsWithTotal,
      };

      return {
        availableCash,
        totalReceivables,
        automaticReceivables: totalAutoRecs,
        manualReceivables: totalManualRecs,
        totalPayables,
        automaticPayables: totalAutoPays,
        manualPayables: totalManualPays,
        projectedBalance30Days,
        minProjectedBalance: minBalance,
        minProjectedBalanceMonth: minMonth,
        minimumReserve: settings.minimumReserve,
        safeInvestmentCapacity: capacities.safeCapacity,
        moderateInvestmentCapacity: capacities.moderateCapacity,
        theoreticalMaxCapacity: capacities.theoreticalMaxCapacity,
        mostCriticalMonth: minMonth,
        mostCriticalMonthBalance: minBalance,
        lastManualUpdate,
        lastManualUpdateAt: lastManualUpdate,
        kpis,
        capacityTiers,
        composition,
        inflowsByOrigin: inflowsWithTotal,
        outflowsByCategory: outflowsWithTotal,
        alerts: mappedAlerts,
        projectedFlow: mappedFlow,
        settings,
        activeBalances,
      };
    },

    async simulate(
      input: SimulationInput,
      horizonMonths?: number,
    ): Promise<SimulationResultDto> {
      const settings = await repository.getSettings();
      const horizon = horizonMonths ?? settings.projectionHorizonMonths ?? 6;

      const activeBalances = await repository.getLatestAccountBalances();
      const availableCash = round2(
        activeBalances.reduce((sum, b) => sum + b.balance, 0),
      );

      const now = new Date();
      const refDateStr = now.toISOString().slice(0, 10);
      const months = generateHorizonMonths(refDateStr, horizon);
      const lastMonth = months[months.length - 1];
      const endDate = `${lastMonth}-31`;

      const [autoRecs, allManualRecs, autoPays, allManualPays] =
        await Promise.all([
          repository.getAutomaticReceivables(endDate),
          repository.getManualReceivables("OPEN"),
          repository.getAutomaticPayables(endDate),
          repository.getManualPayables("OPEN"),
        ]);

      const manualRecs = allManualRecs.filter((r) => r.dueDate <= endDate);
      const manualPays = allManualPays.filter((p) => p.dueDate <= endDate);

      return simulateInvestment(
        {
          availableCash,
          horizonMonths: horizon,
          referenceDate: refDateStr,
          automaticReceivables: autoRecs,
          manualReceivables: manualRecs,
          automaticPayables: autoPays,
          manualPayables: manualPays,
          defaultFixedCostEstimate: settings.defaultFixedCostEstimate,
          minimumReserve: settings.minimumReserve,
        },
        input,
      );
    },

    async getAccountBalances(): Promise<FinancialAccountBalanceDto[]> {
      return repository.getLatestAccountBalances();
    },

    async getAccountBalancesHistory(): Promise<FinancialAccountBalanceDto[]> {
      return repository.getAllAccountBalancesHistory();
    },

    async createAccountBalance(
      input: CreateAccountBalanceInput,
    ): Promise<FinancialAccountBalanceDto> {
      return repository.createAccountBalance(input);
    },

    async getManualReceivables(status?: string): Promise<ManualReceivableDto[]> {
      return repository.getManualReceivables(status);
    },

    async createManualReceivable(
      input: CreateManualReceivableInput,
    ): Promise<ManualReceivableDto> {
      return repository.createManualReceivable(input);
    },

    async updateManualReceivable(
      id: string,
      input: UpdateManualReceivableInput,
    ): Promise<ManualReceivableDto> {
      return repository.updateManualReceivable(id, input);
    },

    async deleteManualReceivable(id: string): Promise<void> {
      return repository.deleteManualReceivable(id);
    },

    async getManualPayables(status?: string): Promise<ManualPayableDto[]> {
      return repository.getManualPayables(status);
    },

    async createManualPayable(
      input: CreateManualPayableInput,
    ): Promise<ManualPayableDto> {
      return repository.createManualPayable(input);
    },

    async updateManualPayable(
      id: string,
      input: UpdateManualPayableInput,
    ): Promise<ManualPayableDto> {
      return repository.updateManualPayable(id, input);
    },

    async deleteManualPayable(id: string): Promise<void> {
      return repository.deleteManualPayable(id);
    },

    async getSettings(): Promise<FinancialCockpitSettingsDto> {
      return repository.getSettings();
    },

    async updateSettings(
      input: UpdateCockpitSettingsInput,
    ): Promise<FinancialCockpitSettingsDto> {
      return repository.updateSettings(input);
    },
  };
}

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}
