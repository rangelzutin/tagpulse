import { describe, it, expect } from "vitest";
import Fastify from "fastify";
import {
  calculateProjectedFlow,
  calculateInvestmentCapacities,
  calculateHistoricalFixedCostAverages,
  buildDrilldown,
  simulateInvestment,
  generateDeterministicAlerts,
  calculateProjectedBalance30Days,
  calculateCompositions,
} from "../src/modules/financial/cockpit/cockpit-calculator.js";
import {
  createCockpitService,
  createPrismaCockpitRepository,
  type CockpitRepository,
} from "../src/modules/financial/cockpit/index.js";
import { registerCockpitRoutes } from "../src/modules/financial/cockpit/cockpit-routes.js";
import type {
  FinancialAccountBalanceDto,
  FinancialCockpitSettingsDto,
  ManualPayableDto,
  ManualReceivableDto,
} from "../src/modules/financial/cockpit/cockpit-types.js";

describe("Cockpit Financeiro — Calculador & Regras de Negócio", () => {
  const baseParams = {
    availableCash: 100000,
    horizonMonths: 6,
    referenceDate: "2026-11-01",
    automaticReceivables: [
      { amount: 30000, dueDate: "2026-11-15" },
      { amount: 25000, dueDate: "2026-12-10" },
      { amount: 20000, dueDate: "2027-01-15" },
    ],
    manualReceivables: [
      { amount: 15000, dueDate: "2026-11-20", source: "CARD" },
      { amount: 10000, dueDate: "2026-12-20", source: "MANUAL" },
    ],
    automaticPayables: [
      { amount: 40000, dueDate: "2026-11-25", category: "FORNECEDOR" },
      { amount: 35000, dueDate: "2026-12-25", category: "FORNECEDOR" },
      { amount: 30000, dueDate: "2027-01-25", category: "IMPOSTOS" },
    ],
    manualPayables: [
      { amount: 5000, dueDate: "2026-11-30", category: "ALUGUEL" },
      { amount: 5000, dueDate: "2026-12-30", category: "ALUGUEL" },
    ],
    defaultFixedCostEstimate: 5000,
    minimumReserve: 50000,
  };

  it("1. constrói fluxo projetado mensal encadeando saldo inicial e final", () => {
    const flow = calculateProjectedFlow(baseParams);

    expect(flow.length).toBe(6);
    expect(flow[0].month).toBe("2026-11");
    expect(flow[0].initialBalance).toBe(100000);

    // Nov/2026: Entradas = 30k (auto) + 15k (manual) = 45k
    expect(flow[0].automaticInflows).toBe(30000);
    expect(flow[0].manualInflows).toBe(15000);
    expect(flow[0].totalInflows).toBe(45000);

    // Nov/2026: Saídas = 40k (auto) + 5k (manual) = 45k
    expect(flow[0].automaticOutflows).toBe(40000);
    expect(flow[0].manualOutflows).toBe(5000);
    expect(flow[0].totalOutflows).toBe(45000);

    // Nov/2026: Saldo final = 100k + 45k - 45k = 100k
    expect(flow[0].finalBalance).toBe(100000);

    // Dez/2026: Saldo inicial = 100k
    expect(flow[1].month).toBe("2026-12");
    expect(flow[1].initialBalance).toBe(100000);
    // Entradas Dez = 25k (auto) + 10k (manual) = 35k
    expect(flow[1].totalInflows).toBe(35000);
    // Saídas Dez = 35k (auto) + 5k (manual) + 5k (estimado) = 45k
    expect(flow[1].totalOutflows).toBe(45000);
    // Saldo final Dez = 100k + 35k - 45k = 90k
    expect(flow[1].finalBalance).toBe(90000);
  });

  it("2. agrega recebíveis e pagamentos vencidos no mês corrente (Mês 0)", () => {
    const flow = calculateProjectedFlow({
      ...baseParams,
      automaticReceivables: [
        { amount: 5000, dueDate: "2026-10-15" }, // vencido
        { amount: 10000, dueDate: "2026-11-10" },
      ],
      manualPayables: [
        { amount: 2000, dueDate: "2026-09-20" }, // vencido
      ],
    });

    // Mês 0 recebe os vencidos
    expect(flow[0].automaticInflows).toBe(15000);
    expect(flow[0].manualOutflows).toBe(2000);
  });

  describe("Cenários de Capacidade de Investimento", () => {
    it("a) Capacidade positiva: saldo mínimo acima da reserva mínima", () => {
      const capacities = calculateInvestmentCapacities(90000, 50000);

      // Safe = 90k - 50k = 40k
      expect(capacities.safeCapacity).toBe(40000);
      // Moderate = 90k - 25k = 65k
      expect(capacities.moderateCapacity).toBe(65000);
      // Theoretical = 90k
      expect(capacities.theoreticalMaxCapacity).toBe(90000);
    });

    it("b) Capacidade zero: saldo mínimo abaixo da reserva mínima mas positivo", () => {
      const capacities = calculateInvestmentCapacities(40000, 50000);

      // Safe = MAX(40k - 50k, 0) = 0
      expect(capacities.safeCapacity).toBe(0);
      // Moderate = MAX(40k - 25k, 0) = 15k
      expect(capacities.moderateCapacity).toBe(15000);
      // Theoretical = 40k
      expect(capacities.theoreticalMaxCapacity).toBe(40000);
    });

    it("c) Saldo negativo futuro: capacidade segura e teórica são zero", () => {
      const capacities = calculateInvestmentCapacities(-15000, 50000);

      expect(capacities.safeCapacity).toBe(0);
      expect(capacities.moderateCapacity).toBe(0);
      expect(capacities.theoreticalMaxCapacity).toBe(0);
    });
  });

  describe("Simulação de Investimentos e Classificação de Risco", () => {
    it("d) Investimento seguro (SAFE): preserva 100% da reserva", () => {
      // Com caixa 150k, o saldo mínimo pós-investimento fica bem acima dos 50k de reserva
      const sim = simulateInvestment(
        { ...baseParams, availableCash: 150000 },
        {
          amount: 10000,
          date: "2026-11-15",
          type: "ESTOQUE",
        },
      );

      expect(sim.riskLevel).toBe("SAFE");
      expect(sim.reservePreserved).toBe(true);
      expect(sim.newSafeCapacity).toBeLessThan(sim.currentSafeCapacity);
    });

    it("e) Investimento que quebra reserva (ATTENTION): saldo >= 0 mas < reserva", () => {
      const sim = simulateInvestment(baseParams, {
        amount: 35000, // reduz saldo mínimo para menos de 50k, mas permanece positivo
        date: "2026-11-15",
        type: "EQUIPAMENTO",
      });

      expect(sim.riskLevel).toBe("ATTENTION");
      expect(sim.reservePreserved).toBe(false);
      expect(sim.newSafeCapacity).toBe(0);
      expect(sim.newMinProjectedBalance).toBeGreaterThanOrEqual(0);
    });

    it("f) Investimento que gera caixa negativo (RISKY): saldo < 0", () => {
      const sim = simulateInvestment(baseParams, {
        amount: 150000, // estoura o caixa
        date: "2026-11-15",
        type: "MARKETING",
      });

      expect(sim.riskLevel).toBe("RISKY");
      expect(sim.reservePreserved).toBe(false);
      expect(sim.newSafeCapacity).toBe(0);
      expect(sim.newMinProjectedBalance).toBeLessThan(0);
    });
  });

  describe("Alertas Determinísticos", () => {
    it("gera alertas corretos para saldo negativo, reserva quebrada e capacidade", () => {
      const flow = calculateProjectedFlow({
        ...baseParams,
        availableCash: 20000,
        minimumReserve: 30000,
        automaticPayables: [
          { amount: 120000, dueDate: "2026-12-10" }, // vai deixar caixa negativo em Dez
        ],
      });

      const alerts = generateDeterministicAlerts(flow, 30000, 0);

      // Deve alertar caixa negativo
      const dangerAlert = alerts.find((a) => a.type === "DANGER");
      expect(dangerAlert).toBeDefined();
      expect(dangerAlert?.message).toContain("Caixa projetado negativo em");

      // Deve alertar capacidade segura
      const capAlert = alerts.find((a) => a.id === "safe-capacity");
      expect(capAlert).toBeDefined();
    });
  });

  describe("Composição de Entradas e Saídas", () => {
    it("classifica corretamente origens e categorias", () => {
      const comp = calculateCompositions(
        [{ amount: 10000, dueDate: "2026-11-10" }],
        [
          { amount: 5000, dueDate: "2026-11-12", source: "CARD" },
          { amount: 3000, dueDate: "2026-11-15", source: "MANUAL" },
        ],
        [{ amount: 8000, dueDate: "2026-11-20", category: "DAS / ICMS" }],
        [{ amount: 4000, dueDate: "2026-11-25", category: "Aluguel Galpão" }],
      );

      expect(comp.inflowsByOrigin.tagplus).toBe(10000);
      expect(comp.inflowsByOrigin.card).toBe(5000);
      expect(comp.inflowsByOrigin.manual).toBe(3000);

      expect(comp.outflowsByCategory.taxes).toBe(8000);
      expect(comp.outflowsByCategory.fixedCosts).toBe(4000);
    });
  });

  describe("Projeção de 30 dias", () => {
    it("soma apenas entradas e saídas com vencimento em até 30 dias", () => {
      const p30 = calculateProjectedBalance30Days(
        50000,
        "2026-11-01",
        [
          { amount: 10000, dueDate: "2026-11-15" }, // dentro de 30 dias
          { amount: 20000, dueDate: "2027-01-15" }, // fora de 30 dias
        ],
        [
          { amount: 5000, dueDate: "2026-11-20" }, // dentro de 30 dias
          { amount: 30000, dueDate: "2027-02-15" }, // fora de 30 dias
        ],
      );

      // 50k + 10k - 5k = 55k
      expect(p30).toBe(55000);
    });
  });
});

describe("Cockpit Financeiro — Service & Preservação de Histórico de Saldos", () => {
  function createMockRepo(): CockpitRepository {
    const balances: FinancialAccountBalanceDto[] = [
      {
        id: "bal-1",
        name: "Bradesco",
        accountType: "CHECKING",
        balance: 40000,
        referenceDate: "2026-11-20",
        notes: null,
        createdAt: "2026-11-20T10:00:00Z",
        updatedAt: "2026-11-20T10:00:00Z",
      },
      {
        id: "bal-2",
        name: "Bradesco",
        accountType: "CHECKING",
        balance: 45000,
        referenceDate: "2026-11-21", // Mais recente
        notes: null,
        createdAt: "2026-11-21T10:00:00Z",
        updatedAt: "2026-11-21T10:00:00Z",
      },
      {
        id: "bal-3",
        name: "Inter",
        accountType: "CHECKING",
        balance: 30000,
        referenceDate: "2026-11-21",
        notes: null,
        createdAt: "2026-11-21T10:00:00Z",
        updatedAt: "2026-11-21T10:00:00Z",
      },
    ];

    const manualReceivables: ManualReceivableDto[] = [
      {
        id: "rec-1",
        description: "Cartão Stone",
        source: "CARD",
        amount: 25000,
        dueDate: "2026-11-25",
        status: "OPEN",
        confidence: "CONFIRMED",
        notes: null,
        createdAt: "2026-11-20T10:00:00Z",
        updatedAt: "2026-11-20T10:00:00Z",
      },
    ];

    const manualPayables: ManualPayableDto[] = [
      {
        id: "pay-1",
        description: "Empréstimo Giro",
        category: "LOANS",
        amount: 10000,
        dueDate: "2026-11-28",
        status: "OPEN",
        confidence: "CONFIRMED",
        notes: null,
        createdAt: "2026-11-20T10:00:00Z",
        updatedAt: "2026-11-20T10:00:00Z",
      },
    ];

    let settings: FinancialCockpitSettingsDto = {
      minimumReserve: 50000,
      projectionHorizonMonths: 6,
      defaultFixedCostEstimate: 0,
      updatedAt: "2026-11-20T10:00:00Z",
    };

    return {
      async getLatestAccountBalances() {
        // Ordena e pega o mais recente de cada nome
        const sorted = [...balances].sort((a, b) =>
          b.referenceDate.localeCompare(a.referenceDate),
        );
        const map = new Map<string, FinancialAccountBalanceDto>();
        for (const b of sorted) {
          if (!map.has(b.name.toLowerCase())) {
            map.set(b.name.toLowerCase(), b);
          }
        }
        return Array.from(map.values());
      },
      async getAllAccountBalancesHistory() {
        return balances;
      },
      async createAccountBalance(input) {
        const item: FinancialAccountBalanceDto = {
          id: `bal-${balances.length + 1}`,
          name: input.name,
          accountType: input.accountType || "CHECKING",
          balance: input.balance,
          referenceDate: input.referenceDate || "2026-11-22",
          notes: input.notes ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        balances.push(item);
        return item;
      },
      async getManualReceivables(status) {
        return status
          ? manualReceivables.filter((r) => r.status === status)
          : manualReceivables;
      },
      async createManualReceivable(input) {
        const item: ManualReceivableDto = {
          id: `rec-${manualReceivables.length + 1}`,
          description: input.description,
          source: input.source || "MANUAL",
          amount: input.amount,
          dueDate: input.dueDate,
          status: input.status || "OPEN",
          confidence: input.confidence || "EXPECTED",
          notes: input.notes ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        manualReceivables.push(item);
        return item;
      },
      async updateManualReceivable(id, input) {
        const item = manualReceivables.find((r) => r.id === id);
        if (!item) throw new Error("Not found");
        if (input.description) item.description = input.description;
        if (input.amount) item.amount = input.amount;
        if (input.status) item.status = input.status;
        return item;
      },
      async deleteManualReceivable(id) {
        const idx = manualReceivables.findIndex((r) => r.id === id);
        if (idx >= 0) manualReceivables.splice(idx, 1);
      },
      async getManualPayables(status) {
        return status
          ? manualPayables.filter((p) => p.status === status)
          : manualPayables;
      },
      async createManualPayable(input) {
        const item: ManualPayableDto = {
          id: `pay-${manualPayables.length + 1}`,
          description: input.description,
          category: input.category || "OTHER",
          amount: input.amount,
          dueDate: input.dueDate,
          status: input.status || "OPEN",
          confidence: input.confidence || "EXPECTED",
          notes: input.notes ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        manualPayables.push(item);
        return item;
      },
      async updateManualPayable(id, input) {
        const item = manualPayables.find((p) => p.id === id);
        if (!item) throw new Error("Not found");
        if (input.description) item.description = input.description;
        if (input.amount) item.amount = input.amount;
        if (input.status) item.status = input.status;
        return item;
      },
      async deleteManualPayable(id) {
        const idx = manualPayables.findIndex((p) => p.id === id);
        if (idx >= 0) manualPayables.splice(idx, 1);
      },
      async getSettings() {
        return settings;
      },
      async updateSettings(input) {
        settings = {
          ...settings,
          ...input,
          updatedAt: new Date().toISOString(),
        };
        return settings;
      },
      async getAutomaticReceivables() {
        return [{ amount: 15000, dueDate: "2026-11-27" }];
      },
      async getAutomaticPayables() {
        return [{ amount: 12000, dueDate: "2026-11-28", category: "FORNECEDOR" }];
      },
    };
  }

  it("consolida saldos ativos somando apenas o registro mais recente de cada conta", async () => {
    const repo = createMockRepo();
    const service = createCockpitService(repo);

    const overview = await service.getOverview(6);

    // Bradesco mais recente = 45.000 (o de 40.000 é histórico)
    // Inter mais recente = 30.000
    // Total caixa disponível = 75.000
    expect(overview.availableCash).toBe(75000);
    expect(overview.activeBalances.length).toBe(2);

    // Histórico completo possui 3 registros
    const history = await service.getAccountBalancesHistory();
    expect(history.length).toBe(3);
  });

  it("calcula KPIs consolidados e combina recebíveis/pagamentos automáticos com manuais", async () => {
    const repo = createMockRepo();
    const service = createCockpitService(repo);

    const overview = await service.getOverview(6);

    // Automático 15k + Manual 25k = 40k
    expect(overview.automaticReceivables).toBe(15000);
    expect(overview.manualReceivables).toBe(25000);
    expect(overview.totalReceivables).toBe(40000);

    // Automático 12k + Manual 10k = 22k
    expect(overview.automaticPayables).toBe(12000);
    expect(overview.manualPayables).toBe(10000);
    expect(overview.totalPayables).toBe(22000);

    // Reserva mínima e capacidade segura
    expect(overview.minimumReserve).toBe(50000);
    expect(overview.safeInvestmentCapacity).toBeGreaterThan(0);
  });
});

describe("Cockpit Financeiro — Rotas Fastify (API Contract)", () => {
  it("responde 200 para GET /financial/cockpit/overview", async () => {
    const app = Fastify();
    const balances: FinancialAccountBalanceDto[] = [
      {
        id: "1",
        name: "Banco do Brasil",
        accountType: "CHECKING",
        balance: 60000,
        referenceDate: "2026-11-21",
        notes: null,
        createdAt: "2026-11-21T00:00:00Z",
        updatedAt: "2026-11-21T00:00:00Z",
      },
    ];

    const repo: CockpitRepository = {
      getLatestAccountBalances: async () => balances,
      getAllAccountBalancesHistory: async () => balances,
      createAccountBalance: async () => balances[0],
      getManualReceivables: async () => [],
      createManualReceivable: async () => ({} as any),
      updateManualReceivable: async () => ({} as any),
      deleteManualReceivable: async () => {},
      getManualPayables: async () => [],
      createManualPayable: async () => ({} as any),
      updateManualPayable: async () => ({} as any),
      deleteManualPayable: async () => {},
      getSettings: async () => ({
        minimumReserve: 50000,
        projectionHorizonMonths: 6,
        fixedCostWindowMonths: 3,
        defaultFixedCostEstimate: 0,
        updatedAt: "2026-11-21T00:00:00Z",
      }),
      updateSettings: async () => ({} as any),
      getAutomaticReceivables: async () => [],
      getAutomaticPayables: async () => [],
    };

    const service = createCockpitService(repo);
    registerCockpitRoutes(app, service);

    const res = await app.inject({
      method: "GET",
      url: "/financial/cockpit/overview",
    });

    expect(res.statusCode).toBe(200);
    const json = JSON.parse(res.payload);
    expect(json.availableCash).toBe(60000);
    expect(json.minimumReserve).toBe(50000);
    expect(json.safeInvestmentCapacity).toBe(10000);
    expect(Array.isArray(json.projectedFlow)).toBe(true);
  });

  it("responde 200 para POST /financial/cockpit/simulate", async () => {
    const app = Fastify();
    const balances: FinancialAccountBalanceDto[] = [
      {
        id: "1",
        name: "Caixa",
        accountType: "CASH",
        balance: 80000,
        referenceDate: "2026-11-21",
        notes: null,
        createdAt: "2026-11-21T00:00:00Z",
        updatedAt: "2026-11-21T00:00:00Z",
      },
    ];

    const repo: CockpitRepository = {
      getLatestAccountBalances: async () => balances,
      getAllAccountBalancesHistory: async () => balances,
      createAccountBalance: async () => balances[0],
      getManualReceivables: async () => [],
      createManualReceivable: async () => ({} as any),
      updateManualReceivable: async () => ({} as any),
      deleteManualReceivable: async () => {},
      getManualPayables: async () => [],
      createManualPayable: async () => ({} as any),
      updateManualPayable: async () => ({} as any),
      deleteManualPayable: async () => {},
      getSettings: async () => ({
        minimumReserve: 50000,
        projectionHorizonMonths: 6,
        fixedCostWindowMonths: 3,
        defaultFixedCostEstimate: 0,
        updatedAt: "2026-11-21T00:00:00Z",
      }),
      updateSettings: async () => ({} as any),
      getAutomaticReceivables: async () => [],
      getAutomaticPayables: async () => [],
    };

    const service = createCockpitService(repo);
    registerCockpitRoutes(app, service);

    const res = await app.inject({
      method: "POST",
      url: "/financial/cockpit/simulate",
      payload: {
        amount: 20000,
        date: "2026-11-25",
        type: "ESTOQUE",
      },
    });

    expect(res.statusCode).toBe(200);
    const json = JSON.parse(res.payload);
    expect(json.investmentAmount).toBe(20000);
    expect(json.riskLevel).toBe("SAFE");
    expect(json.reservePreserved).toBe(true);
  });
});

describe("Cockpit Financeiro V2 — Fontes Correntes, Contas, Vencidos e Custo Fixo Automático", () => {
  it("filtra apenas TAGPLUS_CURRENT em getAutomaticReceivables e getAutomaticPayables (exclui HUSTLER_LEGACY_DUMP)", async () => {
    const capturedWheres: any[] = [];
    const mockPrisma: any = {
      financialBudgetPlan: {
        findMany: async () => [{ sourceId: "19", description: "Compras" }],
      },
      financialRecord: {
        findMany: async (args: any) => {
          capturedWheres.push(args.where);
          if (args.where.type === "ENTRADA") {
            return [
              {
                id: "rec-1",
                sourceId: "11500",
                totalAmount: 1000,
                originalAmount: 1000,
                dueDate: new Date("2026-12-15T00:00:00Z"),
                description: "NF-e 2910",
                documentNumber: "2910",
                entityName: "Cliente Atual",
                installmentNumber: 1,
                installmentCount: 2,
                sourceSystem: "TAGPLUS_CURRENT",
              },
            ];
          }
          return [
            {
              id: "pay-1",
              sourceId: "11600",
              type: "SAIDA",
              isTransfer: false,
              totalAmount: 500,
              originalAmount: 500,
              dueDate: new Date("2026-12-18T00:00:00Z"),
              description: "Aluguel Galpão",
              documentNumber: null,
              entityName: null,
              budgetPlanSourceId: "8",
              installmentNumber: null,
              installmentCount: null,
              sourceSystem: "TAGPLUS_CURRENT",
              operationUnit: "NINECLOUDS",
            },
          ];
        },
      },
    };

    const repo = createPrismaCockpitRepository(mockPrisma);
    const recs = await repo.getAutomaticReceivables("2027-05-31");
    const pays = await repo.getAutomaticPayables("2027-05-31");

    expect(capturedWheres[0].sourceSystem).toBe("TAGPLUS_CURRENT");
    expect(capturedWheres[0].type).toBe("ENTRADA");
    expect(capturedWheres[0].isConfirmed).toBe(false);
    expect(capturedWheres[0].sourcePresent).toBe(true);
    expect(capturedWheres[0].isTransfer).toBe(false);

    expect(capturedWheres[1].sourceSystem).toBe("TAGPLUS_CURRENT");
    expect(capturedWheres[1].type).toBe("SAIDA");
    expect(capturedWheres[1].isConfirmed).toBe(false);
    expect(capturedWheres[1].sourcePresent).toBe(true);
    expect(capturedWheres[1].isTransfer).toBe(false);

    expect(recs).toHaveLength(1);
    expect(recs[0]?.sourceSystem).toBe("TAGPLUS_CURRENT");
    expect(pays).toHaveLength(1);
    expect(pays[0]?.isFixedOperational).toBe(true);
  });

  it("retorna últimas posições por conta configurável e edição inline preserva histórico (sem sobrescrever)", async () => {
    const accountsStore: any[] = [
      {
        id: "acc-inter",
        name: "Inter",
        type: "BANK",
        displayOrder: 1,
        active: true,
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-01T00:00:00Z"),
      },
      {
        id: "acc-c6",
        name: "C6",
        type: "BANK",
        displayOrder: 2,
        active: true,
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-01T00:00:00Z"),
      },
    ];
    const balancesStore: any[] = [
      {
        id: "b-1",
        accountId: "acc-inter",
        name: "Inter",
        accountType: "BANK",
        balance: 39332.32,
        referenceDate: new Date("2026-11-21T00:00:00Z"),
        notes: "Inicial",
        createdAt: new Date("2026-11-22T00:00:00Z"),
        updatedAt: new Date("2026-11-22T00:00:00Z"),
      },
      {
        id: "b-2",
        accountId: "acc-c6",
        name: "C6",
        accountType: "BANK",
        balance: 1862.17,
        referenceDate: new Date("2026-12-09T00:00:00Z"),
        notes: null,
        createdAt: new Date("2026-12-10T01:00:00Z"),
        updatedAt: new Date("2026-12-10T01:00:00Z"),
      },
    ];

    const mockPrisma: any = {
      financialAccount: {
        findMany: async () => [...accountsStore].sort((a, b) => a.displayOrder - b.displayOrder),
        findUnique: async ({ where }: any) =>
          accountsStore.find((a) => a.id === where.id) ?? null,
        create: async ({ data }: any) => {
          const row = {
            id: `acc-${accountsStore.length + 1}`,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          accountsStore.push(row);
          return row;
        },
        update: async ({ where, data }: any) => {
          const idx = accountsStore.findIndex((a) => a.id === where.id);
          accountsStore[idx] = { ...accountsStore[idx], ...data };
          return accountsStore[idx];
        },
      },
      financialAccountBalance: {
        findMany: async () =>
          [...balancesStore].sort(
            (a, b) =>
              b.referenceDate.getTime() - a.referenceDate.getTime() ||
              b.createdAt.getTime() - a.createdAt.getTime(),
          ),
        create: async ({ data }: any) => {
          const row = {
            id: `b-${balancesStore.length + 1}`,
            ...data,
            createdAt: new Date("2026-12-10T03:00:00Z"),
            updatedAt: new Date("2026-12-10T03:00:00Z"),
          };
          balancesStore.push(row);
          return row;
        },
      },
    };

    const repo = createPrismaCockpitRepository(mockPrisma);

    // Inline update on Inter inserts a NEW row without overwriting b-1
    await repo.createAccountBalance({
      accountId: "acc-inter",
      name: "Inter",
      balance: 33032.77,
      referenceDate: "2026-12-09",
      notes: "Conferido extrato",
    });

    const history = await repo.getAllAccountBalancesHistory();
    expect(history).toHaveLength(3); // Historical record b-1 preserved!

    const latest = await repo.getLatestAccountBalances();
    expect(latest.map((l) => l.name)).toEqual(["Inter", "C6"]); // Ordered by displayOrder
    expect(latest[0]?.balance).toBe(33032.77);
    expect(latest[1]?.balance).toBe(1862.17);
  });

  it("classifica títulos vencidos TAGPLUS_CURRENT como VENCIDOS no drilldown e respeita parcelas por dueDate", () => {
    const items = [
      {
        id: "r1",
        sourceId: "10471",
        amount: 696.66,
        dueDate: "2026-11-15",
        source: "TAGPLUS",
        sourceSystem: "TAGPLUS_CURRENT",
        entityName: "BLEND SHOP",
        description: "NF-e 2751",
        documentNumber: "2751",
      },
      {
        id: "r2",
        sourceId: "11500",
        amount: 1000,
        dueDate: "2026-12-20",
        source: "TAGPLUS",
        sourceSystem: "TAGPLUS_CURRENT",
        entityName: "CLIENTE A",
        description: "Parcela 1/2",
        installmentNumber: 1,
        installmentCount: 2,
      },
      {
        id: "r3",
        sourceId: "11501",
        amount: 1000,
        dueDate: "2027-01-20",
        source: "TAGPLUS",
        sourceSystem: "TAGPLUS_CURRENT",
        entityName: "CLIENTE A",
        description: "Parcela 2/2",
        installmentNumber: 2,
        installmentCount: 2,
      },
    ];

    const dd = buildDrilldown(items, "2026-12-10", "RECEIVABLES");
    expect(dd.overdueCount).toBe(1);
    expect(dd.overdueAmount).toBe(696.66);
    expect(dd.currentMonthAmount).toBe(1000);
    expect(dd.futureMonthsAmount).toBe(1000);
    expect(dd.groups.map((g) => g.bucketKey)).toEqual([
      "OVERDUE",
      "2026-12",
      "2027-01",
    ]);
    expect(dd.groups[0]?.label).toBe("Vencidos");
    expect(dd.groups[0]?.items[0]?.status).toBe("OVERDUE");
    expect(dd.groups[1]?.subtotal).toBe(1000);
    expect(dd.groups[2]?.subtotal).toBe(1000);
  });

  it("calcula corretamente média automática de custo fixo 3M e 6M somente em meses completos comparáveis", () => {
    const mkMonth = (month: string, partner: number, marketing: number) => [
      { month, category: "OPERATING_PARTNER_COMPENSATION" as const, amount: partner, isConfirmed: true },
      { month, category: "OPERATING_PERSONNEL" as const, amount: 500, isConfirmed: true },
      { month, category: "OPERATING_OCCUPANCY" as const, amount: 1500, isConfirmed: true },
      { month, category: "OPERATING_ACCOUNTING" as const, amount: 700, isConfirmed: true },
      { month, category: "OPERATING_MARKETING" as const, amount: marketing, isConfirmed: true },
      // Must be excluded:
      { month, category: "INVENTORY_PURCHASE" as const, amount: 25000, isConfirmed: true },
      { month, category: "TRANSFER" as const, amount: 5000, isConfirmed: true },
      { month, category: "LOAN_PRINCIPAL" as const, amount: 3000, isConfirmed: true },
    ];

    const items = [
      // Incomplete month (missing accounting) — must be ignored
      { month: "2026-07", category: "OPERATING_PARTNER_COMPENSATION" as const, amount: 6000, isConfirmed: true },
      // Complete comparable months:
      // 2026-08 total = 6000 + 500 + 1500 + 700 + 3300 = 12000
      ...mkMonth("2026-08", 6000, 3300),
      // 2026-09 total = 6000 + 500 + 1500 + 700 + 2300 = 11000
      ...mkMonth("2026-09", 6000, 2300),
      // 2026-10 total = 6000 + 500 + 1500 + 700 + 1300 = 10000
      ...mkMonth("2026-10", 6000, 1300),
      // 2026-11 total = 6000 + 500 + 1500 + 700 + 300 = 9000
      ...mkMonth("2026-11", 6000, 300),
      // Current month paid fixed = 1500
      { month: "2026-12", category: "OPERATING_OCCUPANCY" as const, amount: 1500, isConfirmed: true },
    ];

    const model3m = calculateHistoricalFixedCostAverages(items, "2026-12", 3);
    // 3M = (11000 + 10000 + 9000) / 3 = 10000
    expect(model3m.average3m).toBe(10000);
    expect(model3m.activeAverage).toBe(10000);
    expect(model3m.monthsUsed3m).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(model3m.paidFixedCurrentMonth).toBe(1500);

    const model6m = calculateHistoricalFixedCostAverages(items, "2026-12", 6);
    // 6M uses the 4 complete comparable months available: (12000+11000+10000+9000)/4 = 10500
    expect(model6m.average6m).toBe(10500);
    expect(model6m.activeAverage).toBe(10500);
    expect(model6m.monthsUsed6m).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
  });

  it("complemento de custo fixo NUNCA duplica despesas fixas já lançadas e capacidade usa novo fluxo", () => {
    // Média = 20.000; Mês 0 já tem 7.000 de fixo lançado + 3.000 de estoque; Mês 1 tem 22.000 de fixo lançado; Mês 2 tem 0 fixo lançado
    const flow = calculateProjectedFlow({
      availableCash: 80000,
      horizonMonths: 3,
      referenceDate: "2026-12-10",
      automaticReceivables: [
        { amount: 15000, dueDate: "2026-12-20", source: "TAGPLUS" },
      ],
      manualReceivables: [],
      automaticPayables: [
        {
          amount: 7000,
          dueDate: "2026-12-15",
          dreCategory: "OPERATING_PARTNER_COMPENSATION",
          isFixedOperational: true,
        },
        {
          amount: 3000,
          dueDate: "2026-12-20",
          dreCategory: "INVENTORY_PURCHASE",
          isFixedOperational: false,
        },
        {
          amount: 22000,
          dueDate: "2027-01-15",
          dreCategory: "OPERATING_PARTNER_COMPENSATION",
          isFixedOperational: true,
        },
      ],
      manualPayables: [],
      defaultFixedCostEstimate: 0,
      recentFixedCostAverage: 20000,
      paidFixedCurrentMonth: 0,
      minimumReserve: 50000,
    });

    // Dez/2026: conhecidos = 10k (7k fixo + 3k estoque); complemento = MAX(20k - 7k, 0) = 13k (NUNCA 27k!)
    expect(flow[0]?.knownFixedOperationalOutflows).toBe(7000);
    expect(flow[0]?.estimatedFixedCostComplement).toBe(13000);
    expect(flow[0]?.totalProjectedFixedCost).toBe(20000);
    expect(flow[0]?.totalOutflows).toBe(23000); // 10k conhecidos + 13k complemento
    // Saldo Dez = 80k + 15k - 23k = 72k
    expect(flow[0]?.finalBalance).toBe(72000);

    // Jan/2027: fixo já conhecido (22k) > média (20k) => complemento = 0!
    expect(flow[1]?.knownFixedOperationalOutflows).toBe(22000);
    expect(flow[1]?.estimatedFixedCostComplement).toBe(0);
    expect(flow[1]?.totalOutflows).toBe(22000);
    // Saldo Jan = 72k - 22k = 50k
    expect(flow[1]?.finalBalance).toBe(50000);

    // Fev/2027: fixo conhecido = 0 => complemento = 20k
    expect(flow[2]?.estimatedFixedCostComplement).toBe(20000);
    // Saldo Fev = 50k - 20k = 30k
    expect(flow[2]?.finalBalance).toBe(30000);

    // Capacidade usando novo fluxo: minBalance = 30k < reserva 50k => safeCapacity = 0
    const minBal = Math.min(...flow.map((f) => f.finalBalance));
    const caps = calculateInvestmentCapacities(minBal, 50000);
    expect(caps.safeCapacity).toBe(0);
    expect(caps.layers.projectedFlowSafeLimit).toBe(0);
    expect(caps.layers.guaranteedCapacity).toBeNull();
    expect(caps.layers.probableCapacity).toBeNull();
    expect(caps.layers.theoreticalCapacity).toBe(30000);
  });
});
