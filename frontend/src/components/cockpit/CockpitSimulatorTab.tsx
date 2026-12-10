import { useState } from "react";
import {
  Play,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  TrendingDown,
  Calendar,
  Layers,
  ArrowRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import type {
  CockpitOverviewResponse,
  FixedCostWindowMonths,
  InvestmentType,
  SimulationResult,
} from "../../api/cockpit";
import { simulateCockpitInvestment } from "../../api/cockpit";
import {
  formatCurrency,
  formatCompactCurrency,
  getLocalDateString,
} from "../../utils/formatters";

interface CockpitSimulatorTabProps {
  overview: CockpitOverviewResponse;
  horizonMonths: number;
  fixedCostWindowMonths?: FixedCostWindowMonths;
}

export function CockpitSimulatorTab({
  overview,
  horizonMonths,
  fixedCostWindowMonths = 3,
}: CockpitSimulatorTabProps) {
  const minReserve = Number(
    overview?.minimumReserve ??
      overview?.kpis?.minimumReserve ??
      overview?.settings?.minimumReserve ??
      50000,
  );
  const safeCapacity = Number(
    overview?.safeInvestmentCapacity ??
      overview?.kpis?.safeInvestmentCapacity ??
      overview?.capacityTiers?.safeCapacity ??
      0,
  );
  const flow = Array.isArray(overview?.projectedFlow) ? overview.projectedFlow : [];

  // Form State
  const [amount, setAmount] = useState<string>("50000");
  const [date, setDate] = useState<string>(() => {
    // Default to first day of next month or today
    const now = new Date();
    return getLocalDateString(now);
  });
  const [type, setType] = useState<InvestmentType>("ESTOQUE");

  // Simulation execution state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationResult, setSimulationResult] =
    useState<SimulationResult | null>(null);
  const [simulationError, setSimulationError] = useState<string | null>(null);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount.replace(",", "."));
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setSimulationError("Informe um valor de investimento válido maior que zero.");
      return;
    }
    if (!date) {
      setSimulationError("Selecione uma data para o desembolso.");
      return;
    }

    try {
      setIsSimulating(true);
      setSimulationError(null);
      const res = await simulateCockpitInvestment(
        {
          amount: numericAmount,
          date,
          type,
        },
        horizonMonths,
        fixedCostWindowMonths,
      );
      setSimulationResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setSimulationError(msg);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleReset = () => {
    setSimulationResult(null);
    setSimulationError(null);
    setAmount("50000");
  };

  // Build comparison chart data
  const comparisonChartData = flow.map((item, idx) => {
    const recalcList = simulationResult?.recalculatedFlow || simulationResult?.newProjectedFlow;
    const recalc = recalcList?.[idx];
    return {
      month: item.monthLabel || item.month || "",
      originalBalance: Number(item.finalBalance || 0),
      simulatedBalance: recalc ? Number(recalc.finalBalance || 0) : Number(item.finalBalance || 0),
      reserve: minReserve,
    };
  });

  return (
    <div className="tp-cockpit-tab-content">
      <div className="tp-simulator-layout">
        {/* ========================================================
            1. SIMULATION INPUT FORM
            ======================================================== */}
        <div className="tp-card tp-simulator-form-card">
          <div className="tp-card-header">
            <div>
              <h3 className="tp-card-title">Simulador de Decisão de Investimento</h3>
              <p className="tp-card-subtitle">
                Avalie o impacto imediato de novas compras, expansões ou investimentos no
                saldo e na reserva
              </p>
            </div>
          </div>

          <form onSubmit={handleSimulate} className="tp-simulator-form">
            <div className="tp-form-group">
              <label htmlFor="sim-amount" className="tp-form-label">
                Valor do Investimento / Desembolso (R$)
              </label>
              <div className="tp-input-group-addon">
                <span className="tp-addon">R$</span>
                <input
                  id="sim-amount"
                  type="number"
                  step="1000"
                  min="1"
                  className="tp-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Ex: 50.000,00"
                  required
                />
              </div>
              <span className="tp-form-hint">
                Capacidade segura atual:{" "}
                <strong>{formatCurrency(safeCapacity)}</strong>
              </span>
            </div>

            <div className="tp-form-row">
              <div className="tp-form-group tp-flex-1">
                <label htmlFor="sim-date" className="tp-form-label">
                  Data Prevista do Desembolso
                </label>
                <input
                  id="sim-date"
                  type="date"
                  className="tp-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="tp-form-group tp-flex-1">
                <label htmlFor="sim-type" className="tp-form-label">
                  Finalidade do Investimento
                </label>
                <select
                  id="sim-type"
                  className="tp-select"
                  value={type}
                  onChange={(e) => setType(e.target.value as InvestmentType)}
                >
                  <option value="ESTOQUE">Estoque / Mercadorias</option>
                  <option value="MARKETING">Marketing & Campanhas</option>
                  <option value="EQUIPAMENTO">Equipamento / Infraestrutura</option>
                  <option value="CONTRATACAO">Contratação / Expansão Equipe</option>
                  <option value="OUTRO">Outro Investimento</option>
                </select>
              </div>
            </div>

            {simulationError && (
              <div className="tp-form-error-alert" role="alert">
                <AlertCircle size={15} />
                <span>{simulationError}</span>
              </div>
            )}

            <div className="tp-simulator-actions">
              <button
                type="submit"
                className="tp-btn-primary tp-btn-lg"
                disabled={isSimulating}
              >
                <Play size={16} />
                <span>{isSimulating ? "Calculando Impacto..." : "Simular Impacto no Caixa"}</span>
              </button>

              {simulationResult && (
                <button
                  type="button"
                  className="tp-btn-ghost tp-btn-lg"
                  onClick={handleReset}
                  disabled={isSimulating}
                >
                  <RotateCcw size={16} />
                  <span>Limpar Simulação</span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* ========================================================
            2. SIMULATION RESULT PANEL (SECTION 16 & 17)
            ======================================================== */}
        {simulationResult && (
          <div
            className={`tp-card tp-simulator-result-card tp-result-${simulationResult.riskLevel.toLowerCase()}`}
            data-testid="simulator-result"
          >
            <div className="tp-card-header">
              <div className="tp-result-header-left">
                <h3 className="tp-card-title">Resultado da Simulação</h3>
                <span className="tp-card-subtitle">
                  Impacto projetado de {formatCurrency(simulationResult.input.amount)} em{" "}
                  {simulationResult.input.date} ({simulationResult.input.type})
                </span>
              </div>
              <div>
                {simulationResult.riskLevel === "SAFE" ? (
                  <span className="tp-badge tp-badge-success tp-badge-lg">
                    <ShieldCheck size={16} />
                    <span>INVESTIMENTO SEGURO (SAFE)</span>
                  </span>
                ) : simulationResult.riskLevel === "ATTENTION" ? (
                  <span className="tp-badge tp-badge-warning tp-badge-lg">
                    <AlertTriangle size={16} />
                    <span>ATENÇÃO (CONSUME RESERVA)</span>
                  </span>
                ) : (
                  <span className="tp-badge tp-badge-danger tp-badge-lg">
                    <AlertCircle size={16} />
                    <span>ALTO RISCO (CAIXA NEGATIVO)</span>
                  </span>
                )}
              </div>
            </div>

            <div className="tp-result-summary-box">
              {simulationResult.riskLevel === "SAFE" ? (
                <p className="tp-result-summary-text tp-text-emerald">
                  ✓ O investimento é viável e seguro. O menor saldo projetado permanece
                  acima da reserva mínima de {formatCurrency(minReserve)}.
                </p>
              ) : simulationResult.riskLevel === "ATTENTION" ? (
                <p className="tp-result-summary-text tp-text-amber">
                  ⚠ Atenção: O caixa não fica negativo, porém o saldo projetado cai abaixo
                  da reserva mínima de segurança no mês mais crítico (
                  {simulationResult.mostCriticalMonth}).
                </p>
              ) : (
                <p className="tp-result-summary-text tp-text-rose">
                  ✕ Alto Risco: Este desembolso deixará o saldo de caixa negativo no mês de{" "}
                  {simulationResult.mostCriticalMonth}. Não recomendado sem novas receitas
                  garantidas ou crédito.
                </p>
              )}
            </div>

            <div className="tp-result-metrics-grid">
              {/* Preserva Reserva */}
              <div className="tp-result-metric-card">
                <span className="tp-metric-label">Preserva Reserva Mínima?</span>
                <span
                  className={`tp-metric-val tp-fw-bold ${
                    simulationResult.reservePreserved
                      ? "tp-text-emerald"
                      : "tp-text-rose"
                  }`}
                >
                  {simulationResult.reservePreserved ? "SIM (100%)" : "NÃO"}
                </span>
                <span className="tp-metric-sub">
                  Reserva configurada: {formatCurrency(minReserve)}
                </span>
              </div>

              {/* Menor Saldo Comparativo */}
              <div className="tp-result-metric-card">
                <span className="tp-metric-label">Menor Saldo Projetado</span>
                <div className="tp-metric-compare-wrap">
                  <span className="tp-metric-compare-old">
                    {formatCurrency(simulationResult.currentMinProjectedBalance)}
                  </span>
                  <ArrowRight size={14} className="tp-text-muted" />
                  <span
                    className={`tp-metric-compare-new tp-fw-bold ${
                      simulationResult.newMinProjectedBalance < 0
                        ? "tp-text-rose"
                        : simulationResult.newMinProjectedBalance < minReserve
                        ? "tp-text-amber"
                        : "tp-text-emerald"
                    }`}
                  >
                    {formatCurrency(simulationResult.newMinProjectedBalance)}
                  </span>
                </div>
                <span className="tp-metric-sub">
                  Mês crítico: <strong>{simulationResult.mostCriticalMonth}</strong>
                </span>
              </div>

              {/* Capacidade Segura Restante */}
              <div className="tp-result-metric-card">
                <span className="tp-metric-label">Capacidade Segura Restante</span>
                <div className="tp-metric-compare-wrap">
                  <span className="tp-metric-compare-old">
                    {formatCurrency(simulationResult.currentSafeInvestmentCapacity)}
                  </span>
                  <ArrowRight size={14} className="tp-text-muted" />
                  <span className="tp-metric-compare-new tp-fw-bold tp-text-emerald">
                    {formatCurrency(simulationResult.newSafeInvestmentCapacity)}
                  </span>
                </div>
                <span className="tp-metric-sub">
                  Margem adicional para outros investimentos
                </span>
              </div>
            </div>

            {/* Visual Comparison Chart */}
            <div className="tp-simulator-chart-wrap">
              <h4 className="tp-subheading">
                Comparativo de Saldo: Original vs Pós-Investimento
              </h4>
              <div style={{ height: 260, width: "100%" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={comparisonChartData}
                    margin={{ top: 15, right: 25, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(255, 255, 255, 0.08)"
                    />
                    <XAxis dataKey="month" stroke="#64748b" tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis
                      stroke="#64748b"
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      tickFormatter={(val: number) => formatCompactCurrency(val)}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        formatCurrency(Number(val ?? 0)),
                        name === "originalBalance"
                          ? "Saldo Original"
                          : "Saldo Pós-Investimento",
                      ]}
                      labelFormatter={(label) => `Mês: ${label}`}
                      contentStyle={{
                        backgroundColor: "#0d1322",
                        borderRadius: "8px",
                        border: "1px solid #1f2c48",
                        boxShadow: "0 8px 16px rgba(0, 0, 0, 0.5)",
                        color: "#f8fafc",
                      }}
                      labelStyle={{ color: "#94a3b8", fontWeight: 600, marginBottom: "4px" }}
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
                      dataKey="originalBalance"
                      name="originalBalance"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      strokeDasharray="3 3"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="simulatedBalance"
                      name="simulatedBalance"
                      stroke={
                        simulationResult.riskLevel === "SAFE"
                          ? "#10b981"
                          : simulationResult.riskLevel === "ATTENTION"
                          ? "#f59e0b"
                          : "#ef4444"
                      }
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
