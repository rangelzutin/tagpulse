import {
  TrendingUp,
  AlertTriangle,
  AlertCircle,
  Info,
  DollarSign,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Calendar,
  Layers,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import type { CockpitOverviewResponse } from "../../api/cockpit";
import { formatCurrency, formatCompactCurrency } from "../../utils/formatters";

interface CockpitOverviewTabProps {
  overview: CockpitOverviewResponse;
  onOpenManualModal?: () => void;
  onSelectTab?: (tab: "overview" | "flow" | "capacity" | "simulator") => void;
}

export function CockpitOverviewTab({
  overview,
  onOpenManualModal,
  onSelectTab,
}: CockpitOverviewTabProps) {
  if (!overview) {
    return (
      <div className="tp-cockpit-tab-content">
        <div className="tp-state-card tp-state-empty">
          <div className="tp-state-content">
            <h3 className="tp-state-title">Nenhum dado financeiro disponível</h3>
            <p className="tp-state-message">
              Os dados da visão geral do Cockpit Financeiro ainda não foram carregados.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Safe extraction with guaranteed defaults
  const minReserve =
    overview.kpis?.minimumReserve ??
    overview.minimumReserve ??
    overview.settings?.minimumReserve ??
    50000;
  const availableCash =
    overview.kpis?.availableCash ?? overview.availableCash ?? 0;
  const safeInvestmentCapacity =
    overview.kpis?.safeInvestmentCapacity ??
    overview.safeInvestmentCapacity ??
    overview.capacityTiers?.safeCapacity ??
    0;
  const minProjectedBalance =
    overview.kpis?.minProjectedBalance ?? overview.minProjectedBalance ?? 0;
  const minProjectedBalanceMonth =
    overview.kpis?.minProjectedBalanceMonth ??
    overview.minProjectedBalanceMonth ??
    overview.mostCriticalMonth ??
    "";
  const projectedBalance30Days =
    overview.kpis?.projectedBalance30Days ??
    overview.projectedBalance30Days ??
    0;
  const totalReceivables =
    overview.kpis?.totalReceivables ?? overview.totalReceivables ?? 0;
  const totalPayables =
    overview.kpis?.totalPayables ?? overview.totalPayables ?? 0;
  const highestPressureMonth =
    overview.kpis?.highestPressureMonth ??
    overview.mostCriticalMonth ??
    minProjectedBalanceMonth;
  const highestPressureMonthNetFlow =
    overview.kpis?.highestPressureMonthNetFlow ??
    overview.mostCriticalMonthBalance ??
    minProjectedBalance;

  const projectedFlow = Array.isArray(overview.projectedFlow)
    ? overview.projectedFlow
    : [];
  const alerts = Array.isArray(overview.alerts) ? overview.alerts : [];

  const rawInflows = overview.composition?.inflowsByOrigin ??
    overview.inflowsByOrigin ?? {
      tagplus: 0,
      card: 0,
      manual: 0,
      other: 0,
      total: 0,
    };
  const rawOutflows = overview.composition?.outflowsByCategory ??
    overview.outflowsByCategory ?? {
      suppliers: 0,
      fixedCosts: 0,
      taxes: 0,
      loans: 0,
      other: 0,
      total: 0,
    };

  // Chart data for Projected Balance
  const balanceChartData = projectedFlow.map((item) => ({
    month: item.monthLabel || item.month || "",
    monthKey: item.monthKey || item.month || "",
    finalBalance: Number(item.finalBalance || 0),
    reserve: minReserve,
    isBelowReserve: Boolean(item.isBelowReserve),
    isNegative: Boolean(item.isNegative ?? item.isNegativeBalance),
  }));

  // Chart data for Inflows vs Outflows
  const flowChartData = projectedFlow.map((item) => ({
    month: item.monthLabel || item.month || "",
    entradas: Number(item.totalInflows || 0),
    saidas: Number(item.totalOutflows || 0),
    netFlow: Number(item.netFlow ?? item.netCashFlow ?? 0),
  }));

  const totalInflowsComp =
    rawInflows.total ||
    rawInflows.tagplus + rawInflows.card + rawInflows.manual + rawInflows.other ||
    1;
  const totalOutflowsComp =
    rawOutflows.total ||
    rawOutflows.suppliers +
      rawOutflows.fixedCosts +
      rawOutflows.taxes +
      rawOutflows.loans +
      rawOutflows.other ||
    1;

  if (projectedFlow.length === 0) {
    return (
      <div className="tp-cockpit-tab-content">
        <div className="tp-state-card tp-state-empty">
          <div className="tp-state-content">
            <h3 className="tp-state-title">Sem projeções para o horizonte selecionado</h3>
            <p className="tp-state-message">
              Não foram encontrados lançamentos para projetar o fluxo. Utilize o botão
              "Atualizar Posição Financeira" para registrar saldos e contas.
            </p>
            {onOpenManualModal && (
              <button
                type="button"
                className="tp-btn-primary tp-btn-sm"
                onClick={onOpenManualModal}
              >
                Atualizar Posição Financeira
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tp-cockpit-tab-content">
      {/* ========================================================
          1. TOP KPIS — VISUAL PRIORITY
          ======================================================== */}
      <div className="tp-cockpit-kpi-grid">
        {/* Priority 1: Safe Investment Capacity (Hero) */}
        <div className="tp-kpi-card tp-cockpit-hero-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Capacidade Segura de Investir</span>
            <span className="tp-badge tp-badge-success">100% Reserva Preservada</span>
          </div>
          <div className="tp-kpi-card-value tp-text-hero-safe">
            {formatCurrency(safeInvestmentCapacity)}
          </div>
          <div className="tp-kpi-card-hint">
            Valor máximo desembolsável sem violar a reserva operacional no horizonte.
          </div>
        </div>

        {/* Priority 2: Available Cash */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Caixa Disponível Hoje</span>
            <DollarSign size={16} className="tp-text-muted" />
          </div>
          <div className="tp-kpi-card-value">
            {formatCurrency(availableCash)}
          </div>
          <div className="tp-kpi-card-hint">
            Soma dos saldos bancários ativos e dinheiro em caixa
          </div>
        </div>

        {/* Priority 3: Min Projected Balance */}
        <div
          className={`tp-kpi-card ${
            minProjectedBalance < 0
              ? "tp-card-danger-subtle"
              : minProjectedBalance < minReserve
              ? "tp-card-warning-subtle"
              : ""
          }`}
        >
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Menor Saldo Projetado</span>
            <span className="tp-kpi-sub-badge">{minProjectedBalanceMonth}</span>
          </div>
          <div
            className={`tp-kpi-card-value ${
              minProjectedBalance < 0
                ? "tp-text-danger"
                : minProjectedBalance < minReserve
                ? "tp-text-warning"
                : ""
            }`}
          >
            {formatCurrency(minProjectedBalance)}
          </div>
          <div className="tp-kpi-card-hint">
            Ponto de maior vulnerabilidade projetado no horizonte
          </div>
        </div>

        {/* Priority 4: Projected Balance 30 Days */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Saldo Projetado 30 Dias</span>
            <Calendar size={16} className="tp-text-muted" />
          </div>
          <div className="tp-kpi-card-value">
            {formatCurrency(projectedBalance30Days)}
          </div>
          <div className="tp-kpi-card-hint">
            Posição estimada ao final do primeiro mês do horizonte
          </div>
        </div>

        {/* Total to Receive */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Total a Receber</span>
            <ArrowDownLeft size={16} className="tp-text-emerald" />
          </div>
          <div className="tp-kpi-card-value tp-text-emerald">
            {formatCurrency(totalReceivables)}
          </div>
          <div className="tp-kpi-card-hint">TagPlus + Recebíveis Manuais / Cartão</div>
        </div>

        {/* Total to Pay */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Total a Pagar</span>
            <ArrowUpRight size={16} className="tp-text-rose" />
          </div>
          <div className="tp-kpi-card-value tp-text-rose">
            {formatCurrency(totalPayables)}
          </div>
          <div className="tp-kpi-card-hint">TagPlus + Contas a Pagar Manuais</div>
        </div>

        {/* Minimum Operational Reserve */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Reserva Mínima Operacional</span>
            <ShieldCheck size={16} className="tp-text-indigo" />
          </div>
          <div className="tp-kpi-card-value">
            {formatCurrency(minReserve)}
          </div>
          <div className="tp-kpi-card-hint">
            Colchão de segurança configurado para imprevistos
          </div>
        </div>

        {/* Month of Highest Cash Pressure */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Mês de Maior Pressão</span>
            <span className="tp-kpi-sub-badge">{highestPressureMonth}</span>
          </div>
          <div className="tp-kpi-card-value tp-text-rose">
            {formatCurrency(highestPressureMonthNetFlow)}
          </div>
          <div className="tp-kpi-card-hint">
            Mês com maior déficit líquido (entradas - saídas)
          </div>
        </div>
      </div>

      {/* ========================================================
          2. DETERMINISTIC ALERTS SECTION
          ======================================================== */}
      {alerts && alerts.length > 0 && (
        <div className="tp-cockpit-alerts-container" data-testid="cockpit-alerts">
          <div className="tp-cockpit-section-label">
            <AlertTriangle size={15} />
            <span>Alertas Operacionais & Financeiros</span>
          </div>
          <div className="tp-cockpit-alerts-list">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`tp-cockpit-alert-item tp-alert-${alert.severity.toLowerCase()}`}
              >
                <div className="tp-alert-icon">
                  {alert.severity === "DANGER" ? (
                    <AlertCircle size={18} />
                  ) : alert.severity === "WARNING" ? (
                    <AlertTriangle size={18} />
                  ) : (
                    <Info size={18} />
                  )}
                </div>
                <div className="tp-alert-content">
                  <strong className="tp-alert-title">{alert.title}</strong>
                  <span className="tp-alert-message">{alert.message}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================
          3. GRÁFICO PRINCIPAL — SALDO PROJETADO POR MÊS
          ======================================================== */}
      <div className="tp-chart-card tp-cockpit-main-chart">
        <div className="tp-chart-header">
          <div>
            <h3 className="tp-chart-title">Saldo Projetado por Mês</h3>
            <p className="tp-chart-subtitle">
              Evolução temporal do caixa com linha de referência da reserva mínima
            </p>
          </div>
          <div className="tp-chart-legend-custom">
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-blue" />
              <span>Saldo Projetado</span>
            </span>
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-reserve" />
              <span>Reserva Mínima ({formatCompactCurrency(minReserve)})</span>
            </span>
          </div>
        </div>

        <div className="tp-chart-body" style={{ height: 280, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={balanceChartData}
              margin={{ top: 15, right: 25, left: 10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="month" stroke="#64748b" tickLine={false} />
              <YAxis
                stroke="#64748b"
                tickLine={false}
                tickFormatter={(val: number) => formatCompactCurrency(val)}
              />
              <Tooltip
                formatter={(val: any) => [formatCurrency(Number(val ?? 0)), "Saldo"]}
                labelFormatter={(label) => `Mês: ${label}`}
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                }}
              />
              <ReferenceLine
                y={minReserve}
                stroke="#d97706"
                strokeDasharray="4 4"
                label={{
                  value: "Reserva",
                  fill: "#d97706",
                  position: "insideTopRight",
                  fontSize: 11,
                }}
              />
              <ReferenceLine y={0} stroke="#ef4444" strokeWidth={1.5} />
              <Line
                type="monotone"
                dataKey="finalBalance"
                name="Saldo Projetado"
                stroke="#2563eb"
                strokeWidth={3}
                dot={(props: { cx?: number; cy?: number; payload?: { isNegative?: boolean; isBelowReserve?: boolean } }) => {
                  const { cx, cy, payload } = props;
                  if (cx === undefined || cy === undefined) return <span key="empty-dot" />;
                  let fill = "#2563eb";
                  if (payload?.isNegative) fill = "#ef4444";
                  else if (payload?.isBelowReserve) fill = "#d97706";
                  return (
                    <circle
                      key={`${cx}-${cy}`}
                      cx={cx}
                      cy={cy}
                      r={5}
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                  );
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ========================================================
          4. GRÁFICO ENTRADAS X SAÍDAS
          ======================================================== */}
      <div className="tp-chart-card tp-cockpit-flow-chart">
        <div className="tp-chart-header">
          <div>
            <h3 className="tp-chart-title">Entradas vs Saídas por Mês</h3>
            <p className="tp-chart-subtitle">
              Comparativo de receitas e desembolsos previstos
            </p>
          </div>
          <div className="tp-chart-legend-custom">
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-emerald" />
              <span>Entradas</span>
            </span>
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-rose" />
              <span>Saídas</span>
            </span>
          </div>
        </div>

        <div className="tp-chart-body" style={{ height: 260, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={flowChartData}
              margin={{ top: 15, right: 25, left: 10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="month" stroke="#64748b" tickLine={false} />
              <YAxis
                stroke="#64748b"
                tickLine={false}
                tickFormatter={(val: number) => formatCompactCurrency(val)}
              />
              <Tooltip
                formatter={(val: any, name: any) => [
                  formatCurrency(Number(val ?? 0)),
                  name === "entradas" ? "Entradas" : "Saídas",
                ]}
                labelFormatter={(label) => `Mês: ${label}`}
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                }}
              />
              <Bar dataKey="entradas" name="Entradas" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="saidas" name="Saídas" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ========================================================
          5. COMPOSIÇÃO DOS FLUXOS
          ======================================================== */}
      <div className="tp-cockpit-composition-grid">
        {/* Inflows Composition */}
        <div className="tp-card tp-composition-card">
          <div className="tp-card-header">
            <h4 className="tp-card-title">Entradas por Origem</h4>
            <span className="tp-card-header-total">
              {formatCurrency(rawInflows.total)}
            </span>
          </div>
          <div className="tp-composition-items">
            <div className="tp-composition-row">
              <span className="tp-comp-label">TagPlus (Recebíveis)</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.tagplus)} (
                {Math.round(
                  (rawInflows.tagplus / totalInflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-emerald"
                style={{
                  width: `${Math.min(
                    100,
                    (rawInflows.tagplus / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Cartão a Receber</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.card)} (
                {Math.round((rawInflows.card / totalInflowsComp) * 100)}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-blue"
                style={{
                  width: `${Math.min(
                    100,
                    (rawInflows.card / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Lançamentos Manuais</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.manual)} (
                {Math.round(
                  (rawInflows.manual / totalInflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-indigo"
                style={{
                  width: `${Math.min(
                    100,
                    (rawInflows.manual / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Outras Entradas</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.other)} (
                {Math.round(
                  (rawInflows.other / totalInflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-slate"
                style={{
                  width: `${Math.min(
                    100,
                    (rawInflows.other / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Outflows Composition */}
        <div className="tp-card tp-composition-card">
          <div className="tp-card-header">
            <h4 className="tp-card-title">Saídas por Categoria</h4>
            <span className="tp-card-header-total">
              {formatCurrency(rawOutflows.total)}
            </span>
          </div>
          <div className="tp-composition-items">
            <div className="tp-composition-row">
              <span className="tp-comp-label">Fornecedores</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.suppliers)} (
                {Math.round(
                  (rawOutflows.suppliers / totalOutflowsComp) *
                    100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-rose"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.suppliers / totalOutflowsComp) *
                      100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Custos Fixos / Operacionais</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.fixedCosts)} (
                {Math.round(
                  (rawOutflows.fixedCosts / totalOutflowsComp) *
                    100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-amber"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.fixedCosts / totalOutflowsComp) *
                      100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Impostos</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.taxes)} (
                {Math.round(
                  (rawOutflows.taxes / totalOutflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-orange"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.taxes / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Empréstimos / Parcelamentos</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.loans)} (
                {Math.round(
                  (rawOutflows.loans / totalOutflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-purple"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.loans / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Outras Saídas</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.other)} (
                {Math.round(
                  (rawOutflows.other / totalOutflowsComp) * 100,
                )}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-slate"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.other / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
