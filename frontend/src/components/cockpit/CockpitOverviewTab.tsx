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
  const { kpis, capacityTiers, projectedFlow, composition, alerts } = overview;

  // Chart data for Projected Balance
  const balanceChartData = projectedFlow.map((item) => ({
    month: item.monthLabel,
    monthKey: item.monthKey,
    finalBalance: item.finalBalance,
    reserve: kpis.minimumReserve,
    isBelowReserve: item.isBelowReserve,
    isNegative: item.isNegativeBalance,
  }));

  // Chart data for Inflows vs Outflows
  const flowChartData = projectedFlow.map((item) => ({
    month: item.monthLabel,
    entradas: item.totalInflows,
    saidas: item.totalOutflows,
    netFlow: item.netFlow,
  }));

  const totalInflowsComp = composition.inflowsByOrigin.total || 1;
  const totalOutflowsComp = composition.outflowsByCategory.total || 1;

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
            {formatCurrency(kpis.safeInvestmentCapacity)}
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
            {formatCurrency(kpis.availableCash)}
          </div>
          <div className="tp-kpi-card-hint">
            Soma dos saldos bancários ativos e dinheiro em caixa
          </div>
        </div>

        {/* Priority 3: Min Projected Balance */}
        <div
          className={`tp-kpi-card ${
            kpis.minProjectedBalance < 0
              ? "tp-card-danger-subtle"
              : kpis.minProjectedBalance < kpis.minimumReserve
              ? "tp-card-warning-subtle"
              : ""
          }`}
        >
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Menor Saldo Projetado</span>
            <span className="tp-kpi-sub-badge">{kpis.minProjectedBalanceMonth}</span>
          </div>
          <div
            className={`tp-kpi-card-value ${
              kpis.minProjectedBalance < 0
                ? "tp-text-danger"
                : kpis.minProjectedBalance < kpis.minimumReserve
                ? "tp-text-warning"
                : ""
            }`}
          >
            {formatCurrency(kpis.minProjectedBalance)}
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
            {formatCurrency(kpis.projectedBalance30Days)}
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
            {formatCurrency(kpis.totalReceivables)}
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
            {formatCurrency(kpis.totalPayables)}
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
            {formatCurrency(kpis.minimumReserve)}
          </div>
          <div className="tp-kpi-card-hint">
            Colchão de segurança configurado para imprevistos
          </div>
        </div>

        {/* Month of Highest Cash Pressure */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-card-header">
            <span className="tp-kpi-card-title">Mês de Maior Pressão</span>
            <span className="tp-kpi-sub-badge">{kpis.highestPressureMonth}</span>
          </div>
          <div className="tp-kpi-card-value tp-text-rose">
            {formatCurrency(kpis.highestPressureMonthNetFlow)}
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
              <span>Reserva Mínima ({formatCompactCurrency(kpis.minimumReserve)})</span>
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
                y={kpis.minimumReserve}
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
              {formatCurrency(composition.inflowsByOrigin.total)}
            </span>
          </div>
          <div className="tp-composition-items">
            <div className="tp-composition-row">
              <span className="tp-comp-label">TagPlus (Recebíveis)</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.inflowsByOrigin.tagplus)} (
                {Math.round(
                  (composition.inflowsByOrigin.tagplus / totalInflowsComp) * 100,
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
                    (composition.inflowsByOrigin.tagplus / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Cartão a Receber</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.inflowsByOrigin.card)} (
                {Math.round((composition.inflowsByOrigin.card / totalInflowsComp) * 100)}
                %)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-blue"
                style={{
                  width: `${Math.min(
                    100,
                    (composition.inflowsByOrigin.card / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Lançamentos Manuais</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.inflowsByOrigin.manual)} (
                {Math.round(
                  (composition.inflowsByOrigin.manual / totalInflowsComp) * 100,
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
                    (composition.inflowsByOrigin.manual / totalInflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Outras Entradas</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.inflowsByOrigin.other)} (
                {Math.round(
                  (composition.inflowsByOrigin.other / totalInflowsComp) * 100,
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
                    (composition.inflowsByOrigin.other / totalInflowsComp) * 100,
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
              {formatCurrency(composition.outflowsByCategory.total)}
            </span>
          </div>
          <div className="tp-composition-items">
            <div className="tp-composition-row">
              <span className="tp-comp-label">Fornecedores</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.outflowsByCategory.suppliers)} (
                {Math.round(
                  (composition.outflowsByCategory.suppliers / totalOutflowsComp) *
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
                    (composition.outflowsByCategory.suppliers / totalOutflowsComp) *
                      100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Custos Fixos / Operacionais</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.outflowsByCategory.fixedCosts)} (
                {Math.round(
                  (composition.outflowsByCategory.fixedCosts / totalOutflowsComp) *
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
                    (composition.outflowsByCategory.fixedCosts / totalOutflowsComp) *
                      100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Impostos</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.outflowsByCategory.taxes)} (
                {Math.round(
                  (composition.outflowsByCategory.taxes / totalOutflowsComp) * 100,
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
                    (composition.outflowsByCategory.taxes / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Empréstimos / Parcelamentos</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.outflowsByCategory.loans)} (
                {Math.round(
                  (composition.outflowsByCategory.loans / totalOutflowsComp) * 100,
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
                    (composition.outflowsByCategory.loans / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Outras Saídas</span>
              <span className="tp-comp-val">
                {formatCurrency(composition.outflowsByCategory.other)} (
                {Math.round(
                  (composition.outflowsByCategory.other / totalOutflowsComp) * 100,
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
                    (composition.outflowsByCategory.other / totalOutflowsComp) * 100,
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
