import { useState, useEffect, useCallback, useRef } from "react";
import {
  Gauge,
  Calendar,
  RefreshCw,
  Edit3,
  AlertCircle,
  Clock,
  Layers,
  ArrowUpDown,
  ShieldCheck,
  Calculator,
} from "lucide-react";
import {
  fetchCockpitOverview,
  updateCockpitSettings,
  type CockpitOverviewResponse,
  type FixedCostWindowMonths,
  type UpdateCockpitSettingsInput,
} from "../../api/cockpit";
import { CockpitOverviewTab } from "./CockpitOverviewTab";
import { CockpitProjectedFlowTab } from "./CockpitProjectedFlowTab";
import { CockpitInvestmentCapacityTab } from "./CockpitInvestmentCapacityTab";
import { CockpitSimulatorTab } from "./CockpitSimulatorTab";
import { CockpitManualModal } from "./CockpitManualModal";

export type CockpitTab = "overview" | "flow" | "capacity" | "simulator";

interface CockpitViewProps {
  initialTab?: CockpitTab;
}

export function CockpitView({ initialTab = "overview" }: CockpitViewProps) {
  const [activeTab, setActiveTab] = useState<CockpitTab>(initialTab);
  const [horizonMonths, setHorizonMonths] = useState<number>(6);
  const [fixedCostWindowMonths, setFixedCostWindowMonths] =
    useState<FixedCostWindowMonths>(3);

  const [overview, setOverview] = useState<CockpitOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(
    async (isBackground = false) => {
      if (isBackground) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const data = await fetchCockpitOverview(
          horizonMonths,
          fixedCostWindowMonths,
        );
        if (isMountedRef.current) {
          setOverview(data);
        }
      } catch (err: unknown) {
        if (isMountedRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          setError(msg);
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [horizonMonths, fixedCostWindowMonths],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const handleUpdateSettings = async (settings: UpdateCockpitSettingsInput) => {
    await updateCockpitSettings(settings);
    await loadData(true);
  };

  const handleManualSuccess = () => {
    void loadData(true);
  };

  return (
    <section
      className="tp-dashboard-section tp-cockpit-module"
      aria-label="Cockpit Financeiro"
      data-testid="cockpit-module"
    >
      {/* ========================================================
          COCKPIT HEADER
          ======================================================== */}
      <div className="tp-cockpit-header">
        <div className="tp-cockpit-header-main">
          <div className="tp-cockpit-title-wrap">
            <span className="tp-section-icon-badge">
              <Gauge size={16} />
            </span>
            <div>
              <h2 className="tp-cockpit-title">Cockpit Financeiro</h2>
              <p className="tp-cockpit-subtitle">
                Gestão integrada de liquidez, fluxo de caixa projetado e capacidade de
                investimento segura
              </p>
            </div>
          </div>
        </div>

        <div className="tp-cockpit-header-actions">
          {/* Last manual update badge */}
          <div
            className="tp-cockpit-last-update"
            title="Data e hora da última movimentação manual registrada"
          >
            <Clock size={13} className="tp-text-muted" />
            <span>
              Última atualização:{" "}
              <strong>
                {overview?.lastManualUpdate || overview?.lastManualUpdateAt
                  ? new Date(
                      overview.lastManualUpdate || overview.lastManualUpdateAt!,
                    ).toLocaleString("pt-BR")
                  : "Nenhuma"}
              </strong>
            </span>
          </div>

          {/* Horizon Switcher (3, 6, 12 months) */}
          <div className="tp-cockpit-horizon-selector" data-testid="horizon-selector">
            <span className="tp-horizon-label">Horizonte:</span>
            <div className="tp-horizon-btn-group">
              <button
                type="button"
                className={`tp-btn-horizon ${horizonMonths === 3 ? "is-active" : ""}`}
                onClick={() => setHorizonMonths(3)}
              >
                3M
              </button>
              <button
                type="button"
                className={`tp-btn-horizon ${horizonMonths === 6 ? "is-active" : ""}`}
                onClick={() => setHorizonMonths(6)}
              >
                6M
              </button>
              <button
                type="button"
                className={`tp-btn-horizon ${horizonMonths === 12 ? "is-active" : ""}`}
                onClick={() => setHorizonMonths(12)}
              >
                12M
              </button>
            </div>
          </div>

          {/* Fixed Cost Window Switcher (3M / 6M) */}
          <div
            className="tp-cockpit-horizon-selector"
            data-testid="fixed-cost-window-selector"
            title="Janela histórica usada na projeção automática de custos fixos"
          >
            <span className="tp-horizon-label">Custo Fixo:</span>
            <div className="tp-horizon-btn-group">
              <button
                type="button"
                className={`tp-btn-horizon ${fixedCostWindowMonths === 3 ? "is-active" : ""}`}
                onClick={() => setFixedCostWindowMonths(3)}
              >
                3M
              </button>
              <button
                type="button"
                className={`tp-btn-horizon ${fixedCostWindowMonths === 6 ? "is-active" : ""}`}
                onClick={() => setFixedCostWindowMonths(6)}
              >
                6M
              </button>
            </div>
          </div>

          {/* Action: Atualizar Posição Financeira */}
          <button
            type="button"
            className="tp-btn-primary tp-cockpit-update-btn"
            onClick={() => setIsManualModalOpen(true)}
            data-testid="btn-update-financial-position"
          >
            <Edit3 size={15} />
            <span>Atualizar Posição Financeira</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            className="tp-btn-icon tp-cockpit-refresh-btn"
            onClick={() => void loadData(true)}
            disabled={isLoading || isRefreshing}
            title="Recarregar dados"
            aria-label="Recarregar dados do cockpit"
          >
            <RefreshCw
              size={15}
              className={isLoading || isRefreshing ? "tp-spin" : ""}
            />
          </button>
        </div>
      </div>

      {/* ========================================================
          COCKPIT SUB-TABS (4 ABAS EXIGIDAS)
          ======================================================== */}
      <div className="tp-cockpit-nav-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={`tp-cockpit-tab-btn ${activeTab === "overview" ? "is-active" : ""}`}
          onClick={() => setActiveTab("overview")}
          data-testid="tab-overview"
        >
          <Gauge size={15} />
          <span>Visão Geral</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "flow"}
          className={`tp-cockpit-tab-btn ${activeTab === "flow" ? "is-active" : ""}`}
          onClick={() => setActiveTab("flow")}
          data-testid="tab-flow"
        >
          <ArrowUpDown size={15} />
          <span>Fluxo Projetado</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "capacity"}
          className={`tp-cockpit-tab-btn ${activeTab === "capacity" ? "is-active" : ""}`}
          onClick={() => setActiveTab("capacity")}
          data-testid="tab-capacity"
        >
          <ShieldCheck size={15} />
          <span>Capacidade de Investimento</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "simulator"}
          className={`tp-cockpit-tab-btn ${activeTab === "simulator" ? "is-active" : ""}`}
          onClick={() => setActiveTab("simulator")}
          data-testid="tab-simulator"
        >
          <Calculator size={15} />
          <span>Simulador</span>
        </button>
      </div>

      {/* ========================================================
          ERROR STATE
          ======================================================== */}
      {error && (
        <div className="tp-state-card tp-state-error" role="alert">
          <div className="tp-state-icon">
            <AlertCircle size={22} />
          </div>
          <div className="tp-state-content">
            <h3 className="tp-state-title">Falha ao consultar Cockpit Financeiro</h3>
            <p className="tp-state-message">{error}</p>
            <button
              type="button"
              onClick={() => void loadData(false)}
              disabled={isLoading}
              className="tp-btn-retry"
            >
              <RefreshCw size={13} />
              <span>Tentar novamente</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          LOADING SKELETON
          ======================================================== */}
      {isLoading && !overview && !error && (
        <div className="tp-section-skeleton" aria-label="Carregando Cockpit Financeiro">
          <div className="tp-cockpit-kpi-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
              <div key={idx} className="tp-kpi-card tp-skeleton-card">
                <div className="tp-skeleton-line tp-skeleton-short" />
                <div className="tp-skeleton-line tp-skeleton-long" />
              </div>
            ))}
          </div>
          <div className="tp-chart-card tp-skeleton-card tp-skeleton-chart">
            <div className="tp-skeleton-line tp-skeleton-short" />
            <div className="tp-skeleton-line tp-skeleton-chart-body" />
          </div>
        </div>
      )}

      {/* ========================================================
          ACTIVE TAB CONTENT
          ======================================================== */}
      {overview && (
        <div className={`tp-cockpit-body ${isRefreshing ? "is-refreshing" : ""}`}>
          {activeTab === "overview" && (
            <CockpitOverviewTab
              overview={overview}
              fixedCostWindowMonths={fixedCostWindowMonths}
              onChangeFixedCostWindow={setFixedCostWindowMonths}
              onBalanceUpdated={() => void loadData(true)}
              onOpenManualModal={() => setIsManualModalOpen(true)}
              onSelectTab={setActiveTab}
            />
          )}

          {activeTab === "flow" && (
            <CockpitProjectedFlowTab
              projectedFlow={overview.projectedFlow}
              minimumReserve={
                overview.minimumReserve ??
                overview.kpis?.minimumReserve ??
                overview.settings?.minimumReserve ??
                50000
              }
              fixedCostModel={overview.fixedCostModel}
              onChangeFixedCostWindow={setFixedCostWindowMonths}
            />
          )}

          {activeTab === "capacity" && (
            <CockpitInvestmentCapacityTab
              overview={overview}
              onUpdateSettings={handleUpdateSettings}
              onOpenManualModal={() => setIsManualModalOpen(true)}
            />
          )}

          {activeTab === "simulator" && (
            <CockpitSimulatorTab
              overview={overview}
              horizonMonths={horizonMonths}
              fixedCostWindowMonths={fixedCostWindowMonths}
            />
          )}

          {/* Modal de Atualização Manual */}
          <CockpitManualModal
            isOpen={isManualModalOpen}
            onClose={() => setIsManualModalOpen(false)}
            onSuccess={handleManualSuccess}
            settings={overview.settings}
            lastManualUpdateAt={overview.lastManualUpdate ?? overview.lastManualUpdateAt ?? null}
          />
        </div>
      )}
    </section>
  );
}
