import {
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { MonthlyProjectedFlow } from "../../api/cockpit";
import { formatCurrency } from "../../utils/formatters";

interface CockpitProjectedFlowTabProps {
  projectedFlow: MonthlyProjectedFlow[];
  minimumReserve: number;
}

export function CockpitProjectedFlowTab({
  projectedFlow,
  minimumReserve,
}: CockpitProjectedFlowTabProps) {
  const flow = Array.isArray(projectedFlow) ? projectedFlow : [];
  const reserve = Number(minimumReserve || 50000);

  return (
    <div className="tp-cockpit-tab-content">
      <div className="tp-table-container-card">
        <div className="tp-card-header">
          <div>
            <h3 className="tp-card-title">Fluxo de Caixa Projetado Mês a Mês</h3>
            <p className="tp-card-subtitle">
              Projeção temporal detalhando entradas e saídas automáticas, manuais e
              estimadas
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
                <th className="tp-th-right">Entradas Manuais</th>
                <th className="tp-th-right">Entradas Estimadas</th>
                <th className="tp-th-right tp-th-highlight-in">Total Entradas</th>
                <th className="tp-th-right">
                  <span className="tp-col-badge-tagplus">Saídas TagPlus</span>
                </th>
                <th className="tp-th-right">Saídas Manuais</th>
                <th className="tp-th-right">Saídas Estimadas</th>
                <th className="tp-th-right tp-th-highlight-out">Total Saídas</th>
                <th className="tp-th-right">Resultado Líquido</th>
                <th className="tp-th-right tp-th-highlight-balance">Saldo Final</th>
                <th className="tp-th-right">Capacidade Segura</th>
                <th className="tp-th-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {flow.length === 0 ? (
                <tr>
                  <td colSpan={14} className="tp-text-center tp-text-muted" style={{ padding: "24px" }}>
                    Nenhum fluxo projetado encontrado para o horizonte selecionado.
                  </td>
                </tr>
              ) : (
                flow.map((row, idx) => {
                  const isNeg = Boolean(row.isNegative ?? row.isNegativeBalance);
                  const isBelow = Boolean(row.isBelowReserve);
                  const net = Number(row.netFlow ?? row.netCashFlow ?? 0);
                  const safeCap = Number(row.monthlySafeCapacity ?? row.safeInvestmentCapacity ?? 0);

                  const statusBadge = isNeg ? (
                    <span className="tp-badge tp-badge-danger" title="Caixa negativo previsto!">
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
                    <span className="tp-badge tp-badge-success" title="Saldo preserva a reserva">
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
                      <td className="tp-td-left tp-fw-semibold">{row.monthLabel || row.month}</td>
                      <td className="tp-td-right">{formatCurrency(Number(row.initialBalance || 0))}</td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.automaticInflows || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.manualInflows || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.estimatedInflows || 0))}
                      </td>
                      <td className="tp-td-right tp-fw-semibold tp-text-emerald">
                        {formatCurrency(Number(row.totalInflows || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.automaticOutflows || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.manualOutflows || 0))}
                      </td>
                      <td className="tp-td-right tp-text-muted">
                        {formatCurrency(Number(row.estimatedOutflows || 0))}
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
