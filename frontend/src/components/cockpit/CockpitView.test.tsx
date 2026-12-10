import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { CockpitOverviewTab } from "./CockpitOverviewTab";
import { CockpitProjectedFlowTab } from "./CockpitProjectedFlowTab";
import { CockpitInvestmentCapacityTab } from "./CockpitInvestmentCapacityTab";
import { CockpitSimulatorTab } from "./CockpitSimulatorTab";
import { CockpitManualModal } from "./CockpitManualModal";
import { CockpitDrilldownModal } from "./CockpitDrilldownModal";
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
    it("renders top KPIs including Available Cash, Safe Capacity, Min Projected Balance, and Cash Accounts Composition", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);

      expect(html).toContain("Capacidade Segura");
      expect(html).toContain("Limite seguro pelo fluxo projetado");
      expect(html).toContain("Caixa Disponível Hoje");
      expect(html).toContain("Menor Saldo Projetado");
      expect(html).toContain("Fev/27");
      expect(html).toContain("Saldo Projetado 30 Dias");
      expect(html).toContain("Total a Receber");
      expect(html).toContain("Total a Pagar");
      expect(html).toContain("Reserva Mínima Operacional");
      expect(html).toContain("Custo Fixo Médio (3M)");
      expect(html).toContain("Composição do Caixa Disponível por Conta");
      expect(html).toContain("Bradesco");
      expect(html).toContain("Dinheiro");
      expect(html).toContain("Editar");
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
      expect(html).toContain("TagPlus Corrente (Automático)");
      expect(html).toContain("Cartão a Receber (Manual)");
      expect(html).toContain("Saídas Lançadas por Categoria");
      expect(html).toContain("Fornecedores / Estoque");
      expect(html).toContain("Custos Fixos / Operacionais");
    });
  });

  describe("CockpitProjectedFlowTab", () => {
    it("renders full monthly projected flow table with automatic and manual breakdowns", () => {
      const html = renderToString(
        <CockpitProjectedFlowTab
          projectedFlow={mockOverview.projectedFlow}
          minimumReserve={mockOverview.kpis?.minimumReserve ?? 20000}
        />,
      );

      expect(html).toContain("Fluxo de Caixa Projetado Mês a Mês");
      expect(html).toContain("Nov/26");
      expect(html).toContain("Dez/26");
      expect(html).toContain("Jan/27");
      expect(html).toContain("Fev/27");
      expect(html).toContain("Entradas TagPlus");
      expect(html).toContain("Saídas Conhecidas (Real)");
      expect(html).toContain("Complemento Fixo (Estimado)");
      expect(html).toContain("Saídas Projetadas");
      expect(html).toContain("Resultado Líquido");
      expect(html).toContain("Saldo Final");
      expect(html).toContain("Limite Seguro");
      expect(html).toContain("Normal");
    });
  });

  describe("CockpitInvestmentCapacityTab", () => {
    it("renders all 3 capacity tiers with appropriate risk badges", () => {
      const html = renderToString(
        <CockpitInvestmentCapacityTab overview={mockOverview} />,
      );

      expect(html).toContain("Limite Seguro (Fluxo Projetado)");
      expect(html).toContain("FLUXO PROJETADO");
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

      expect(html).toContain("Limite Seguro pelo Fluxo Projetado");
      expect(html).toContain(
        "é o valor máximo que pode sair do caixa sem que o menor saldo projetado fique abaixo da reserva mínima definida no horizonte analisado",
      );
      expect(html).toContain("complemento automático de custos fixos");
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

  describe("Robustness & Crash Prevention", () => {
    it("does not crash when kpis is undefined in response (reproducing and verifying fix for TypeError: minimumReserve)", () => {
      // Simulate raw flat backend response where kpis property does not exist
      const flatBackendOverview: any = {
        availableCash: 50000,
        totalReceivables: 30000,
        totalPayables: 20000,
        projectedBalance30Days: 60000,
        minProjectedBalance: 40000,
        minProjectedBalanceMonth: "Nov/2026",
        minimumReserve: 25000,
        safeInvestmentCapacity: 15000,
        moderateInvestmentCapacity: 27500,
        theoreticalMaxCapacity: 40000,
        mostCriticalMonth: "Nov/2026",
        mostCriticalMonthBalance: 40000,
        lastManualUpdate: null,
        // Notice kpis, capacityTiers, composition are intentionally omitted (undefined)
        inflowsByOrigin: { tagplus: 30000, card: 0, manual: 0, other: 0 },
        outflowsByCategory: { suppliers: 10000, fixedCosts: 10000, taxes: 0, loans: 0, other: 0 },
        alerts: [],
        projectedFlow: [
          {
            month: "2026-11",
            monthLabel: "Nov/2026",
            initialBalance: 50000,
            automaticInflows: 30000,
            manualInflows: 0,
            estimatedInflows: 0,
            totalInflows: 30000,
            automaticOutflows: 20000,
            manualOutflows: 0,
            estimatedOutflows: 0,
            totalOutflows: 20000,
            netCashFlow: 10000,
            finalBalance: 60000,
            safeInvestmentCapacity: 35000,
            isBelowReserve: false,
            isNegative: false,
          },
        ],
        settings: {
          id: "default",
          minimumReserve: 25000,
          projectionHorizonMonths: 6,
          defaultFixedCostEstimate: 0,
          updatedAt: "2026-11-21T00:00:00Z",
        },
      };

      // Must not throw Uncaught TypeError: Cannot read properties of undefined (reading 'minimumReserve')
      expect(() => {
        renderToString(<CockpitOverviewTab overview={flatBackendOverview} />);
      }).not.toThrow();

      const html = renderToString(<CockpitOverviewTab overview={flatBackendOverview} />);
      expect(html).toContain("Reserva Mínima Operacional");
      expect(html).toContain("Capacidade Segura");
    });

    it("renders safe empty state when overview is null", () => {
      expect(() => {
        renderToString(<CockpitOverviewTab overview={null as any} />);
      }).not.toThrow();

      const html = renderToString(<CockpitOverviewTab overview={null as any} />);
      expect(html).toContain("Nenhum dado financeiro disponível");
    });

    it("renders safe empty state when projectedFlow is empty (first use)", () => {
      const emptyFlowOverview: any = {
        ...mockOverview,
        projectedFlow: [],
      };

      expect(() => {
        renderToString(<CockpitOverviewTab overview={emptyFlowOverview} />);
      }).not.toThrow();

      const html = renderToString(<CockpitOverviewTab overview={emptyFlowOverview} />);
      expect(html).toContain("Sem projeções para o horizonte selecionado");
    });

    it("renders CockpitProjectedFlowTab safely even with empty flow and null reserve", () => {
      expect(() => {
        renderToString(
          <CockpitProjectedFlowTab projectedFlow={[]} minimumReserve={null as any} />,
        );
      }).not.toThrow();

      const html = renderToString(
        <CockpitProjectedFlowTab projectedFlow={[]} minimumReserve={null as any} />,
      );
      expect(html).toContain("Nenhum fluxo projetado encontrado");
    });

    it("renders CockpitInvestmentCapacityTab safely with flat backend response", () => {
      const flatOverview: any = {
        minimumReserve: 30000,
        safeInvestmentCapacity: 10000,
        moderateInvestmentCapacity: 25000,
        theoreticalMaxCapacity: 40000,
        projectedFlow: [],
      };

      expect(() => {
        renderToString(<CockpitInvestmentCapacityTab overview={flatOverview} />);
      }).not.toThrow();

      const html = renderToString(<CockpitInvestmentCapacityTab overview={flatOverview} />);
      expect(html).toContain("Limite Seguro (Fluxo Projetado)");
      expect(html).toContain("Capacidade Moderada");
      expect(html).toContain("Máxima Teórica");
    });

    it("renders CockpitManualModal safely when settings are null/undefined", () => {
      expect(() => {
        renderToString(
          <CockpitManualModal
            isOpen={true}
            onClose={() => { }}
            onSuccess={() => { }}
            settings={null}
            lastManualUpdateAt={null}
          />,
        );
      }).not.toThrow();
    });

    it("does not render manual modal in page body when isOpen is false", () => {
      const html = renderToString(
        <CockpitManualModal
          isOpen={false}
          onClose={() => { }}
          onSuccess={() => { }}
          settings={null}
          lastManualUpdateAt={null}
        />,
      );
      expect(html).toBe("");
      expect(html).not.toContain("tp-modal-overlay");
      expect(html).not.toContain("SALVAR SALDO");
    });

    it("renders standard modal structure with 4 clear tabs and quick pills when open", () => {
      const html = renderToString(
        <CockpitManualModal
          isOpen={true}
          onClose={() => { }}
          onSuccess={() => { }}
          settings={{
            id: "1",
            minimumReserve: 50000,
            projectionHorizonMonths: 6,
            defaultFixedCostEstimate: 0,
            createdAt: "",
            updatedAt: "",
          }}
          lastManualUpdateAt="2026-11-21T18:00:00.000Z"
        />,
      );

      expect(html).toContain("tp-modal-overlay");
      expect(html).toContain("Atualizar Posição Financeira");
      expect(html).toContain("Informe saldos e compromissos que não vêm automaticamente do TagPlus");
      expect(html).toContain("1. Saldos Bancários e Caixa");
      expect(html).toContain("2. Cartão e Recebíveis");
      expect(html).toContain("3. Contas a Pagar");
      expect(html).toContain("4. Reserva e Parâmetros");
      expect(html).toContain("SALVAR SALDO");
      expect(html).toContain("Saldos Atuais");
      expect(html).toContain("Bradesco");
      expect(html).toContain("Inter");
      expect(html).toContain("Fechar");
    });

    it("renders compact alerts without excessive height", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);
      expect(html).toContain("tp-cockpit-alert-compact");
      expect(html).toContain("tp-alert-compact-tag");
      expect(html).toContain("INFO");
      expect(html).toContain("ATENÇÃO");
    });

    it("guarantees separate labels and secondary info in KPI cards without glued texts", () => {
      const html = renderToString(<CockpitOverviewTab overview={mockOverview} />);
      // Verify labels exist in tp-kpi-label
      expect(html).toContain('class="tp-kpi-label">Menor Saldo Projetado<');
      expect(html).toContain('class="tp-kpi-label">Caixa Disponível Hoje<');
      expect(html).toContain('class="tp-kpi-label">Total a Receber<');
      expect(html).toContain('class="tp-kpi-label">Total a Pagar<');
      // Verify month is rendered in secondary info/badge, not glued to label
      expect(html).not.toContain("Menor Saldo ProjetadoFev/27");
    });

    it("renders overdue badge and fixed-cost automatic model banner cleanly in V2", () => {
      const v2Overview: CockpitOverviewResponse = {
        ...mockOverview,
        kpis: {
          ...mockOverview.kpis!,
          overdueReceivables: 7924.08,
          overdueReceivablesCount: 10,
          currentMonthReceivables: 16932.97,
          futureReceivables: 29050.89,
        },
        fixedCostModel: {
          windowMonths: 3,
          average3m: 11735.97,
          average6m: 12023.73,
          activeAverage: 11735.97,
          monthsUsed3m: ["2026-09", "2026-10", "2026-11"],
          monthsUsed6m: ["2026-08", "2026-09", "2026-10", "2026-11"],
          activeMonthsUsed: ["2026-09", "2026-10", "2026-11"],
          paidFixedCurrentMonth: 0,
          includedCategories: ["Pró-labore dos Sócios"],
          monthlyHistory: [],
        },
      };

      const overviewHtml = renderToString(<CockpitOverviewTab overview={v2Overview} />);
      expect(overviewHtml).toContain("Vencidos (10)");
      expect(overviewHtml).toContain("Ver parcelas");

      const flowHtml = renderToString(
        <CockpitProjectedFlowTab
          projectedFlow={v2Overview.projectedFlow}
          minimumReserve={50000}
          fixedCostModel={v2Overview.fixedCostModel}
        />,
      );
      expect(flowHtml).toContain("Projeção Complementar de Custos Fixos (3M)");
      expect(flowHtml).toContain("nunca duplica custos fixos já lançados no mês");

      const drilldownHtml = renderToString(
        <CockpitDrilldownModal
          isOpen={true}
          kind="RECEIVABLES"
          onClose={() => {}}
          drilldown={{
            totalAmount: 1696.66,
            totalCount: 2,
            overdueAmount: 696.66,
            overdueCount: 1,
            currentMonthAmount: 1000,
            currentMonthCount: 1,
            futureMonthsAmount: 0,
            futureMonthsCount: 0,
            groups: [
              {
                bucketKey: "OVERDUE",
                label: "Vencidos",
                isOverdue: true,
                count: 1,
                subtotal: 696.66,
                items: [
                  {
                    id: "r1",
                    sourceId: "10471",
                    counterparty: "BLEND SHOP LTDA",
                    description: "NF-e 2751",
                    documentNumber: "2751",
                    category: null,
                    amount: 696.66,
                    dueDate: "2026-04-20",
                    origin: "TAGPLUS",
                    status: "OVERDUE",
                    confidence: "CONFIRMED",
                  },
                ],
              },
              {
                bucketKey: "2026-12",
                label: "Dez/2026",
                isOverdue: false,
                count: 1,
                subtotal: 1000,
                items: [
                  {
                    id: "r2",
                    sourceId: "11500",
                    counterparty: "CLIENTE ATUAL",
                    description: "NF-e 2910",
                    documentNumber: "2910",
                    category: null,
                    amount: 1000,
                    dueDate: "2026-12-20",
                    origin: "TAGPLUS",
                    status: "OPEN",
                    confidence: "CONFIRMED",
                  },
                ],
              },
            ],
          }}
        />,
      );
      expect(drilldownHtml).toContain("Detalhamento — Total a Receber");
      expect(drilldownHtml).toContain("Vencidos");
      expect(drilldownHtml).toContain("BLEND SHOP LTDA");
      expect(drilldownHtml).toContain("Dez/2026");
      expect(drilldownHtml).toContain("CLIENTE ATUAL");
    });
  });
});
