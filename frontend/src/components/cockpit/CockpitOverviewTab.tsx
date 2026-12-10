import { useState } from "react";
import {
  AlertTriangle,
  AlertCircle,
  Info,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Shield,
  Calendar,
  Wallet,
  Clock,
  Pencil,
  Check,
  X,
  ChevronRight,
  Sliders,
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
import {
  createAccountBalance,
  type CockpitOverviewResponse,
  type FinancialAccountBalance,
  type FixedCostWindowMonths,
} from "../../api/cockpit";
import {
  formatCurrency,
  formatCompactCurrency,
  formatMonthLabel,
  getLocalDateString,
} from "../../utils/formatters";
import { CockpitDrilldownModal } from "./CockpitDrilldownModal";

interface CockpitOverviewTabProps {
  overview: CockpitOverviewResponse;
  fixedCostWindowMonths?: FixedCostWindowMonths;
  onChangeFixedCostWindow?: (windowMonths: FixedCostWindowMonths) => void;
  onBalanceUpdated?: () => void;
  onOpenManualModal?: () => void;
  onSelectTab?: (tab: "overview" | "flow" | "capacity" | "simulator") => void;
}

function formatBrDate(isoDate?: string | null): string {
  if (!isoDate || isoDate.length < 10) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function accountTypeLabel(type?: string): string {
  const t = (type || "").toUpperCase();
  if (t === "CASH" || t === "DINHEIRO") return "Caixa";
  if (t === "BANK" || t === "CHECKING" || t === "CONTA_CORRENTE") return "Banco";
  return "Outro";
}

export function CockpitOverviewTab({
  overview,
  fixedCostWindowMonths = 3,
  onChangeFixedCostWindow,
  onBalanceUpdated,
  onOpenManualModal,
}: CockpitOverviewTabProps) {
  const [editingAccountKey, setEditingAccountKey] = useState<string | null>(null);
  const [editBalanceValue, setEditBalanceValue] = useState<string>("");
  const [editRefDate, setEditRefDate] = useState<string>(() =>
    getLocalDateString(new Date()),
  );
  const [editNotes, setEditNotes] = useState<string>("");
  const [isSavingInline, setIsSavingInline] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const [drilldownKind, setDrilldownKind] = useState<
    "RECEIVABLES" | "PAYABLES" | null
  >(null);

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

  const overdueReceivables =
    overview.kpis?.overdueReceivables ??
    overview.receivablesDrilldown?.overdueAmount ??
    0;
  const overdueReceivablesCount =
    overview.kpis?.overdueReceivablesCount ??
    overview.receivablesDrilldown?.overdueCount ??
    0;
  const currentMonthReceivables =
    overview.kpis?.currentMonthReceivables ??
    overview.receivablesDrilldown?.currentMonthAmount ??
    0;
  const futureReceivables =
    overview.kpis?.futureReceivables ??
    overview.receivablesDrilldown?.futureMonthsAmount ??
    0;

  const overduePayables =
    overview.kpis?.overduePayables ??
    overview.payablesDrilldown?.overdueAmount ??
    0;
  const overduePayablesCount =
    overview.kpis?.overduePayablesCount ??
    overview.payablesDrilldown?.overdueCount ??
    0;
  const currentMonthPayables =
    overview.kpis?.currentMonthPayables ??
    overview.payablesDrilldown?.currentMonthAmount ??
    0;
  const futurePayables =
    overview.kpis?.futurePayables ??
    overview.payablesDrilldown?.futureMonthsAmount ??
    0;

  const fixedModel = overview.fixedCostModel;
  const activeFixedAvg = fixedModel?.activeAverage ?? 0;
  const activeFixedWindow = fixedModel?.windowMonths ?? fixedCostWindowMonths;

  const activeBalances = Array.isArray(overview.activeBalances)
    ? overview.activeBalances
    : Array.isArray(overview.balances)
      ? overview.balances
      : [];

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

  const startInlineEdit = (acc: FinancialAccountBalance) => {
    setInlineError(null);
    setEditingAccountKey(acc.accountId ?? acc.id ?? acc.name);
    setEditBalanceValue(String(acc.balance));
    setEditRefDate(getLocalDateString(new Date()));
    setEditNotes("");
  };

  const cancelInlineEdit = () => {
    setEditingAccountKey(null);
    setInlineError(null);
  };

  const handleSaveInlineBalance = async (
    e: React.FormEvent,
    acc: FinancialAccountBalance,
  ) => {
    e.preventDefault();
    const parsedVal = parseFloat(editBalanceValue.replace(",", "."));
    if (isNaN(parsedVal)) {
      setInlineError("Informe um valor numérico válido.");
      return;
    }

    try {
      setIsSavingInline(true);
      setInlineError(null);
      await createAccountBalance({
        ...(acc.accountId ? { accountId: acc.accountId } : {}),
        name: acc.name,
        accountType: acc.accountType,
        balance: parsedVal,
        referenceDate: editRefDate || getLocalDateString(new Date()),
        ...(editNotes.trim() ? { notes: editNotes.trim() } : {}),
      });
      setEditingAccountKey(null);
      onBalanceUpdated?.();
    } catch (err: unknown) {
      setInlineError(
        err instanceof Error ? err.message : "Erro ao salvar saldo.",
      );
    } finally {
      setIsSavingInline(false);
    }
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

  // Chart data for Inflows vs Outflows (separating known vs estimated fixed complement)
  const flowChartData = projectedFlow.map((item) => ({
    month: item.monthLabel || item.month || "",
    entradas: Number(item.totalInflows || 0),
    saidasConhecidas: Number(
      item.knownOutflows ??
        Number(item.automaticOutflows || 0) + Number(item.manualOutflows || 0),
    ),
    saidasEstimadas: Number(
      item.estimatedFixedCostComplement ?? item.estimatedOutflows ?? 0,
    ),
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
          1. TOP KPIS — SECTION 19 VISUAL ORDER
          ======================================================== */}
      <div className="tp-cockpit-kpi-grid">
        {/* 1. Capacidade Segura (Limite seguro pelo fluxo projetado) */}
        <div className="tp-kpi-card tp-cockpit-hero-card">
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Capacidade Segura</span>
            <div className="tp-kpi-icon-wrap tp-icon-teal">
              <ShieldCheck size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value tp-text-hero-safe">
              {formatCurrency(safeInvestmentCapacity)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info">
            <span
              className={`tp-badge ${
                safeInvestmentCapacity > 0 ? "tp-badge-success" : "tp-badge-warning"
              }`}
            >
              Limite seguro pelo fluxo projetado
            </span>
          </div>
        </div>

        {/* 2. Caixa Disponível Hoje */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Caixa Disponível Hoje</span>
            <div className="tp-kpi-icon-wrap tp-icon-blue">
              <Wallet size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value">{formatCurrency(availableCash)}</span>
          </div>
          <div className="tp-kpi-secondary-info">
            <span className="tp-text-muted">
              {activeBalances.length > 0
                ? `${activeBalances.length} contas ativas detalhadas abaixo`
                : "Saldos bancários e dinheiro em caixa"}
            </span>
          </div>
        </div>

        {/* 3. Total a Receber (Clickable Drilldown) */}
        <div
          className="tp-kpi-card tp-kpi-card-clickable"
          role="button"
          tabIndex={0}
          data-testid="kpi-total-receivables"
          onClick={() => setDrilldownKind("RECEIVABLES")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setDrilldownKind("RECEIVABLES");
            }
          }}
        >
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Total a Receber</span>
            <div className="tp-kpi-icon-wrap tp-icon-teal">
              <ArrowDownLeft size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value tp-text-emerald">
              {formatCurrency(totalReceivables)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info tp-kpi-breakdown-wrap">
            {overdueReceivables > 0 && (
              <span className="tp-badge tp-badge-warning" data-testid="kpi-receivables-overdue">
                {`Vencidos (${overdueReceivablesCount}): ${formatCompactCurrency(overdueReceivables)}`}
              </span>
            )}
            <span className="tp-text-muted">
              Mês: {formatCompactCurrency(currentMonthReceivables)} · Próx.:{" "}
              {formatCompactCurrency(futureReceivables)}
            </span>
            <span className="tp-kpi-drilldown-hint">
              Ver parcelas <ChevronRight size={12} />
            </span>
          </div>
        </div>

        {/* 4. Total a Pagar (Clickable Drilldown) */}
        <div
          className="tp-kpi-card tp-kpi-card-clickable"
          role="button"
          tabIndex={0}
          data-testid="kpi-total-payables"
          onClick={() => setDrilldownKind("PAYABLES")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setDrilldownKind("PAYABLES");
            }
          }}
        >
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Total a Pagar</span>
            <div className="tp-kpi-icon-wrap tp-icon-magenta">
              <ArrowUpRight size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value tp-text-rose">
              {formatCurrency(totalPayables)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info tp-kpi-breakdown-wrap">
            {overduePayables > 0 && (
              <span className="tp-badge tp-badge-warning" data-testid="kpi-payables-overdue">
                {`Vencidos (${overduePayablesCount}): ${formatCompactCurrency(overduePayables)}`}
              </span>
            )}
            <span className="tp-text-muted">
              Mês: {formatCompactCurrency(currentMonthPayables)} · Próx.:{" "}
              {formatCompactCurrency(futurePayables)}
            </span>
            <span className="tp-kpi-drilldown-hint">
              Ver parcelas <ChevronRight size={12} />
            </span>
          </div>
        </div>

        {/* 5. Menor Saldo Projetado */}
        <div
          className={`tp-kpi-card ${
            minProjectedBalance < 0
              ? "tp-card-danger-subtle"
              : minProjectedBalance < minReserve
                ? "tp-card-warning-subtle"
                : ""
          }`}
        >
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Menor Saldo Projetado</span>
            <div
              className={`tp-kpi-icon-wrap ${
                minProjectedBalance < 0
                  ? "tp-icon-magenta"
                  : minProjectedBalance < minReserve
                    ? "tp-icon-magenta"
                    : "tp-icon-cyan"
              }`}
            >
              <Calendar size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span
              className={`tp-kpi-value ${
                minProjectedBalance < 0
                  ? "tp-text-danger"
                  : minProjectedBalance < minReserve
                    ? "tp-text-warning"
                    : ""
              }`}
            >
              {formatCurrency(minProjectedBalance)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info">
            <span className="tp-badge tp-badge-muted">
              {formatMonthLabel(minProjectedBalanceMonth) ||
                minProjectedBalanceMonth ||
                "—"}
            </span>
            <span className="tp-text-muted">
              {minProjectedBalance < 0
                ? "Déficit previsto"
                : minProjectedBalance < minReserve
                  ? "Abaixo da reserva"
                  : "Posição estável"}
            </span>
          </div>
        </div>

        {/* 6. Reserva Mínima Operacional */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Reserva Mínima Operacional</span>
            <div className="tp-kpi-icon-wrap tp-icon-indigo">
              <Shield size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value">{formatCurrency(minReserve)}</span>
          </div>
          <div className="tp-kpi-secondary-info">
            <span className="tp-text-muted">Colchão de segurança configurado</span>
          </div>
        </div>

        {/* 7. Saldo Projetado 30 Dias */}
        <div className="tp-kpi-card">
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">Saldo Projetado 30 Dias</span>
            <div className="tp-kpi-icon-wrap tp-icon-cyan">
              <Clock size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value">
              {formatCurrency(projectedBalance30Days)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info">
            <span className="tp-text-muted">
              Caixa + parcelas em aberto nos próximos 30 dias
            </span>
          </div>
        </div>

        {/* 8. Custo Fixo Automático (Média 3M / 6M) */}
        <div className="tp-kpi-card" data-testid="kpi-auto-fixed-cost">
          <div className="tp-kpi-header">
            <span className="tp-kpi-label">
              {`Custo Fixo Médio (${activeFixedWindow}M)`}
            </span>
            <div className="tp-kpi-icon-wrap tp-icon-indigo">
              <Sliders size={16} />
            </div>
          </div>
          <div className="tp-kpi-value-wrap">
            <span className="tp-kpi-value">
              {formatCurrency(activeFixedAvg)}
            </span>
          </div>
          <div className="tp-kpi-secondary-info tp-kpi-fixed-window-row">
            <span className="tp-text-muted">
              {fixedModel && fixedModel.activeMonthsUsed.length > 0
                ? `${fixedModel.activeMonthsUsed.length}m completos`
                : "Base histórica automática"}
            </span>
            {onChangeFixedCostWindow && (
              <div className="tp-fixed-window-pills">
                <button
                  type="button"
                  className={`tp-mini-pill ${activeFixedWindow === 3 ? "is-active" : ""}`}
                  onClick={() => onChangeFixedCostWindow(3)}
                >
                  3M
                </button>
                <button
                  type="button"
                  className={`tp-mini-pill ${activeFixedWindow === 6 ? "is-active" : ""}`}
                  onClick={() => onChangeFixedCostWindow(6)}
                >
                  6M
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================
          1B. COMPOSIÇÃO DO CAIXA POR CONTA + EDIÇÃO INLINE (SECTIONS 2 & 3)
          ======================================================== */}
      <div
        className="tp-card tp-cockpit-cash-accounts-card"
        data-testid="cockpit-cash-accounts"
      >
        <div className="tp-card-header">
          <div>
            <h3 className="tp-card-title">Composição do Caixa Disponível por Conta</h3>
            <p className="tp-card-subtitle">
              Atualize saldos cotidianos diretamente abaixo — cada edição preserva o histórico anterior
            </p>
          </div>
          <div className="tp-cash-accounts-total-pill">
            <span className="tp-text-muted">Total em caixa:</span>
            <strong className="tp-text-blue">{formatCurrency(availableCash)}</strong>
          </div>
        </div>

        {inlineError && (
          <div className="tp-cockpit-inline-error" role="alert">
            <AlertCircle size={14} />
            <span>{inlineError}</span>
          </div>
        )}

        {activeBalances.length === 0 ? (
          <div className="tp-cash-accounts-empty">
            <span className="tp-text-muted">
              Nenhuma conta ativa com saldo registrada. Clique em "Atualizar Posição Financeira" para iniciar.
            </span>
          </div>
        ) : (
          <div className="tp-cash-accounts-list">
            {activeBalances.map((acc) => {
              const rowKey = acc.accountId ?? acc.id ?? acc.name;
              const isEditing = editingAccountKey === rowKey;

              return (
                <div
                  key={rowKey}
                  className={`tp-cash-account-row ${isEditing ? "is-editing" : ""}`}
                  data-testid={`cash-account-row-${acc.name}`}
                >
                  <div className="tp-cash-account-main">
                    <div className="tp-cash-account-identity">
                      <span className="tp-cash-account-name">{acc.name}</span>
                      <span className="tp-badge tp-badge-muted">
                        {accountTypeLabel(acc.accountType)}
                      </span>
                      <span className="tp-cash-account-date">
                        Ref.: {formatBrDate(acc.referenceDate)}
                      </span>
                    </div>

                    {!isEditing && (
                      <div className="tp-cash-account-right">
                        <span className="tp-cash-account-amount">
                          {formatCurrency(acc.balance)}
                        </span>
                        <button
                          type="button"
                          className="tp-btn-ghost tp-btn-xs tp-cash-edit-btn"
                          onClick={() => startInlineEdit(acc)}
                          aria-label={`Editar saldo de ${acc.name}`}
                          data-testid={`btn-edit-balance-${acc.name}`}
                        >
                          <Pencil size={13} />
                          <span>Editar</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing && (
                    <form
                      className="tp-cash-inline-form"
                      onSubmit={(e) => void handleSaveInlineBalance(e, acc)}
                      data-testid={`inline-form-${acc.name}`}
                    >
                      <div className="tp-cash-inline-field">
                        <label>Novo saldo (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          className="tp-cockpit-input"
                          value={editBalanceValue}
                          onChange={(e) => setEditBalanceValue(e.target.value)}
                          disabled={isSavingInline}
                          required
                          autoFocus
                        />
                      </div>
                      <div className="tp-cash-inline-field">
                        <label>Data de referência</label>
                        <input
                          type="date"
                          className="tp-cockpit-input"
                          value={editRefDate}
                          onChange={(e) => setEditRefDate(e.target.value)}
                          disabled={isSavingInline}
                          required
                        />
                      </div>
                      <div className="tp-cash-inline-field tp-cash-inline-notes">
                        <label>Observação (opcional)</label>
                        <input
                          type="text"
                          className="tp-cockpit-input"
                          placeholder="Ex: Conferido no extrato"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          disabled={isSavingInline}
                        />
                      </div>
                      <div className="tp-cash-inline-actions">
                        <button
                          type="submit"
                          className="tp-btn-primary tp-btn-sm"
                          disabled={isSavingInline}
                        >
                          <Check size={14} />
                          <span>{isSavingInline ? "Salvando..." : "Salvar"}</span>
                        </button>
                        <button
                          type="button"
                          className="tp-btn-ghost tp-btn-sm"
                          onClick={cancelInlineEdit}
                          disabled={isSavingInline}
                        >
                          <X size={14} />
                          <span>Cancelar</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}

            <div className="tp-cash-account-total-row" data-testid="cash-accounts-total-row">
              <span className="tp-cash-total-label">TOTAL</span>
              <strong className="tp-cash-total-value">
                {formatCurrency(availableCash)}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          2. DETERMINISTIC ALERTS SECTION (COMPACT)
          ======================================================== */}
      {alerts && alerts.length > 0 && (
        <div className="tp-cockpit-alerts-container" data-testid="cockpit-alerts">
          <div className="tp-cockpit-section-label">
            <AlertTriangle size={14} />
            <span>Alertas Operacionais &amp; Financeiros</span>
            <span className="tp-badge tp-badge-muted">{alerts.length}</span>
          </div>
          <div className="tp-cockpit-alerts-compact-list">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`tp-cockpit-alert-compact tp-alert-${alert.severity.toLowerCase()}`}
              >
                <div className="tp-alert-icon-box">
                  {alert.severity === "DANGER" ? (
                    <AlertCircle size={15} />
                  ) : alert.severity === "WARNING" ? (
                    <AlertTriangle size={15} />
                  ) : (
                    <Info size={15} />
                  )}
                </div>
                <div className="tp-alert-compact-body">
                  <span className="tp-alert-compact-tag">
                    {alert.severity === "DANGER"
                      ? "CRÍTICO"
                      : alert.severity === "WARNING"
                        ? "ATENÇÃO"
                        : "INFO"}
                  </span>
                  <strong className="tp-alert-compact-title">{alert.title}</strong>
                  <span className="tp-alert-compact-sep">—</span>
                  <span className="tp-alert-compact-message">{alert.message}</span>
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
              Evolução do caixa considerando parcelas abertas (TagPlus + Manuais) e complemento automático de custo fixo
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
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <XAxis
                dataKey="month"
                stroke="#64748b"
                tickLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
              />
              <YAxis
                stroke="#64748b"
                tickLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                tickFormatter={(val: number) => formatCompactCurrency(val)}
              />
              <Tooltip
                formatter={(val: any) => [formatCurrency(Number(val ?? 0)), "Saldo"]}
                labelFormatter={(label) => `Mês: ${label}`}
                contentStyle={{
                  backgroundColor: "#0d1322",
                  borderRadius: "8px",
                  border: "1px solid #1f2c48",
                  boxShadow: "0 8px 16px rgba(0, 0, 0, 0.5)",
                  color: "#f8fafc",
                }}
                itemStyle={{ color: "#38bdf8" }}
                labelStyle={{
                  color: "#94a3b8",
                  fontWeight: 600,
                  marginBottom: "4px",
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
                dot={(props: {
                  cx?: number;
                  cy?: number;
                  payload?: { isNegative?: boolean; isBelowReserve?: boolean };
                }) => {
                  const { cx, cy, payload } = props;
                  if (cx === undefined || cy === undefined)
                    return <span key="empty-dot" />;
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
          4. GRÁFICO ENTRADAS X SAÍDAS (REAL VS ESTIMADO)
          ======================================================== */}
      <div className="tp-chart-card tp-cockpit-flow-chart">
        <div className="tp-chart-header">
          <div>
            <h3 className="tp-chart-title">Entradas vs Saídas Projetadas por Mês</h3>
            <p className="tp-chart-subtitle">
              Separação visual entre saídas conhecidas (lançadas) e complemento estimado de custos fixos
            </p>
          </div>
          <div className="tp-chart-legend-custom">
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-emerald" />
              <span>Entradas</span>
            </span>
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-rose" />
              <span>Saídas Reais / Lançadas</span>
            </span>
            <span className="tp-legend-item">
              <span className="tp-legend-color tp-bg-amber" />
              <span>Complemento Fixo Estimado</span>
            </span>
          </div>
        </div>

        <div className="tp-chart-body" style={{ height: 260, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={flowChartData}
              margin={{ top: 15, right: 25, left: 10, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(255, 255, 255, 0.08)"
              />
              <XAxis
                dataKey="month"
                stroke="#64748b"
                tickLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
              />
              <YAxis
                stroke="#64748b"
                tickLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                tickFormatter={(val: number) => formatCompactCurrency(val)}
              />
              <Tooltip
                formatter={(val: any, name: any) => [
                  formatCurrency(Number(val ?? 0)),
                  name === "entradas"
                    ? "Entradas"
                    : name === "saidasConhecidas"
                      ? "Saídas Reais / Lançadas"
                      : "Complemento Fixo Estimado",
                ]}
                labelFormatter={(label) => `Mês: ${label}`}
                contentStyle={{
                  backgroundColor: "#0d1322",
                  borderRadius: "8px",
                  border: "1px solid #1f2c48",
                  boxShadow: "0 8px 16px rgba(0, 0, 0, 0.5)",
                  color: "#f8fafc",
                }}
                labelStyle={{
                  color: "#94a3b8",
                  fontWeight: 600,
                  marginBottom: "4px",
                }}
              />
              <Bar
                dataKey="entradas"
                name="entradas"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="saidasConhecidas"
                name="saidasConhecidas"
                stackId="out"
                fill="#f43f5e"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="saidasEstimadas"
                name="saidasEstimadas"
                stackId="out"
                fill="#f59e0b"
                radius={[4, 4, 0, 0]}
              />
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
              <span className="tp-comp-label">TagPlus Corrente (Automático)</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.tagplus)} (
                {Math.round((rawInflows.tagplus / totalInflowsComp) * 100)}%)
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
              <span className="tp-comp-label">Cartão a Receber (Manual)</span>
              <span className="tp-comp-val">
                {formatCurrency(rawInflows.card)} (
                {Math.round((rawInflows.card / totalInflowsComp) * 100)}%)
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
                {Math.round((rawInflows.manual / totalInflowsComp) * 100)}%)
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
                {Math.round((rawInflows.other / totalInflowsComp) * 100)}%)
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
            <h4 className="tp-card-title">Saídas Lançadas por Categoria</h4>
            <span className="tp-card-header-total">
              {formatCurrency(rawOutflows.total)}
            </span>
          </div>
          <div className="tp-composition-items">
            <div className="tp-composition-row">
              <span className="tp-comp-label">Fornecedores / Estoque</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.suppliers)} (
                {Math.round((rawOutflows.suppliers / totalOutflowsComp) * 100)}%)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-rose"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.suppliers / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Custos Fixos / Operacionais</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.fixedCosts)} (
                {Math.round((rawOutflows.fixedCosts / totalOutflowsComp) * 100)}%)
              </span>
            </div>
            <div className="tp-comp-progress-bar">
              <div
                className="tp-comp-progress-fill tp-bg-amber"
                style={{
                  width: `${Math.min(
                    100,
                    (rawOutflows.fixedCosts / totalOutflowsComp) * 100,
                  )}%`,
                }}
              />
            </div>

            <div className="tp-composition-row">
              <span className="tp-comp-label">Impostos</span>
              <span className="tp-comp-val">
                {formatCurrency(rawOutflows.taxes)} (
                {Math.round((rawOutflows.taxes / totalOutflowsComp) * 100)}%)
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
                {Math.round((rawOutflows.loans / totalOutflowsComp) * 100)}%)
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
                {Math.round((rawOutflows.other / totalOutflowsComp) * 100)}%)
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

      {/* Drilldown Modal (Total a Receber / Total a Pagar) */}
      <CockpitDrilldownModal
        isOpen={drilldownKind !== null}
        kind={drilldownKind ?? "RECEIVABLES"}
        drilldown={
          drilldownKind === "PAYABLES"
            ? overview.payablesDrilldown
            : overview.receivablesDrilldown
        }
        onClose={() => setDrilldownKind(null)}
      />
    </div>
  );
}
