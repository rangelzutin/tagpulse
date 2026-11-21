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
            <span>Reserva Mínima: {formatCurrency(minimumReserve)}</span>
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
              {projectedFlow.map((row) => {
                const statusBadge = row.isNegativeBalance ? (
                  <span className="tp-badge tp-badge-danger" title="Caixa negativo previsto!">
                    <AlertCircle size={12} />
                    <span>Negativo</span>
                  </span>
                ) : row.isBelowReserve ? (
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
                    key={row.monthKey}
                    className={`tp-tr-flow ${
                      row.isNegativeBalance
                        ? "tp-row-danger"
                        : row.isBelowReserve
                        ? "tp-row-warning"
                        : ""
                    }`}
                  >
                    <td className="tp-td-left tp-fw-semibold">{row.monthLabel}</td>
                    <td className="tp-td-right">{formatCurrency(row.initialBalance)}</td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.automaticInflows)}
                    </td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.manualInflows)}
                    </td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.estimatedInflows)}
                    </td>
                    <td className="tp-td-right tp-fw-semibold tp-text-emerald">
                      {formatCurrency(row.totalInflows)}
                    </td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.automaticOutflows)}
                    </td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.manualOutflows)}
                    </td>
                    <td className="tp-td-right tp-text-muted">
                      {formatCurrency(row.estimatedOutflows)}
                    </td>
                    <td className="tp-td-right tp-fw-semibold tp-text-rose">
                      {formatCurrency(row.totalOutflows)}
                    </td>
                    <td
                      className={`tp-td-right tp-fw-semibold ${
                        row.netFlow >= 0 ? "tp-text-emerald" : "tp-text-rose"
                      }`}
                    >
                      {row.netFlow > 0 ? "+" : ""}
                      {formatCurrency(row.netFlow)}
                    </td>
                    <td
                      className={`tp-td-right tp-fw-bold ${
                        row.isNegativeBalance
                          ? "tp-text-danger"
                          : row.isBelowReserve
                          ? "tp-text-warning"
                          : "tp-text-blue"
                      }`}
                    >
                      {formatCurrency(row.finalBalance)}
                    </td>
                    <td className="tp-td-right tp-text-emerald tp-fw-semibold">
                      {formatCurrency(row.monthlySafeCapacity)}
                    </td>
                    <td className="tp-td-center">{statusBadge}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
