import { X, AlertTriangle, ArrowDownLeft, ArrowUpRight, Calendar } from "lucide-react";
import type { CockpitDrilldown } from "../../api/cockpit";
import { formatCurrency } from "../../utils/formatters";

interface CockpitDrilldownModalProps {
  isOpen: boolean;
  kind: "RECEIVABLES" | "PAYABLES";
  drilldown?: CockpitDrilldown;
  onClose: () => void;
}

function formatBrDate(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate || "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function originLabel(origin: string): string {
  if (origin === "TAGPLUS") return "TagPlus";
  if (origin === "CARD") return "Cartão";
  if (origin === "MANUAL") return "Manual";
  return "Outro";
}

export function CockpitDrilldownModal({
  isOpen,
  kind,
  drilldown,
  onClose,
}: CockpitDrilldownModalProps) {
  if (!isOpen) return null;

  const isReceivables = kind === "RECEIVABLES";
  const title = isReceivables
    ? "Detalhamento — Total a Receber"
    : "Detalhamento — Total a Pagar";
  const subtitle = isReceivables
    ? "Parcelas em aberto da operação corrente (TagPlus) e recebíveis manuais/cartão por vencimento"
    : "Parcelas em aberto da operação corrente (TagPlus) e contas manuais por vencimento";

  const groups = drilldown?.groups ?? [];

  return (
    <div
      className="tp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={
        isReceivables ? "cockpit-receivables-drilldown" : "cockpit-payables-drilldown"
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tp-modal-card tp-modal-cockpit-update tp-modal-cockpit-drilldown">
        {/* Header */}
        <div className="tp-modal-header">
          <div className="tp-modal-title-group">
            <span
              className={`tp-kpi-icon-wrap ${
                isReceivables ? "tp-icon-teal" : "tp-icon-magenta"
              }`}
            >
              {isReceivables ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
            </span>
            <div>
              <h3 className="tp-modal-title">{title}</h3>
              <p className="tp-modal-subtitle">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn-icon"
            onClick={onClose}
            aria-label="Fechar detalhamento"
          >
            <X size={18} />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="tp-drilldown-summary-strip">
          <div className="tp-drilldown-stat">
            <span className="tp-drilldown-stat-label">Total ({drilldown?.totalCount ?? 0})</span>
            <strong
              className={`tp-drilldown-stat-value ${
                isReceivables ? "tp-text-emerald" : "tp-text-rose"
              }`}
            >
              {formatCurrency(drilldown?.totalAmount ?? 0)}
            </strong>
          </div>
          <div className="tp-drilldown-stat tp-drilldown-stat-overdue">
            <span className="tp-drilldown-stat-label">
              Vencidos ({drilldown?.overdueCount ?? 0})
            </span>
            <strong className="tp-drilldown-stat-value tp-text-warning">
              {formatCurrency(drilldown?.overdueAmount ?? 0)}
            </strong>
          </div>
          <div className="tp-drilldown-stat">
            <span className="tp-drilldown-stat-label">
              Mês Atual ({drilldown?.currentMonthCount ?? 0})
            </span>
            <strong className="tp-drilldown-stat-value">
              {formatCurrency(drilldown?.currentMonthAmount ?? 0)}
            </strong>
          </div>
          <div className="tp-drilldown-stat">
            <span className="tp-drilldown-stat-label">
              Próximos Meses ({drilldown?.futureMonthsCount ?? 0})
            </span>
            <strong className="tp-drilldown-stat-value">
              {formatCurrency(drilldown?.futureMonthsAmount ?? 0)}
            </strong>
          </div>
        </div>

        {/* Body */}
        <div className="tp-modal-body tp-drilldown-body">
          {groups.length === 0 ? (
            <div className="tp-state-card tp-state-empty">
              <div className="tp-state-content">
                <h4 className="tp-state-title">Nenhuma parcela em aberto</h4>
                <p className="tp-state-message">
                  Não existem lançamentos em aberto dentro do horizonte selecionado.
                </p>
              </div>
            </div>
          ) : (
            groups.map((group) => (
              <div
                key={group.bucketKey}
                className={`tp-drilldown-group ${
                  group.isOverdue ? "is-overdue" : ""
                }`}
                data-testid={`drilldown-group-${group.bucketKey}`}
              >
                <div className="tp-drilldown-group-header">
                  <div className="tp-drilldown-group-title">
                    {group.isOverdue ? (
                      <AlertTriangle size={15} className="tp-text-warning" />
                    ) : (
                      <Calendar size={15} className="tp-text-cyan" />
                    )}
                    <span>{group.label}</span>
                    <span className="tp-badge tp-badge-muted">
                      {group.count} {group.count === 1 ? "parcela" : "parcelas"}
                    </span>
                  </div>
                  <div className="tp-drilldown-group-subtotal">
                    <span className="tp-text-muted">Subtotal:</span>
                    <strong
                      className={
                        group.isOverdue
                          ? "tp-text-warning"
                          : isReceivables
                            ? "tp-text-emerald"
                            : "tp-text-rose"
                      }
                    >
                      {formatCurrency(group.subtotal)}
                    </strong>
                  </div>
                </div>

                <div className="tp-cockpit-table-wrap">
                  <table className="tp-cockpit-table">
                    <thead>
                      <tr>
                        <th>{isReceivables ? "Cliente" : "Fornecedor / Descrição"}</th>
                        <th>{isReceivables ? "Documento" : "Categoria"}</th>
                        <th className="tp-th-right">Valor</th>
                        <th className="tp-th-center">Vencimento</th>
                        <th className="tp-th-center">Origem</th>
                        <th className="tp-th-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="tp-drilldown-main-cell">
                              <span className="tp-fw-semibold">{item.counterparty}</span>
                              {item.description &&
                                item.description !== item.counterparty && (
                                  <span className="tp-drilldown-sub-desc">
                                    {item.description}
                                  </span>
                                )}
                            </div>
                          </td>
                          <td className="tp-text-muted">
                            {isReceivables ? (
                              item.documentNumber ||
                              (item.installmentNumber && item.installmentCount
                                ? `Parc. ${item.installmentNumber}/${item.installmentCount}`
                                : item.sourceId
                                  ? `#${item.sourceId}`
                                  : "—")
                            ) : (
                              <div className="tp-drilldown-cat-wrap">
                                <span>{item.category || "Outros"}</span>
                                {item.isFixedOperational && (
                                  <span className="tp-badge tp-badge-cyan">Fixo</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td
                            className={`tp-th-right tp-fw-bold ${
                              isReceivables ? "tp-text-emerald" : "tp-text-rose"
                            }`}
                          >
                            {formatCurrency(item.amount)}
                          </td>
                          <td className="tp-th-center">{formatBrDate(item.dueDate)}</td>
                          <td className="tp-th-center">
                            <span className="tp-badge tp-badge-muted">
                              {originLabel(item.origin)}
                            </span>
                          </td>
                          <td className="tp-th-center">
                            <span
                              className={`tp-badge ${
                                item.status === "OVERDUE"
                                  ? "tp-badge-warning"
                                  : "tp-badge-success"
                              }`}
                            >
                              {item.status === "OVERDUE" ? "Vencido" : "A vencer"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="tp-modal-footer">
          <button type="button" className="tp-btn-secondary" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
