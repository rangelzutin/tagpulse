import {
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Info,
} from "lucide-react";
import type {
  FixedCostProjectionModel,
  FixedCostWindowMonths,
  MonthlyProjectedFlow,
} from "../../api/cockpit";
import { formatCurrency, formatMonthLabel } from "../../utils/formatters";

interface CockpitProjectedFlowTabProps {
  projectedFlow: MonthlyProjectedFlow[];
  minimumReserve: number;
  fixedCostModel?: FixedCostProjectionModel;
  onChangeFixedCostWindow?: (windowMonths: FixedCostWindowMonths) => void;
}

export function CockpitProjectedFlowTab({
  projectedFlow,
  minimumReserve,
  fixedCostModel,
  onChangeFixedCostWindow,
}: CockpitProjectedFlowTabProps) {
  const flow = Array.isArray(projectedFlow) ? projectedFlow : [];
  const reserve = Number(minimumReserve || 50000);

  return (
    <div className="tp-cockpit-tab-content">
      {/* Automatic Fixed-Cost Transparency Strip (Sections 11, 13, 14) */}
      {fixedCostModel && (
        <div
          className="tp-cockpit-info-banner tp-fixed-cost-banner"
          data-testid="fixed-cost-model-banner"
        >
          <div className="tp-info-icon">
            <Info size={18} className="tp-text-cyan" />
          </div>
          <div className="tp-info-text">
            <div className="tp-fixed-banner-top">
              <h4 className="tp-info-title">
                {`Projeção Complementar de Custos Fixos (${fixedCostModel.windowMonths}M):`}{" "}
                <strong>{formatCurrency(fixedCostModel.activeAverage)}/mês</strong>
              </h4>
              {onChangeFixedCostWindow && (
                <div className="tp-fixed-window-pills">
                  <button
                    type="button"
                    className={`tp-mini-pill ${
                      fixedCostModel.windowMonths === 3 ? "is-active" : ""
                    }`}
                    onClick={() => onChangeFixedCostWindow(3)}
                  >
                    Média 3M ({formatCurrency(fixedCostModel.average3m)})
                  </button>
                  <button
                    type="button"
                    className={`tp-mini-pill ${
                      fixedCostModel.windowMonths === 6 ? "is-active" : ""
                    }`}
                    onClick={() => onChangeFixedCostWindow(6)}
                  >
                    Média 6M ({formatCurrency(fixedCostModel.average6m)})
                  </button>
                </div>
              )}
            </div>
            <p className="tp-info-subtext">
              Baseado em meses completos e comparáveis (
              {fixedCostModel.activeMonthsUsed.length > 0
                ? fixedCostModel.activeMonthsUsed.map(formatMonthLabel).join(", ")
                : "sem histórico completo"}
              ). O <strong>Complemento Estimado</strong> nunca duplica custos fixos já
              lançados no mês:{" "}
              <code>MAX(Média − Fixos já conhecidos no mês, 0)</code>.
            </p>
          </div>
        </div>
      )}

      <div className="tp-table-container-card">
        <div className="tp-card-header">
          <div>
            <h3 className="tp-card-title">Fluxo de Caixa Projetado Mês a Mês</h3>
            <p className="tp-card-subtitle">
              Separação explícita entre valores reais/lançados (TagPlus Corrente + Manuais) e
              complemento estimado de custos fixos
            </p>
          </div>
          <div className="tp-card-header-badge">
            <ShieldCheck size={14} className="tp-text-indigo" />
            <span>Reserva Mínima: {formatCurrency(reserve)}</span>
          </div>
        </div>

        <div className="tp-table-responsive">
          <table
            className="tp-table tp-table-cockpit-flow"
            data-testid="projected-flow-table"
          >
            <thead>
              <tr>
                <th className="tp-th-left">Mês</th>
                <th className="tp-th-right">Saldo Inicial</th>
                <th className="tp-th-right">
                  <span className="tp-col-badge-tagplus">Entradas TagPlus</span>
                </th>
                <th className="tp-th-right">Entradas Manuais / Cartão</th>
                <th className="tp-th-right tp-th-highlight-in">Total Entradas</th>
                <th className="tp-th-right">
                  <span className="tp-col-badge-real">Saídas Conhecidas (Real)</span>
                </th>
                <th className="tp-th-right">
                  <span className="tp-col-badge-estimated">Complemento Fixo (Estimado)</span>
                </th>
                <th className="tp-th-right tp-th-highlight-out">Saídas Projetadas</th>
                <th className="tp-th-right">Resultado Líquido</th>
                <th className="tp-th-right tp-th-highlight-balance">Saldo Final</th>
                <th className="tp-th-right">Limite Seguro</th>
                <th className="tp-th-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {flow.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="tp-text-center tp-text-muted"
                    style={{ padding: "24px" }}
                  >
                    Nenhum fluxo projetado encontrado para o horizonte selecionado.
                  </td>
                </tr>
              ) : (
                flow.map((row, idx) => {
                  const isNeg = Boolean(row.isNegative ?? row.isNegativeBalance);
                  const isBelow = Boolean(row.isBelowReserve);
                  const net = Number(row.netFlow ?? row.netCashFlow ?? 0);
                  const safeCap = Number(
                    row.monthlySafeCapacity ?? row.safeInvestmentCapacity ?? 0,
                  );
                  const knownOut = Number(
                    row.knownOutflows ??
                      Number(row.automaticOutflows || 0) +
                        Number(row.manualOutflows || 0),
                  );
                  const knownFixed = Number(row.knownFixedOperationalOutflows ?? 0);
                  const estimatedComp = Number(
                    row.estimatedFixedCostComplement ?? row.estimatedOutflows ?? 0,
                  );
                  const overdueIn = Number(row.overdueInflows ?? 0);

                  const statusBadge = isNeg ? (
                    <span
                      className="tp-badge tp-badge-danger"
                      title="Caixa negativo previsto!"
                    >
                      <AlertCircle size={12} />
                      <span>Negativo</span>
                    </span>
                  ) : isBelow ? (
                    <span
                      className="tp-badge tp-badge-warning"
                      title="Abaixo da reserva mínima de segurança"
                    >
                      <AlertTriangle size={12} />
                      <span>&lt; Reserva</span>
                    </span>
                  ) : (
                    <span
                      className="tp-badge tp-badge-success"
                      title="Saldo preserva a reserva"
                    >
                      <CheckCircle2 size={12} />
                      <span>Normal</span>
                    </span>
                  );

                  return (
                    <tr
                      key={row.monthKey || row.month || String(idx)}
                      className={`tp-tr-flow ${
                        isNeg
                          ? "tp-row-danger"
                          : isBelow
                            ? "tp-row-warning"
                            : ""
                      }`}
                    >
                      <td className="tp-td-left tp-fw-semibold">
                        {row.monthLabel || row.month}
                      </td>
                      <td className="tp-td-right">
                        {formatCurrency(Number(row.initialBalance || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        <div>{formatCurrency(Number(row.automaticInflows || 0))}</div>
                        {overdueIn > 0 && (
                          <div className="tp-cell-sub-warning">
                            inclui {formatCurrency(overdueIn)} vencidos
                          </div>
                        )}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.manualInflows || 0))}
                      </td>
                      <td className="tp-td-right tp-fw-semibold tp-text-emerald">
                        {formatCurrency(Number(row.totalInflows || 0))}
                      </td>
                      <td className="tp-td-right">
                        <div>{formatCurrency(knownOut)}</div>
                        {knownFixed > 0 && (
                          <div className="tp-cell-sub-muted">
                            fixos lançados: {formatCurrency(knownFixed)}
                          </div>
                        )}
                      </td>
                      <td className="tp-td-right tp-text-warning">
                        <div>{formatCurrency(estimatedComp)}</div>
                        {estimatedComp > 0 && (
                          <div className="tp-cell-sub-muted">estimado</div>
                        )}
                      </td>
                      <td className="tp-td-right tp-fw-semibold tp-text-rose">
                        {formatCurrency(Number(row.totalOutflows || 0))}
                      </td>
                      <td
                        className={`tp-td-right tp-fw-semibold ${
                          net >= 0 ? "tp-text-emerald" : "tp-text-rose"
                        }`}
                      >
                        {net > 0 ? "+" : ""}
                        {formatCurrency(net)}
                      </td>
                      <td
                        className={`tp-td-right tp-fw-bold ${
                          isNeg
                            ? "tp-text-danger"
                            : isBelow
                              ? "tp-text-warning"
                              : "tp-text-blue"
                        }`}
                      >
                        {formatCurrency(Number(row.finalBalance || 0))}
                      </td>
                      <td className="tp-td-right tp-text-emerald tp-fw-semibold">
                        {formatCurrency(safeCap)}
                      </td>
                      <td className="tp-td-center">{statusBadge}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
