import { useState, useEffect } from "react";
import {
  X,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Settings2,
  Plus,
  Trash2,
  Check,
  History,
  AlertCircle,
  Clock,
} from "lucide-react";
import type {
  ConfidenceLevel,
  CreateAccountBalanceInput,
  CreateManualPayableInput,
  CreateManualReceivableInput,
  FinancialAccountBalance,
  FinancialCockpitSettings,
  ManualPayable,
  ManualReceivable,
  ManualStatus,
  UpdateCockpitSettingsInput,
} from "../../api/cockpit";
import {
  createAccountBalance,
  createManualPayable,
  createManualReceivable,
  deleteManualPayable,
  deleteManualReceivable,
  fetchAccountBalancesHistory,
  fetchManualPayables,
  fetchManualReceivables,
  updateCockpitSettings,
  updateManualPayable,
  updateManualReceivable,
} from "../../api/cockpit";
import { formatCurrency, getLocalDateString } from "../../utils/formatters";

interface CockpitManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  settings?: FinancialCockpitSettings | null;
  lastManualUpdateAt: string | null;
}

type ModalTab = "balances" | "receivables" | "payables" | "settings";

export function CockpitManualModal({
  isOpen,
  onClose,
  onSuccess,
  settings: initialSettings,
  lastManualUpdateAt,
}: CockpitManualModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>("balances");

  // Balance Form State
  const [balanceName, setBalanceName] = useState("Bradesco");
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceType, setBalanceType] = useState("BANK");
  const [balanceDate, setBalanceDate] = useState(() => getLocalDateString());
  const [balanceNotes, setBalanceNotes] = useState("");
  const [balanceHistory, setBalanceHistory] = useState<FinancialAccountBalance[]>([]);

  // Manual Receivable Form State
  const [recDescription, setRecDescription] = useState("");
  const [recSource, setRecSource] = useState("CARD");
  const [recAmount, setRecAmount] = useState("");
  const [recDueDate, setRecDueDate] = useState(() => getLocalDateString());
  const [recConfidence, setRecConfidence] = useState<ConfidenceLevel>("EXPECTED");
  const [recNotes, setRecNotes] = useState("");
  const [receivablesList, setReceivablesList] = useState<ManualReceivable[]>([]);

  // Manual Payable Form State
  const [payDescription, setPayDescription] = useState("");
  const [payCategory, setPayCategory] = useState("Custos Fixos");
  const [payAmount, setPayAmount] = useState("");
  const [payDueDate, setPayDueDate] = useState(() => getLocalDateString());
  const [payConfidence, setPayConfidence] = useState<ConfidenceLevel>("EXPECTED");
  const [payNotes, setPayNotes] = useState("");
  const [payablesList, setPayablesList] = useState<ManualPayable[]>([]);

  // Settings State
  const [minReserve, setMinReserve] = useState(
    String(initialSettings?.minimumReserve ?? 50000),
  );
  const [defFixedCost, setDefFixedCost] = useState(
    String(initialSettings?.defaultFixedCostEstimate ?? 0),
  );
  const [horizonMonths, setHorizonMonths] = useState(
    initialSettings?.projectionHorizonMonths || 6,
  );

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Load initial data when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    void (async () => {
      try {
        setIsLoading(true);
        const [hist, recs, pays] = await Promise.all([
          fetchAccountBalancesHistory(),
          fetchManualReceivables(),
          fetchManualPayables(),
        ]);
        setBalanceHistory(hist);
        setReceivablesList(recs);
        setPayablesList(pays);
      } catch (err) {
        console.error("Erro ao carregar dados do modal de lançamento:", err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [isOpen]);

  if (!isOpen) return null;

  // 1. Submit Balance Entry (preserves history)
  const handleAddBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(balanceAmount.replace(",", "."));
    if (isNaN(num)) {
      setErrorMsg("Valor inválido para o saldo.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await createAccountBalance({
        name: balanceName,
        balance: num,
        accountType: balanceType,
        referenceDate: balanceDate,
        notes: balanceNotes || undefined,
      });

      const updatedHist = await fetchAccountBalancesHistory();
      setBalanceHistory(updatedHist);
      setBalanceAmount("");
      setBalanceNotes("");
      setSuccessMsg(`Saldo de ${balanceName} registrado com sucesso (histórico preservado).`);
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar saldo.");
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Submit Manual Receivable
  const handleAddReceivable = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(recAmount.replace(",", "."));
    if (isNaN(num) || num <= 0) {
      setErrorMsg("Valor inválido para o recebível.");
      return;
    }
    if (!recDescription) {
      setErrorMsg("Descrição obrigatória.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await createManualReceivable({
        description: recDescription,
        source: recSource,
        amount: num,
        dueDate: recDueDate,
        confidence: recConfidence,
        notes: recNotes || undefined,
      });

      const updated = await fetchManualReceivables();
      setReceivablesList(updated);
      setRecDescription("");
      setRecAmount("");
      setRecNotes("");
      setSuccessMsg("Recebível manual cadastrado com sucesso.");
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao cadastrar recebível.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateReceivableStatus = async (
    id: string,
    newStatus: ManualStatus,
  ) => {
    try {
      setIsLoading(true);
      await updateManualReceivable(id, { status: newStatus });
      const updated = await fetchManualReceivables();
      setReceivablesList(updated);
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao atualizar status.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteReceivable = async (id: string) => {
    try {
      setIsLoading(true);
      await deleteManualReceivable(id);
      const updated = await fetchManualReceivables();
      setReceivablesList(updated);
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao excluir recebível.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Submit Manual Payable
  const handleAddPayable = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(payAmount.replace(",", "."));
    if (isNaN(num) || num <= 0) {
      setErrorMsg("Valor inválido para a conta a pagar.");
      return;
    }
    if (!payDescription) {
      setErrorMsg("Descrição obrigatória.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await createManualPayable({
        description: payDescription,
        category: payCategory,
        amount: num,
        dueDate: payDueDate,
        confidence: payConfidence,
        notes: payNotes || undefined,
      });

      const updated = await fetchManualPayables();
      setPayablesList(updated);
      setPayDescription("");
      setPayAmount("");
      setPayNotes("");
      setSuccessMsg("Conta a pagar manual cadastrada com sucesso.");
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao cadastrar conta a pagar.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdatePayableStatus = async (
    id: string,
    newStatus: ManualStatus,
  ) => {
    try {
      setIsLoading(true);
      await updateManualPayable(id, { status: newStatus });
      const updated = await fetchManualPayables();
      setPayablesList(updated);
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao atualizar status.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeletePayable = async (id: string) => {
    try {
      setIsLoading(true);
      await deleteManualPayable(id);
      const updated = await fetchManualPayables();
      setPayablesList(updated);
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao excluir conta a pagar.");
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const resNum = parseFloat(minReserve.replace(",", "."));
    const fixNum = parseFloat(defFixedCost.replace(",", "."));
    if (isNaN(resNum) || isNaN(fixNum)) {
      setErrorMsg("Valores numéricos inválidos.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await updateCockpitSettings({
        minimumReserve: resNum,
        defaultFixedCostEstimate: fixNum,
        projectionHorizonMonths: horizonMonths,
      });
      setSuccessMsg("Configurações atualizadas com sucesso!");
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao atualizar configurações.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="tp-modal-backdrop" onClick={onClose}>
      <div
        className="tp-modal tp-modal-cockpit-update"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Atualizar Posição Financeira"
      >
        {/* Modal Header */}
        <div className="tp-modal-header">
          <div className="tp-modal-title-group">
            <h2 className="tp-modal-title">Atualizar Posição Financeira</h2>
            <div className="tp-modal-subtitle-wrap">
              <Clock size={13} className="tp-text-muted" />
              <span>
                Última atualização manual:{" "}
                <strong>
                  {lastManualUpdateAt
                    ? new Date(lastManualUpdateAt).toLocaleString("pt-BR")
                    : "Nenhuma registrada"}
                </strong>
              </span>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn-close"
            onClick={onClose}
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Nav Tabs */}
        <div className="tp-modal-tabs">
          <button
            type="button"
            className={`tp-modal-tab-btn ${activeTab === "balances" ? "is-active" : ""}`}
            onClick={() => setActiveTab("balances")}
          >
            <Wallet size={15} />
            <span>Saldos Bancários / Caixa</span>
          </button>
          <button
            type="button"
            className={`tp-modal-tab-btn ${activeTab === "receivables" ? "is-active" : ""}`}
            onClick={() => setActiveTab("receivables")}
          >
            <ArrowDownLeft size={15} />
            <span>Cartão & Recebíveis Manuais</span>
          </button>
          <button
            type="button"
            className={`tp-modal-tab-btn ${activeTab === "payables" ? "is-active" : ""}`}
            onClick={() => setActiveTab("payables")}
          >
            <ArrowUpRight size={15} />
            <span>Contas a Pagar Manuais</span>
          </button>
          <button
            type="button"
            className={`tp-modal-tab-btn ${activeTab === "settings" ? "is-active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <Settings2 size={15} />
            <span>Reserva & Parâmetros</span>
          </button>
        </div>

        {/* Feedback Alerts */}
        {errorMsg && (
          <div className="tp-alert-banner tp-alert-danger" role="alert">
            <AlertCircle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="tp-alert-banner tp-alert-success" role="alert">
            <Check size={15} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="tp-modal-body">
          {/* TAB 1: SALDOS BANCÁRIOS */}
          {activeTab === "balances" && (
            <div className="tp-modal-pane">
              <form onSubmit={handleAddBalance} className="tp-compact-form">
                <h4 className="tp-form-section-title">Registrar Novo Saldo de Conta</h4>
                <div className="tp-form-grid-3">
                  <div className="tp-form-group">
                    <label className="tp-form-label">Nome da Conta / Banco</label>
                    <input
                      type="text"
                      className="tp-input"
                      value={balanceName}
                      onChange={(e) => setBalanceName(e.target.value)}
                      placeholder="Ex: Bradesco, Inter, Caixa Dinheiro"
                      required
                    />
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Saldo Atual (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-input"
                      value={balanceAmount}
                      onChange={(e) => setBalanceAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Data de Referência</label>
                    <input
                      type="date"
                      className="tp-input"
                      value={balanceDate}
                      onChange={(e) => setBalanceDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="tp-form-row">
                  <div className="tp-form-group tp-flex-1">
                    <label className="tp-form-label">Tipo de Conta</label>
                    <select
                      className="tp-select"
                      value={balanceType}
                      onChange={(e) => setBalanceType(e.target.value)}
                    >
                      <option value="BANK">Conta Bancária Corrente</option>
                      <option value="INVESTMENT">Aplicação / Investimento Liquidez</option>
                      <option value="CASH">Dinheiro Físico em Caixa</option>
                      <option value="OTHER">Outro</option>
                    </select>
                  </div>
                  <div className="tp-form-group tp-flex-2">
                    <label className="tp-form-label">Observações (opcional)</label>
                    <input
                      type="text"
                      className="tp-input"
                      value={balanceNotes}
                      onChange={(e) => setBalanceNotes(e.target.value)}
                      placeholder="Ex: Posição do extrato fechado"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="tp-btn-primary tp-btn-sm"
                  disabled={isLoading}
                >
                  <Plus size={14} />
                  <span>Salvar Saldo (Preservar Histórico)</span>
                </button>
              </form>

              {/* Balance History List */}
              <div className="tp-sub-list-card">
                <div className="tp-sub-list-header">
                  <History size={14} />
                  <span>Histórico Recente de Saldos Registrados</span>
                </div>
                <div className="tp-sub-list-table-wrap">
                  <table className="tp-table tp-table-compact">
                    <thead>
                      <tr>
                        <th>Conta</th>
                        <th>Data Ref.</th>
                        <th>Tipo</th>
                        <th className="tp-th-right">Saldo</th>
                        <th>Registrado em</th>
                      </tr>
                    </thead>
                    <tbody>
                      {balanceHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="tp-text-center tp-text-muted">
                            Nenhum saldo bancário registrado ainda.
                          </td>
                        </tr>
                      ) : (
                        balanceHistory.slice(0, 15).map((b) => (
                          <tr key={b.id}>
                            <td className="tp-fw-semibold">{b.name}</td>
                            <td>{b.referenceDate}</td>
                            <td className="tp-text-muted">{b.accountType}</td>
                            <td className="tp-th-right tp-fw-bold">
                              {formatCurrency(b.balance)}
                            </td>
                            <td className="tp-text-muted">
                              {new Date(b.createdAt).toLocaleString("pt-BR")}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: RECEBÍVEIS MANUAIS / CARTÃO */}
          {activeTab === "receivables" && (
            <div className="tp-modal-pane">
              <form onSubmit={handleAddReceivable} className="tp-compact-form">
                <h4 className="tp-form-section-title">
                  Lançar Recebível Manual (ex: Cartão, Venda Direta)
                </h4>
                <div className="tp-form-grid-3">
                  <div className="tp-form-group">
                    <label className="tp-form-label">Descrição</label>
                    <input
                      type="text"
                      className="tp-input"
                      value={recDescription}
                      onChange={(e) => setRecDescription(e.target.value)}
                      placeholder="Ex: Cartão Stone Previsto, Adiantamento"
                      required
                    />
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Origem</label>
                    <select
                      className="tp-select"
                      value={recSource}
                      onChange={(e) => setRecSource(e.target.value)}
                    >
                      <option value="CARD">Cartão a Receber</option>
                      <option value="MANUAL">Manual / Negociação Direta</option>
                      <option value="OTHER">Outro</option>
                    </select>
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Valor (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-input"
                      value={recAmount}
                      onChange={(e) => setRecAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                </div>

                <div className="tp-form-row">
                  <div className="tp-form-group tp-flex-1">
                    <label className="tp-form-label">Data de Vencimento Previsto</label>
                    <input
                      type="date"
                      className="tp-input"
                      value={recDueDate}
                      onChange={(e) => setRecDueDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="tp-form-group tp-flex-1">
                    <label className="tp-form-label">Nível de Confiança</label>
                    <select
                      className="tp-select"
                      value={recConfidence}
                      onChange={(e) =>
                        setRecConfidence(e.target.value as ConfidenceLevel)
                      }
                    >
                      <option value="EXPECTED">Previsto (Normal)</option>
                      <option value="CONFIRMED">Confirmado</option>
                      <option value="ESTIMATED">Estimado</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="tp-btn-primary tp-btn-sm"
                  disabled={isLoading}
                >
                  <Plus size={14} />
                  <span>Cadastrar Recebível Manual</span>
                </button>
              </form>

              {/* Receivables List */}
              <div className="tp-sub-list-card">
                <div className="tp-sub-list-header">
                  <span>Recebíveis Manuais Ativos e Histórico</span>
                </div>
                <div className="tp-sub-list-table-wrap">
                  <table className="tp-table tp-table-compact">
                    <thead>
                      <tr>
                        <th>Descrição</th>
                        <th>Origem</th>
                        <th>Vencimento</th>
                        <th className="tp-th-right">Valor</th>
                        <th>Status</th>
                        <th className="tp-th-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receivablesList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="tp-text-center tp-text-muted">
                            Nenhum recebível manual cadastrado.
                          </td>
                        </tr>
                      ) : (
                        receivablesList.map((r) => (
                          <tr key={r.id}>
                            <td className="tp-fw-semibold">{r.description}</td>
                            <td>{r.source}</td>
                            <td>{r.dueDate}</td>
                            <td className="tp-th-right tp-fw-bold tp-text-emerald">
                              {formatCurrency(r.amount)}
                            </td>
                            <td>
                              <span
                                className={`tp-badge ${
                                  r.status === "OPEN"
                                    ? "tp-badge-success"
                                    : r.status === "RECEIVED"
                                    ? "tp-badge-info"
                                    : "tp-badge-danger"
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="tp-th-center">
                              {r.status === "OPEN" && (
                                <button
                                  type="button"
                                  className="tp-btn-icon-xs"
                                  title="Marcar como Recebido"
                                  onClick={() =>
                                    void handleUpdateReceivableStatus(
                                      r.id,
                                      "RECEIVED",
                                    )
                                  }
                                >
                                  <Check size={13} className="tp-text-emerald" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="tp-btn-icon-xs"
                                title="Excluir"
                                onClick={() => void handleDeleteReceivable(r.id)}
                              >
                                <Trash2 size={13} className="tp-text-rose" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CONTAS A PAGAR MANUAIS */}
          {activeTab === "payables" && (
            <div className="tp-modal-pane">
              <form onSubmit={handleAddPayable} className="tp-compact-form">
                <h4 className="tp-form-section-title">
                  Lançar Conta a Pagar Manual (Fora do TagPlus)
                </h4>
                <div className="tp-form-grid-3">
                  <div className="tp-form-group">
                    <label className="tp-form-label">Descrição</label>
                    <input
                      type="text"
                      className="tp-input"
                      value={payDescription}
                      onChange={(e) => setPayDescription(e.target.value)}
                      placeholder="Ex: Empréstimo Bancário, Provisão PLR"
                      required
                    />
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Categoria</label>
                    <select
                      className="tp-select"
                      value={payCategory}
                      onChange={(e) => setPayCategory(e.target.value)}
                    >
                      <option value="Custos Fixos">Custos Fixos / Operacionais</option>
                      <option value="Fornecedores">Fornecedores</option>
                      <option value="Impostos">Impostos & Tributos</option>
                      <option value="Empréstimos">Empréstimos / Parcelamentos</option>
                      <option value="Outros">Outras Despesas</option>
                    </select>
                  </div>
                  <div className="tp-form-group">
                    <label className="tp-form-label">Valor (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-input"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                </div>

                <div className="tp-form-row">
                  <div className="tp-form-group tp-flex-1">
                    <label className="tp-form-label">Data de Vencimento Previsto</label>
                    <input
                      type="date"
                      className="tp-input"
                      value={payDueDate}
                      onChange={(e) => setPayDueDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="tp-form-group tp-flex-1">
                    <label className="tp-form-label">Nível de Confiança</label>
                    <select
                      className="tp-select"
                      value={payConfidence}
                      onChange={(e) =>
                        setPayConfidence(e.target.value as ConfidenceLevel)
                      }
                    >
                      <option value="EXPECTED">Previsto (Normal)</option>
                      <option value="CONFIRMED">Confirmado</option>
                      <option value="ESTIMATED">Estimado</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="tp-btn-primary tp-btn-sm"
                  disabled={isLoading}
                >
                  <Plus size={14} />
                  <span>Cadastrar Conta a Pagar</span>
                </button>
              </form>

              {/* Payables List */}
              <div className="tp-sub-list-card">
                <div className="tp-sub-list-header">
                  <span>Contas a Pagar Manuais Ativas e Histórico</span>
                </div>
                <div className="tp-sub-list-table-wrap">
                  <table className="tp-table tp-table-compact">
                    <thead>
                      <tr>
                        <th>Descrição</th>
                        <th>Categoria</th>
                        <th>Vencimento</th>
                        <th className="tp-th-right">Valor</th>
                        <th>Status</th>
                        <th className="tp-th-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payablesList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="tp-text-center tp-text-muted">
                            Nenhuma conta a pagar manual cadastrada.
                          </td>
                        </tr>
                      ) : (
                        payablesList.map((p) => (
                          <tr key={p.id}>
                            <td className="tp-fw-semibold">{p.description}</td>
                            <td>{p.category}</td>
                            <td>{p.dueDate}</td>
                            <td className="tp-th-right tp-fw-bold tp-text-rose">
                              {formatCurrency(p.amount)}
                            </td>
                            <td>
                              <span
                                className={`tp-badge ${
                                  p.status === "OPEN"
                                    ? "tp-badge-warning"
                                    : p.status === "PAID"
                                    ? "tp-badge-success"
                                    : "tp-badge-danger"
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="tp-th-center">
                              {p.status === "OPEN" && (
                                <button
                                  type="button"
                                  className="tp-btn-icon-xs"
                                  title="Marcar como Pago"
                                  onClick={() =>
                                    void handleUpdatePayableStatus(p.id, "PAID")
                                  }
                                >
                                  <Check size={13} className="tp-text-emerald" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="tp-btn-icon-xs"
                                title="Excluir"
                                onClick={() => void handleDeletePayable(p.id)}
                              >
                                <Trash2 size={13} className="tp-text-rose" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CONFIGURAÇÕES E RESERVA */}
          {activeTab === "settings" && (
            <div className="tp-modal-pane">
              <form onSubmit={handleSaveSettings} className="tp-compact-form">
                <h4 className="tp-form-section-title">
                  Parâmetros de Governança do Cockpit Financeiro
                </h4>

                <div className="tp-form-grid-3">
                  <div className="tp-form-group">
                    <label className="tp-form-label">
                      Reserva Mínima Operacional (R$)
                    </label>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      className="tp-input"
                      value={minReserve}
                      onChange={(e) => setMinReserve(e.target.value)}
                      required
                    />
                    <span className="tp-form-hint">
                      Meta intocável para cálculo da capacidade segura
                    </span>
                  </div>

                  <div className="tp-form-group">
                    <label className="tp-form-label">
                      Custo Fixo Estimado Mensal (R$)
                    </label>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      className="tp-input"
                      value={defFixedCost}
                      onChange={(e) => setDefFixedCost(e.target.value)}
                      required
                    />
                    <span className="tp-form-hint">
                      Base estimada para meses futuros sem lançamentos
                    </span>
                  </div>

                  <div className="tp-form-group">
                    <label className="tp-form-label">Horizonte Padrão (Meses)</label>
                    <select
                      className="tp-select"
                      value={horizonMonths}
                      onChange={(e) => setHorizonMonths(Number(e.target.value))}
                    >
                      <option value={3}>3 meses</option>
                      <option value={6}>6 meses (Padrão)</option>
                      <option value={12}>12 meses</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="tp-btn-primary tp-btn-sm"
                  disabled={isLoading}
                >
                  <Check size={14} />
                  <span>Salvar Configurações</span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="tp-modal-footer">
          <button
            type="button"
            className="tp-btn-secondary tp-btn-md"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
