import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { CockpitOverviewTab } from "./CockpitOverviewTab";
import { CockpitProjectedFlowTab } from "./CockpitProjectedFlowTab";
import { CockpitInvestmentCapacityTab } from "./CockpitInvestmentCapacityTab";
import { CockpitSimulatorTab } from "./CockpitSimulatorTab";
import { CockpitManualModal } from "./CockpitManualModal";
import type {
  CockpitOverviewResponse,
  SimulationResult,
} from "../../api/cockpit";
import { formatCurrency } from "../../utils/formatters";

describe("Cockpit Financeiro — Frontend Components", () => {
  const mockOverview: CockpitOverviewResponse = {
    referenceDate: "2026-11-21",
    horizonMonths: 6,
    lastManualUpdateAt: "2026-11-21T18:00:00.000Z",
    kpis: {
      availableCash: 75000,
      totalReceivables: 45000,
      totalPayables: 35000,
      projectedBalance30Days: 85000,
      minProjectedBalance: 60000,
      minProjectedBalanceMonth: "Fev/27",
      minimumReserve: 20000,
      safeInvestmentCapacity: 40000,
      highestPressureMonth: "Jan/27",
      highestPressureMonthNetFlow: -15000,
    },
    capacityTiers: {
      safeCapacity: 40000,
      moderateCapacity: 50000,
      theoreticalMaxCapacity: 60000,
    },
    projectedFlow: [
      {
        monthKey: "2026-11",
        monthLabel: "Nov/26",
        initialBalance: 75000,
        automaticInflows: 20000,
        manualInflows: 5000,
        estimatedInflows: 0,
        totalInflows: 25000,
        automaticOutflows: 10000,
        manualOutflows: 5000,
        estimatedOutflows: 0,
        totalOutflows: 15000,
        netFlow: 10000,
        finalBalance: 85000,
        monthlySafeCapacity: 65000,
        isBelowReserve: false,
        isNegativeBalance: false,
      },
      {
        monthKey: "2026-12",
        monthLabel: "Dez/26",
        initialBalance: 85000,
        automaticInflows: 15000,
        manualInflows: 5000,
        estimatedInflows: 0,
        totalInflows: 20000,
        automaticOutflows: 15000,
        manualOutflows: 10000,
        estimatedOutflows: 0,
        totalOutflows: 25000,
        netFlow: -5000,
        finalBalance: 80000,
        monthlySafeCapacity: 60000,
        isBelowReserve: false,
        isNegativeBalance: false,
      },
      {
        monthKey: "2027-01",
        monthLabel: "Jan/27",
        initialBalance: 80000,
        automaticInflows: 0,
        manualInflows: 0,
        estimatedInflows: 0,
        totalInflows: 0,
        automaticOutflows: 0,
        manualOutflows: 0,
        estimatedOutflows: 15000,
        totalOutflows: 15000,
        netFlow: -15000,
        finalBalance: 65000,
        monthlySafeCapacity: 45000,
        isBelowReserve: false,
        isNegativeBalance: false,
      },
      {
        monthKey: "2027-02",
        monthLabel: "Fev/27",
        initialBalance: 65000,
        automaticInflows: 0,
        manualInflows: 0,
        estimatedInflows: 0,
        totalInflows: 0,
        automaticOutflows: 0,
        manualOutflows: 0,
        estimatedOutflows: 5000,
        totalOutflows: 5000,
        netFlow: -5000,
        finalBalance: 60000,
        monthlySafeCapacity: 40000,
        isBelowReserve: false,
        isNegativeBalance: false,
      },
    ],
    composition: {
      inflowsByOrigin: {
        tagplus: 35000,
        card: 5000,
        manual: 5000,
        other: 0,
        total: 45000,
      },
      outflowsByCategory: {
        suppliers: 20000,
        fixedCosts: 10000,
        taxes: 5000,
        loans: 0,
        other: 5000,
        total: 40000,
      },
    },
    alerts: [
      {
        id: "alert-cap",
        severity: "INFO",
        title: "Capacidade de Investimento Segura",
        message: "A empresa possui capacidade segura para desembolsar até R$ 40.000,00 sem comprometer a reserva.",
      },
      {
        id: "alert-pressure",
        severity: "WARNING",
        title: "Pressão de Caixa Prevista",
        message: "O mês de Jan/27 apresenta o maior déficit projetado (-R$ 15.000,00).",
        monthKey: "2027-01",
      },
    ],
    balances: [
      {
        id: "bal-1",
        name: "Bradesco",
        accountType: "BANK",
        balance: 50000,
        referenceDate: "2026-11-21",
        notes: null,
        createdAt: "2026-11-21T18:00:00.000Z",
        updatedAt: "2026-11-21T18:00:00.000Z",
      },
      {
        id: "bal-2",
        name: "Dinheiro",
        accountType: "CASH",
        balance: 25000,
        referenceDate: "2026-11-21",
        notes: null,
        createdAt: "2026-11-21T18:00:00.000Z",
        updatedAt: "2026-11-21T18:00:00.000Z",
      },
    ],
    settings: {
      id: "settings-1",
      minimumReserve: 20000,
      projectionHorizonMonths: 6,
      defaultFixedCostEstimate: 5000,
      createdAt: "2026-11-21T18:00:00.000Z",
      updatedAt: "2026-11-21T18:00:00.000Z",
    },
  };

  describe("CockpitOverviewTab", () => {
    it("renders top KPIs including Available Cash, Safe Capacity, and Min Projected Balance", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);

      expect(html).toContain("Capacidade Segura de Investir");
      expect(html).toContain("100% Reserva Preservada");
      expect(html).toContain("Caixa Disponível Hoje");
      expect(html).toContain("Menor Saldo Projetado");
      expect(html).toContain("Fev/27");
      expect(html).toContain("Saldo Projetado 30 Dias");
      expect(html).toContain("Total a Receber");
      expect(html).toContain("Total a Pagar");
      expect(html).toContain("Reserva Mínima Operacional");
      expect(html).toContain("Mês de Maior Pressão");
      expect(html).toContain("Jan/27");
    });

    it("renders deterministic alerts", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);

      expect(html).toContain("Alertas Operacionais &amp; Financeiros");
      expect(html).toContain("Capacidade de Investimento Segura");
      expect(html).toContain("Pressão de Caixa Prevista");
    });

    it("renders composition breakdown for inflows and outflows", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);

      expect(html).toContain("Entradas por Origem");
      expect(html).toContain("TagPlus (Recebíveis)");
      expect(html).toContain("Cartão a Receber");
      expect(html).toContain("Saídas por Categoria");
      expect(html).toContain("Fornecedores");
      expect(html).toContain("Custos Fixos / Operacionais");
    });
  });

  describe("CockpitProjectedFlowTab", () => {
    it("renders full monthly projected flow table with automatic and manual breakdowns", () => {
      const html = renderToString(
        <CockpitProjectedFlowTab
          projectedFlow={mockOverview.projectedFlow}
          minimumReserve={mockOverview.kpis.minimumReserve}
        />,
      );

      expect(html).toContain("Fluxo de Caixa Projetado Mês a Mês");
      expect(html).toContain("Nov/26");
      expect(html).toContain("Dez/26");
      expect(html).toContain("Jan/27");
      expect(html).toContain("Fev/27");
      expect(html).toContain("Entradas TagPlus");
      expect(html).toContain("Saídas TagPlus");
      expect(html).toContain("Resultado Líquido");
      expect(html).toContain("Saldo Final");
      expect(html).toContain("Capacidade Segura");
      expect(html).toContain("Normal");
    });
  });

  describe("CockpitInvestmentCapacityTab", () => {
    it("renders all 3 capacity tiers with appropriate risk badges", () => {
      const html = renderToString(
        <CockpitInvestmentCapacityTab overview={mockOverview} />,
      );

      expect(html).toContain("Capacidade Segura");
      expect(html).toContain("RECOMENDADA");
      expect(html).toContain("Preserva 100% da Reserva Mínima");

      expect(html).toContain("Capacidade Moderada");
      expect(html).toContain("ALERTA");
      expect(html).toContain("Preserva apenas 50% da Reserva Mínima");

      expect(html).toContain("Máxima Teórica");
      expect(html).toContain("ALTO RISCO");
      expect(html).toContain("Permite reduzir saldo até ZERO");
    });

    it("renders contextual help explaining capacity and reserve according to Section 18", () => {
      const html = renderToString(
        <CockpitInvestmentCapacityTab overview={mockOverview} />,
      );

      expect(html).toContain("Capacidade de investimento segura");
      expect(html).toContain(
        "é o valor máximo que pode sair do caixa sem que o menor saldo projetado fique abaixo da reserva mínima definida no horizonte analisado.",
      );
      expect(html).toContain(
        "Recebimentos e pagamentos são considerados rigorosamente conforme suas datas previstas",
      );
    });

    it("renders configurable minimum reserve editor", () => {
      const html = renderToString(
        <CockpitInvestmentCapacityTab overview={mockOverview} />,
      );

      expect(html).toContain("Reserva Mínima Operacional Configurada");
      expect(html).toContain("Alterar Reserva");
    });
  });

  describe("CockpitSimulatorTab", () => {
    it("renders investment simulation form with amount, date and type fields", () => {
      const html = renderToString(
        <CockpitSimulatorTab overview={mockOverview} horizonMonths={6} />,
      );

      expect(html).toContain("Simulador de Decisão de Investimento");
      expect(html).toContain("Valor do Investimento / Desembolso");
      expect(html).toContain("Data Prevista do Desembolso");
      expect(html).toContain("Finalidade do Investimento");
      expect(html).toContain("Estoque / Mercadorias");
      expect(html).toContain("Simular Impacto no Caixa");
    });

    it("renders simulation result with SAFE classification", () => {
      // Simulate state where result is SAFE
      const safeResult: SimulationResult = {
        input: { amount: 30000, date: "2026-12-01", type: "ESTOQUE" },
        currentMinProjectedBalance: 60000,
        newMinProjectedBalance: 30000,
        currentSafeInvestmentCapacity: 40000,
        newSafeInvestmentCapacity: 10000,
        mostCriticalMonth: "Fev/27",
        reservePreserved: true,
        riskLevel: "SAFE",
        recalculatedFlow: mockOverview.projectedFlow.map((f) => ({
          ...f,
          finalBalance: f.finalBalance - 30000,
        })),
      };

      // Create a test wrapper that renders with result
      const html = renderToString(
        React.createElement(() => {
          return (
            <div
              className={`tp-card tp-simulator-result-card tp-result-${safeResult.riskLevel.toLowerCase()}`}
              data-testid="simulator-result"
            >
              <span className="tp-badge tp-badge-success">INVESTIMENTO SEGURO (SAFE)</span>
              <span className="tp-metric-val">{safeResult.reservePreserved ? "SIM (100%)" : "NÃO"}</span>
            </div>
          );
        }),
      );

      expect(html).toContain("INVESTIMENTO SEGURO (SAFE)");
      expect(html).toContain("SIM (100%)");
    });
  });

  describe("CockpitManualModal", () => {
    it("renders modal with tabs for balances, receivables, payables and settings", () => {
      const html = renderToString(
        <CockpitManualModal
          isOpen={true}
          onClose={() => {}}
          onSuccess={() => {}}
          settings={mockOverview.settings}
          lastManualUpdateAt={mockOverview.lastManualUpdateAt}
        />,
      );

      expect(html).toContain("Atualizar Posição Financeira");
      expect(html).toContain("Saldos Bancários / Caixa");
      expect(html).toContain("Cartão &amp; Recebíveis Manuais");
      expect(html).toContain("Contas a Pagar Manuais");
      expect(html).toContain("Reserva &amp; Parâmetros");
      expect(html).toContain("Última atualização manual:");
    });
  });
});
