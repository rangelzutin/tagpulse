import { useState } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  Flame,
  Info,
  HelpCircle,
  Settings2,
  CheckCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type {
  CockpitOverviewResponse,
  UpdateCockpitSettingsInput,
} from "../../api/cockpit";
import { formatCurrency, formatCompactCurrency } from "../../utils/formatters";

interface CockpitInvestmentCapacityTabProps {
  overview: CockpitOverviewResponse;
  onUpdateSettings?: (settings: UpdateCockpitSettingsInput) => Promise<void>;
  onOpenManualModal?: () => void;
}

export function CockpitInvestmentCapacityTab({
  overview,
  onUpdateSettings,
  onOpenManualModal,
}: CockpitInvestmentCapacityTabProps) {
  const minReserve = Number(
    overview?.minimumReserve ??
      overview?.kpis?.minimumReserve ??
      overview?.settings?.minimumReserve ??
      50000,
  );
  const safeCapacity = Number(
    overview?.safeInvestmentCapacity ??
      overview?.capacityTiers?.safeCapacity ??
      overview?.kpis?.safeInvestmentCapacity ??
      0,
  );
  const moderateCapacity = Number(
    overview?.moderateInvestmentCapacity ??
      overview?.capacityTiers?.moderateCapacity ??
      0,
  );
  const theoreticalMaxCapacity = Number(
    overview?.theoreticalMaxCapacity ??
      overview?.capacityTiers?.theoreticalMaxCapacity ??
      0,
  );
  const flow = Array.isArray(overview?.projectedFlow) ? overview.projectedFlow : [];
  const settings = overview?.settings ?? {
    minimumReserve: minReserve,
    projectionHorizonMonths: 6,
    defaultFixedCostEstimate: 0,
    updatedAt: "",
  };

  const [isEditingReserve, setIsEditingReserve] = useState(false);
  const [reserveInput, setReserveInput] = useState(
    String(settings.minimumReserve ?? minReserve),
  );
  const [isSavingReserve, setIsSavingReserve] = useState(false);

  // Monthly safe capacity chart data
  const capacityChartData = flow.map((item) => ({
    month: item.monthLabel || item.month || "",
    capacidadeSegura: Number(item.monthlySafeCapacity ?? item.safeInvestmentCapacity ?? 0),
    saldoFinal: Number(item.finalBalance || 0),
  }));

  const handleSaveReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(reserveInput.replace(",", "."));
    if (isNaN(val) || val < 0) return;

    try {
      setIsSavingReserve(true);
      if (onUpdateSettings) {
        await onUpdateSettings({ minimumReserve: val });
      }
      setIsEditingReserve(false);
    } catch (err) {
      console.error("Falha ao salvar reserva mínima:", err);
    } finally {
      setIsSavingReserve(false);
    }
  };

  return (
    <div className="tp-cockpit-tab-content">
      {/* ========================================================
          1. CONTEXTUAL HELP BANNER (SECTION 18)
          ======================================================== */}
      <div className="tp-cockpit-info-banner">
        <div className="tp-info-icon">
          <HelpCircle size={22} className="tp-text-blue" />
        </div>
        <div className="tp-info-text">
          <h4 className="tp-info-title">Limite Seguro pelo Fluxo Projetado (Fase 1)</h4>
          <p>
            <strong>Limite seguro pelo fluxo projetado</strong> é o valor máximo que pode
            sair do caixa sem que o menor saldo projetado fique abaixo da reserva mínima
            definida no horizonte analisado (<code>MAX(Menor Saldo − Reserva Mínima, 0)</code>).
          </p>
          <p className="tp-info-subtext">
            Considera apenas caixa disponível, parcelas em aberto da operação corrente e o
            complemento automático de custos fixos — sem presumir vendas futuras ainda não
            realizadas. Serve como referência prudencial de liquidez, não como recomendação
            final absoluta de alocação.
          </p>
        </div>
      </div>

      {/* ========================================================
          2. CAPACITY TIERS GRID (SECTION 10)
          ======================================================== */}
      <div className="tp-cockpit-tiers-grid" data-testid="capacity-tiers-grid">
        {/* Tier 1: Segura (Recomendada) */}
        <div className="tp-card tp-tier-card tp-tier-safe">
          <div className="tp-tier-header">
            <div className="tp-tier-title-wrap">
              <ShieldCheck size={20} className="tp-text-emerald" />
              <h3 className="tp-tier-title">Limite Seguro (Fluxo Projetado)</h3>
            </div>
            <span className="tp-badge tp-badge-success">FLUXO PROJETADO</span>
          </div>

          <div className="tp-tier-value tp-text-emerald">
            {formatCurrency(safeCapacity)}
          </div>

          <div className="tp-tier-description">
            <p>
              <strong>Preserva 100% da Reserva Mínima</strong> ({formatCurrency(minReserve)}).
            </p>
            <p className="tp-text-muted">
              Garante que, mesmo após o desembolso, o saldo em nenhum mês cairá abaixo da
              margem de segurança operacional.
            </p>
          </div>

          <div className="tp-tier-footer">
            <span className="tp-tier-risk-tag tp-risk-safe">Risco: Baixo / Seguro</span>
          </div>
        </div>

        {/* Tier 2: Moderada */}
        <div className="tp-card tp-tier-card tp-tier-moderate">
          <div className="tp-tier-header">
            <div className="tp-tier-title-wrap">
              <AlertTriangle size={20} className="tp-text-amber" />
              <h3 className="tp-tier-title">Capacidade Moderada</h3>
            </div>
            <span className="tp-badge tp-badge-warning">ALERTA</span>
          </div>

          <div className="tp-tier-value tp-text-amber">
            {formatCurrency(moderateCapacity)}
          </div>

          <div className="tp-tier-description">
            <p>
              <strong>Preserva apenas 50% da Reserva Mínima</strong> (
              {formatCurrency(minReserve * 0.5)}).
            </p>
            <p className="tp-text-muted">
              Informativo apenas. Consome metade do colchão de emergência, deixando a
              operação vulnerável a atrasos de clientes.
            </p>
          </div>

          <div className="tp-tier-footer">
            <span className="tp-tier-risk-tag tp-risk-moderate">
              Risco: Moderado (Consome Reserva)
            </span>
          </div>
        </div>

        {/* Tier 3: Máxima Teórica */}
        <div className="tp-card tp-tier-card tp-tier-theoretical">
          <div className="tp-tier-header">
            <div className="tp-tier-title-wrap">
              <Flame size={20} className="tp-text-rose" />
              <h3 className="tp-tier-title">Máxima Teórica</h3>
            </div>
            <span className="tp-badge tp-badge-danger">ALTO RISCO</span>
          </div>

          <div className="tp-tier-value tp-text-rose">
            {formatCurrency(theoreticalMaxCapacity)}
          </div>

          <div className="tp-tier-description">
            <p>
              <strong>Permite reduzir saldo até ZERO</strong> (sem negativar).
            </p>
            <p className="tp-text-muted">
              Não recomendada para decisões de negócio. Elimina 100% da reserva de
              segurança, operando no limite absoluto do caixa.
            </p>
          </div>

          <div className="tp-tier-footer">
            <span className="tp-tier-risk-tag tp-risk-danger">
              Risco: Elevado (Sem Colchão de Segurança)
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================
          3. CONFIGURABLE MINIMUM RESERVE BAR (SECTION 9)
          ======================================================== */}
      <div className="tp-card tp-reserve-config-card">
        <div className="tp-reserve-config-main">
          <div className="tp-reserve-info">
            <h4 className="tp-reserve-title">Reserva Mínima Operacional Configurada</h4>
            <p className="tp-reserve-desc">
              Valor alvo mantido em caixa para cobrir oscilações de fluxo, folha e
              imprevistos sem recorrer a crédito.
            </p>
          </div>

          {!isEditingReserve ? (
            <div className="tp-reserve-view-wrap">
              <span className="tp-reserve-current-val">
                {formatCurrency(minReserve)}
              </span>
              <button
                type="button"
                className="tp-btn-secondary tp-btn-sm"
                onClick={() => {
                  setReserveInput(String(settings.minimumReserve ?? minReserve));
                  setIsEditingReserve(true);
                }}
              >
                <Settings2 size={14} />
                <span>Alterar Reserva</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveReserve} className="tp-reserve-edit-form">
              <div className="tp-input-group-addon">
                <span className="tp-addon">R$</span>
                <input
                  type="number"
                  step="1000"
                  min="0"
                  className="tp-input"
                  value={reserveInput}
                  onChange={(e) => setReserveInput(e.target.value)}
                  disabled={isSavingReserve}
                  required
                />
              </div>
              <button
                type="submit"
                className="tp-btn-primary tp-btn-sm"
                disabled={isSavingReserve}
              >
                {isSavingReserve ? "Salvando..." : "Salvar"}
              </button>
              <button
                type="button"
                className="tp-btn-ghost tp-btn-sm"
                onClick={() => setIsEditingReserve(false)}
                disabled={isSavingReserve}
              >
                Cancelar
              </button>
            </form>
          )}
        </div>
      </div>

      {/* ========================================================
          4. GRÁFICO DE CAPACIDADE DE INVESTIMENTO (SECTION 13)
          ======================================================== */}
      <div className="tp-chart-card tp-cockpit-capacity-chart">
        <div className="tp-chart-header">
          <div>
            <h3 className="tp-chart-title">
              Capacidade de Investimento Segura ao Longo dos Meses
            </h3>
            <p className="tp-chart-subtitle">
              Visualização de quando a empresa possui maior ou menor margem para
              investimentos
            </p>
          </div>
          <div className="tp-chart-legend-custom">
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-emerald" />
              <span>Capacidade Segura (R$)</span>
            </span>
          </div>
        </div>

        <div className="tp-chart-body" style={{ height: 260, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={capacityChartData}
              margin={{ top: 15, right: 25, left: 10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255, 255, 255, 0.08)" />
              <XAxis dataKey="month" stroke="#64748b" tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <YAxis
                stroke="#64748b"
                tickLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                tickFormatter={(val: number) => formatCompactCurrency(val)}
              />
              <Tooltip
                formatter={(val: any) => [
                  formatCurrency(Number(val ?? 0)),
                  "Capacidade Segura",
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
              <Bar
                dataKey="capacidadeSegura"
                name="Capacidade Segura"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
