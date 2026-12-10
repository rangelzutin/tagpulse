import type {
  CockpitOverviewDto,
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
  SimulationInput,
  SimulationResultDto,
  UpdateCockpitSettingsInput,
  UpdateFinancialAccountInput,
  UpdateManualPayableInput,
  UpdateManualReceivableInput,
} from "./cockpit-types.js";
import type { CockpitRepository } from "./cockpit-repository.js";
import {
  buildDrilldown,
  calculateCompositions,
  calculateHistoricalFixedCostAverages,
  calculateInvestmentCapacities,
  calculateProjectedBalance30Days,
  calculateProjectedFlow,
  generateDeterministicAlerts,
  generateHorizonMonths,
  isManualPayableFixedOperational,
  simulateInvestment,
  type FlowItem,
} from "./cockpit-calculator.js";

export interface CockpitService {
  getOverview(
    horizonMonths?: number,
    fixedCostWindowMonths?: FixedCostWindowMonths,
  ): Promise<CockpitOverviewDto>;
  simulate(
    input: SimulationInput,
    horizonMonths?: number,
    fixedCostWindowMonths?: FixedCostWindowMonths,
  ): Promise<SimulationResultDto>;

  getAccounts(includeInactive?: boolean): Promise<FinancialAccountDto[]>;
  createAccount(input: CreateFinancialAccountInput): Promise<FinancialAccountDto>;
  updateAccount(
    id: string,
    input: UpdateFinancialAccountInput,
  ): Promise<FinancialAccountDto>;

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

function mapManualReceivableToFlow(r: ManualReceivableDto): FlowItem {
  return {
    id: r.id,
    amount: r.amount,
    dueDate: r.dueDate,
    source: r.source,
    description: r.description,
    entityName: r.description,
    confidence: r.confidence,
  };
}

function mapManualPayableToFlow(p: ManualPayableDto): FlowItem {
  return {
    id: p.id,
    amount: p.amount,
    dueDate: p.dueDate,
    source: "MANUAL",
    category: p.category,
    categoryLabel: p.category,
    description: p.description,
    entityName: p.description,
    confidence: p.confidence,
    isFixedOperational: isManualPayableFixedOperational(p.category, p.description),
  };
}

export function createCockpitService(
  repository: CockpitRepository,
): CockpitService {
  return {
    async getOverview(
      horizonMonths?: number,
      fixedCostWindowMonths?: FixedCostWindowMonths,
    ): Promise<CockpitOverviewDto> {
      const settings = await repository.getSettings();
      const horizon = horizonMonths ?? settings.projectionHorizonMonths ?? 6;
      const fixedWindow: FixedCostWindowMonths =
        fixedCostWindowMonths === 6
          ? 6
          : fixedCostWindowMonths === 3
            ? 3
            : settings.fixedCostWindowMonths === 6
              ? 6
              : 3;

      const activeBalances = await repository.getLatestAccountBalances();
      const accounts = repository.getAccounts
        ? await repository.getAccounts(false)
        : undefined;
      const availableCash = round2(
        activeBalances.reduce((sum, b) => sum + b.balance, 0),
      );

      // Current reference date (today YYYY-MM-DD in America/Sao_Paulo civil date)
      const now = new Date();
      const refDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
      const currentMonthKey = refDateStr.slice(0, 7);

      // Generate horizon months to find end limit
      const months = generateHorizonMonths(refDateStr, horizon);
      const lastMonth = months[months.length - 1];
      const endDate = `${lastMonth}-31`; // cover through end of last month

      // Fetch open automatic (TAGPLUS_CURRENT only), manual records, and historical fixed costs
      const [
        autoRecs,
        allManualRecs,
        autoPays,
        allManualPays,
        historicalFixedItems,
      ] = await Promise.all([
        repository.getAutomaticReceivables(endDate),
        repository.getManualReceivables("OPEN"),
        repository.getAutomaticPayables(endDate),
        repository.getManualPayables("OPEN"),
        repository.getHistoricalFixedCostItems
          ? repository.getHistoricalFixedCostItems(currentMonthKey)
          : Promise.resolve([]),
      ]);

      // Filter manual items within horizon
      const manualRecsDto = allManualRecs.filter((r) => r.dueDate <= endDate);
      const manualPaysDto = allManualPays.filter((p) => p.dueDate <= endDate);

      const manualRecs = manualRecsDto.map(mapManualReceivableToFlow);
      const manualPays = manualPaysDto.map(mapManualPayableToFlow);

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

      // Automatic recurring fixed-cost model (3M & 6M from complete comparable history)
      const fixedCostModel = calculateHistoricalFixedCostAverages(
        historicalFixedItems,
        currentMonthKey,
        fixedWindow,
      );

      // Build explicit drilldowns (Vencidos / Mês atual / Próximos meses)
      const receivablesDrilldown = buildDrilldown(
        [...autoRecs, ...manualRecs],
        refDateStr,
        "RECEIVABLES",
      );
      const payablesDrilldown = buildDrilldown(
        [...autoPays, ...manualPays],
        refDateStr,
        "PAYABLES",
      );

      // Calculate projected flow with complementary fixed-cost projection (zero double counting)
      const projectedFlow = calculateProjectedFlow({
        availableCash,
        horizonMonths: horizon,
        referenceDate: refDateStr,
        automaticReceivables: autoRecs,
        manualReceivables: manualRecs,
        automaticPayables: autoPays,
        manualPayables: manualPays,
        defaultFixedCostEstimate: settings.defaultFixedCostEstimate,
        recentFixedCostAverage:
          fixedCostModel.activeAverage > 0
            ? fixedCostModel.activeAverage
            : undefined,
        paidFixedCurrentMonth: fixedCostModel.paidFixedCurrentMonth,
        minimumReserve: settings.minimumReserve,
      });

      const totalEstimatedFixedComplements = round2(
        projectedFlow.reduce(
          (sum, f) => sum + (f.estimatedFixedCostComplement ?? f.estimatedOutflows ?? 0),
          0,
        ),
      );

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

      // Investment capacities (Phase 1 + architectural layers)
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
        overdueReceivables: receivablesDrilldown.overdueAmount,
        overdueReceivablesCount: receivablesDrilldown.overdueCount,
        currentMonthReceivables: receivablesDrilldown.currentMonthAmount,
        futureReceivables: receivablesDrilldown.futureMonthsAmount,
        totalPayables,
        automaticPayables: totalAutoPays,
        manualPayables: totalManualPays,
        overduePayables: payablesDrilldown.overdueAmount,
        overduePayablesCount: payablesDrilldown.overdueCount,
        currentMonthPayables: payablesDrilldown.currentMonthAmount,
        futurePayables: payablesDrilldown.futureMonthsAmount,
        totalEstimatedFixedComplements,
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
        referenceDate: refDateStr,
        horizonMonths: horizon,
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
        capacityLayers: capacities.layers,
        fixedCostModel,
        receivablesDrilldown,
        payablesDrilldown,
        composition,
        inflowsByOrigin: inflowsWithTotal,
        outflowsByCategory: outflowsWithTotal,
        alerts: mappedAlerts,
        projectedFlow: mappedFlow,
        settings: {
          ...settings,
          fixedCostWindowMonths: fixedWindow,
        },
        activeBalances,
        ...(accounts ? { accounts } : {}),
      };
    },

    async simulate(
      input: SimulationInput,
      horizonMonths?: number,
      fixedCostWindowMonths?: FixedCostWindowMonths,
    ): Promise<SimulationResultDto> {
      const settings = await repository.getSettings();
      const horizon = horizonMonths ?? settings.projectionHorizonMonths ?? 6;
      const fixedWindow: FixedCostWindowMonths =
        fixedCostWindowMonths === 6
          ? 6
          : fixedCostWindowMonths === 3
            ? 3
            : settings.fixedCostWindowMonths === 6
              ? 6
              : 3;

      const activeBalances = await repository.getLatestAccountBalances();
      const availableCash = round2(
        activeBalances.reduce((sum, b) => sum + b.balance, 0),
      );

      const now = new Date();
      const refDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
      const currentMonthKey = refDateStr.slice(0, 7);

      const months = generateHorizonMonths(refDateStr, horizon);
      const lastMonth = months[months.length - 1];
      const endDate = `${lastMonth}-31`;

      const [
        autoRecs,
        allManualRecs,
        autoPays,
        allManualPays,
        historicalFixedItems,
      ] = await Promise.all([
        repository.getAutomaticReceivables(endDate),
        repository.getManualReceivables("OPEN"),
        repository.getAutomaticPayables(endDate),
        repository.getManualPayables("OPEN"),
        repository.getHistoricalFixedCostItems
          ? repository.getHistoricalFixedCostItems(currentMonthKey)
          : Promise.resolve([]),
      ]);

      const manualRecs = allManualRecs
        .filter((r) => r.dueDate <= endDate)
        .map(mapManualReceivableToFlow);
      const manualPays = allManualPays
        .filter((p) => p.dueDate <= endDate)
        .map(mapManualPayableToFlow);

      const fixedCostModel = calculateHistoricalFixedCostAverages(
        historicalFixedItems,
        currentMonthKey,
        fixedWindow,
      );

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
          recentFixedCostAverage:
            fixedCostModel.activeAverage > 0
              ? fixedCostModel.activeAverage
              : undefined,
          paidFixedCurrentMonth: fixedCostModel.paidFixedCurrentMonth,
          minimumReserve: settings.minimumReserve,
        },
        input,
      );
    },

    async getAccounts(includeInactive = false): Promise<FinancialAccountDto[]> {
      if (!repository.getAccounts) return [];
      return repository.getAccounts(includeInactive);
    },

    async createAccount(
      input: CreateFinancialAccountInput,
    ): Promise<FinancialAccountDto> {
      if (!repository.createAccount) {
        throw new Error("Repositório de contas não configurado");
      }
      return repository.createAccount(input);
    },

    async updateAccount(
      id: string,
      input: UpdateFinancialAccountInput,
    ): Promise<FinancialAccountDto> {
      if (!repository.updateAccount) {
        throw new Error("Repositório de contas não configurado");
      }
      return repository.updateAccount(id, input);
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
