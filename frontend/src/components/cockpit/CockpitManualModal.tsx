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
  ShieldCheck,
  CreditCard,
  Building2,
  FileText,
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
        setBalanceHistory(hist || []);
        setReceivablesList(recs || []);
        setPayablesList(pays || []);
      } catch (err) {
        console.error("Erro ao carregar dados do modal de lançamento:", err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [isOpen]);

  if (!isOpen) return null;

  // Compute active balance per account (latest entry per distinct account name)
  const latestBalancesMap = new Map<string, FinancialAccountBalance>();
  for (const item of balanceHistory) {
    const key = (item.name || "").trim().toLowerCase();
    if (key && !latestBalancesMap.has(key)) {
      latestBalancesMap.set(key, item);
    }
  }
  const currentAccounts = Array.from(latestBalancesMap.values());
  const totalCurrentBalance = currentAccounts.reduce(
    (acc, curr) => acc + (Number(curr.balance) || 0),
    0,
  );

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
        name: balanceName.trim(),
        balance: num,
        accountType: balanceType,
        referenceDate: balanceDate,
        notes: balanceNotes.trim() || undefined,
      });

      const updatedHist = await fetchAccountBalancesHistory();
      setBalanceHistory(updatedHist || []);
      setBalanceAmount("");
      setBalanceNotes("");
      setSuccessMsg(`Saldo de "${balanceName}" registrado com sucesso (histórico preservado).`);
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
    if (!recDescription.trim()) {
      setErrorMsg("Descrição obrigatória.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await createManualReceivable({
        description: recDescription.trim(),
        source: recSource,
        amount: num,
        dueDate: recDueDate,
        confidence: recConfidence,
        notes: recNotes.trim() || undefined,
      });

      const updated = await fetchManualReceivables();
      setReceivablesList(updated || []);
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
      setReceivablesList(updated || []);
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
      setReceivablesList(updated || []);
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
    if (!payDescription.trim()) {
      setErrorMsg("Descrição obrigatória.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await createManualPayable({
        description: payDescription.trim(),
        category: payCategory,
        amount: num,
        dueDate: payDueDate,
        confidence: payConfidence,
        notes: payNotes.trim() || undefined,
      });

      const updated = await fetchManualPayables();
      setPayablesList(updated || []);
      setPayDescription("");
      setPayAmount("");
      setPayNotes("");
      setSuccessMsg("Conta a pagar manual cadastrada com sucesso.");
      onSuccess();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao cadastrar pagamento.");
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
      setPayablesList(updated || []);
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
      setPayablesList(updated || []);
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
    <div className="tp-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="tp-modal-card tp-modal-cockpit-update"
        onClick={(e) => e.stopPropagation()}
        aria-label="Atualizar Posição Financeira"
      >
        {/* Modal Header */}
        <div className="tp-modal-header">
          <div className="tp-modal-title-group">
            <div className="tp-cockpit-modal-title-row">
              <h2 className="tp-modal-title">Atualizar Posição Financeira</h2>
              <span className="tp-badge tp-badge-wine">MANUAL</span>
            </div>
            <p className="tp-modal-subtitle">
              Informe saldos e compromissos que não vêm automaticamente do TagPlus.
            </p>
            <div className="tp-modal-last-update">
              <Clock size={12} className="tp-text-muted" />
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
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Nav Tabs (Clean, Wrapped, No horizontal scrollbar) */}
        <div className="tp-cockpit-modal-tabs">
          <button
            type="button"
            className={`tp-cockpit-modal-tab-btn ${activeTab === "balances" ? "is-active" : ""}`}
            onClick={() => setActiveTab("balances")}
          >
            <Wallet size={15} />
            <span>1. Saldos Bancários e Caixa</span>
          </button>
          <button
            type="button"
            className={`tp-cockpit-modal-tab-btn ${activeTab === "receivables" ? "is-active" : ""}`}
            onClick={() => setActiveTab("receivables")}
          >
            <ArrowDownLeft size={15} />
            <span>2. Cartão e Recebíveis</span>
          </button>
          <button
            type="button"
            className={`tp-cockpit-modal-tab-btn ${activeTab === "payables" ? "is-active" : ""}`}
            onClick={() => setActiveTab("payables")}
          >
            <ArrowUpRight size={15} />
            <span>3. Contas a Pagar</span>
          </button>
          <button
            type="button"
            className={`tp-cockpit-modal-tab-btn ${activeTab === "settings" ? "is-active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <Settings2 size={15} />
            <span>4. Reserva e Parâmetros</span>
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
        <div className="tp-modal-body tp-cockpit-modal-body">
          {/* ========================================================
              TAB 1: SALDOS BANCÁRIOS E CAIXA
              ======================================================== */}
          {activeTab === "balances" && (
            <div className="tp-cockpit-tab-pane">
              <div className="tp-cockpit-pane-intro">
                <p className="tp-cockpit-intro-text">
                  Informe o saldo atual disponível em cada conta. O valor compõe o <strong>Caixa Disponível Hoje</strong>.
                </p>
                <div className="tp-cockpit-source-tag">
                  <span className="tp-badge tp-badge-wine">MANUAL • Banco / Caixa / Outros</span>
                </div>
              </div>

              {/* Form de Cadastro de Saldo */}
              <form onSubmit={handleAddBalance} className="tp-cockpit-form-card">
                <div className="tp-form-header-row">
                  <h4 className="tp-form-card-title">Registrar Saldo de Conta</h4>
                  <div className="tp-form-quick-pills">
                    <span className="tp-pill-label">Sugestões:</span>
                    {["Bradesco", "Inter", "Mercado Livre", "Dinheiro"].map((name) => (
                      <button
                        key={name}
                        type="button"
                        className="tp-pill-btn"
                        onClick={() => {
                          setBalanceName(name);
                          if (name === "Dinheiro") setBalanceType("CASH");
                          else setBalanceType("BANK");
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tp-cockpit-form-grid">
                  <div className="tp-form-field">
                    <label className="tp-field-label">Nome da Conta / Banco *</label>
                    <input
                      type="text"
                      className="tp-cockpit-input"
                      value={balanceName}
                      onChange={(e) => setBalanceName(e.target.value)}
                      placeholder="Ex: Bradesco, Inter, Dinheiro"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Tipo de Conta</label>
                    <select
                      className="tp-cockpit-select"
                      value={balanceType}
                      onChange={(e) => setBalanceType(e.target.value)}
                    >
                      <option value="BANK">Conta bancária</option>
                      <option value="CASH">Dinheiro em caixa</option>
                      <option value="OTHER">Outro</option>
                    </select>
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Saldo Atual (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-cockpit-input tp-input-bold"
                      value={balanceAmount}
                      onChange={(e) => setBalanceAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Data de Referência *</label>
                    <input
                      type="date"
                      className="tp-cockpit-input"
                      value={balanceDate}
                      onChange={(e) => setBalanceDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="tp-form-field tp-mt-2">
                  <label className="tp-field-label">Observação (opcional)</label>
                  <input
                    type="text"
                    className="tp-cockpit-input"
                    value={balanceNotes}
                    onChange={(e) => setBalanceNotes(e.target.value)}
                    placeholder="Ex: Extrato conferido após fechamento"
                  />
                </div>

                <div className="tp-form-actions">
                  <button
                    type="submit"
                    className="tp-btn-primary tp-btn-sm"
                    disabled={isLoading}
                  >
                    <Plus size={14} />
                    <span>SALVAR SALDO</span>
                  </button>
                </div>
              </form>

              {/* Seção: Saldos Atuais por Conta */}
              <div className="tp-cockpit-sub-card">
                <div className="tp-sub-card-header">
                  <div className="tp-sub-card-title-group">
                    <Wallet size={16} className="tp-text-cyan" />
                    <h4 className="tp-sub-card-title">Saldos Atuais</h4>
                  </div>
                  <div className="tp-badge tp-badge-cyan">
                    Total em Caixa: <strong>{formatCurrency(totalCurrentBalance)}</strong>
                  </div>
                </div>

                <div className="tp-cockpit-table-wrap">
                  <table className="tp-cockpit-table">
                    <thead>
                      <tr>
                        <th>Conta</th>
                        <th>Tipo</th>
                        <th>Data Ref.</th>
                        <th className="tp-th-right">Saldo Atual</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentAccounts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="tp-text-center tp-text-muted">
                            Nenhum saldo cadastrado ainda. Use o formulário acima para registrar suas contas.
                          </td>
                        </tr>
                      ) : (
                        currentAccounts.map((b) => (
                          <tr key={b.id}>
                            <td className="tp-fw-bold">{b.name}</td>
                            <td className="tp-text-muted">
                              {b.accountType === "BANK"
                                ? "Conta bancária"
                                : b.accountType === "CASH"
                                ? "Dinheiro em caixa"
                                : "Outro"}
                            </td>
                            <td>{b.referenceDate}</td>
                            <td className="tp-th-right tp-fw-bold tp-text-cyan">
                              {formatCurrency(b.balance)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Seção Secundária: Histórico Recente */}
              {balanceHistory.length > 0 && (
                <div className="tp-cockpit-sub-card tp-sub-card-secondary tp-mt-3">
                  <div className="tp-sub-card-header">
                    <div className="tp-sub-card-title-group">
                      <History size={14} className="tp-text-muted" />
                      <h5 className="tp-sub-card-title tp-text-muted">Histórico Recente de Lançamentos</h5>
                    </div>
                  </div>
                  <div className="tp-cockpit-table-wrap">
                    <table className="tp-cockpit-table tp-table-dim">
                      <thead>
                        <tr>
                          <th>Conta</th>
                          <th>Data Ref.</th>
                          <th>Registrado em</th>
                          <th className="tp-th-right">Saldo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {balanceHistory.slice(0, 10).map((b) => (
                          <tr key={b.id}>
                            <td>{b.name}</td>
                            <td>{b.referenceDate}</td>
                            <td className="tp-text-muted">
                              {new Date(b.createdAt).toLocaleString("pt-BR")}
                            </td>
                            <td className="tp-th-right">{formatCurrency(b.balance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 2: CARTÃO E RECEBÍVEIS MANUAIS
              ======================================================== */}
          {activeTab === "receivables" && (
            <div className="tp-cockpit-tab-pane">
              <div className="tp-cockpit-pane-intro">
                <p className="tp-cockpit-intro-text">
                  Lançar valores futuros que <strong>NÃO vêm do TagPlus</strong> (maquininha de cartão, Mercado Pago, Stone, PagSeguro e outros).
                </p>
                <div className="tp-cockpit-source-tag">
                  <span className="tp-badge tp-badge-wine">MANUAL • Não integrado ao TagPlus</span>
                </div>
              </div>

              {/* Form de Cadastro de Recebível */}
              <form onSubmit={handleAddReceivable} className="tp-cockpit-form-card">
                <div className="tp-form-header-row">
                  <h4 className="tp-form-card-title">Adicionar Recebível Futuro</h4>
                  <div className="tp-form-quick-pills">
                    <span className="tp-pill-label">Exemplos:</span>
                    {["Maquininha Stone", "Mercado Pago", "PagSeguro", "Venda Direta"].map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        className="tp-pill-btn"
                        onClick={() => {
                          setRecDescription(ex);
                          if (ex.includes("Maquininha") || ex.includes("Cartão")) setRecSource("CARD");
                          else setRecSource("MANUAL");
                        }}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tp-cockpit-form-grid">
                  <div className="tp-form-field">
                    <label className="tp-field-label">Descrição *</label>
                    <input
                      type="text"
                      className="tp-cockpit-input"
                      value={recDescription}
                      onChange={(e) => setRecDescription(e.target.value)}
                      placeholder="Ex: Maquininha Stone, Antecipação Mercado Pago"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Origem</label>
                    <select
                      className="tp-cockpit-select"
                      value={recSource}
                      onChange={(e) => setRecSource(e.target.value)}
                    >
                      <option value="CARD">Maquininha de cartão</option>
                      <option value="MANUAL">Mercado Pago / Stone / Outros</option>
                      <option value="OTHER">Outros recebimentos</option>
                    </select>
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Valor (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-cockpit-input tp-input-bold"
                      value={recAmount}
                      onChange={(e) => setRecAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Data Prevista de Recebimento *</label>
                    <input
                      type="date"
                      className="tp-cockpit-input"
                      value={recDueDate}
                      onChange={(e) => setRecDueDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="tp-cockpit-form-grid tp-grid-2 tp-mt-2">
                  <div className="tp-form-field">
                    <label className="tp-field-label">Nível de Confiança</label>
                    <select
                      className="tp-cockpit-select"
                      value={recConfidence}
                      onChange={(e) => setRecConfidence(e.target.value as ConfidenceLevel)}
                    >
                      <option value="CONFIRMED">Confirmado (100% garantido)</option>
                      <option value="EXPECTED">Previsto (alta probabilidade)</option>
                      <option value="ESTIMATED">Estimado (tendência comercial)</option>
                    </select>
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Observação (opcional)</label>
                    <input
                      type="text"
                      className="tp-cockpit-input"
                      value={recNotes}
                      onChange={(e) => setRecNotes(e.target.value)}
                      placeholder="Ex: Parcelado em 3x na Stone"
                    />
                  </div>
                </div>

                <div className="tp-form-actions">
                  <button
                    type="submit"
                    className="tp-btn-primary tp-btn-sm"
                    disabled={isLoading}
                  >
                    <Plus size={14} />
                    <span>ADICIONAR RECEBÍVEL</span>
                  </button>
                </div>
              </form>

              {/* Lista: Recebíveis Manuais em Aberto */}
              <div className="tp-cockpit-sub-card">
                <div className="tp-sub-card-header">
                  <div className="tp-sub-card-title-group">
                    <CreditCard size={16} className="tp-text-emerald" />
                    <h4 className="tp-sub-card-title">Recebíveis Manuais em Aberto</h4>
                  </div>
                  <span className="tp-badge tp-badge-muted">
                    {receivablesList.filter((r) => r.status === "OPEN").length} pendente(s)
                  </span>
                </div>

                <div className="tp-cockpit-table-wrap">
                  <table className="tp-cockpit-table">
                    <thead>
                      <tr>
                        <th>Descrição</th>
                        <th>Origem</th>
                        <th>Previsão</th>
                        <th>Confiança</th>
                        <th className="tp-th-right">Valor</th>
                        <th className="tp-th-center">Status</th>
                        <th className="tp-th-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receivablesList.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="tp-text-center tp-text-muted">
                            Nenhum recebível manual cadastrado. Lance valores de cartões ou plataformas acima.
                          </td>
                        </tr>
                      ) : (
                        receivablesList.map((r) => (
                          <tr key={r.id}>
                            <td className="tp-fw-bold">{r.description}</td>
                            <td className="tp-text-muted">
                              {r.source === "CARD" ? "Cartão" : r.source === "MANUAL" ? "Manual" : "Outro"}
                            </td>
                            <td>{r.dueDate}</td>
                            <td>
                              <span
                                className={`tp-badge ${
                                  r.confidence === "CONFIRMED"
                                    ? "tp-badge-success"
                                    : r.confidence === "EXPECTED"
                                    ? "tp-badge-cyan"
                                    : "tp-badge-warning"
                                }`}
                              >
                                {r.confidence === "CONFIRMED"
                                  ? "Confirmado"
                                  : r.confidence === "EXPECTED"
                                  ? "Previsto"
                                  : "Estimado"}
                              </span>
                            </td>
                            <td className="tp-th-right tp-fw-bold tp-text-emerald">
                              {formatCurrency(r.amount)}
                            </td>
                            <td className="tp-th-center">
                              <span
                                className={`tp-badge ${
                                  r.status === "RECEIVED" ? "tp-badge-success" : "tp-badge-muted"
                                }`}
                              >
                                {r.status === "RECEIVED" ? "Recebido" : "Pendente"}
                              </span>
                            </td>
                            <td className="tp-th-center">
                              <div className="tp-table-actions">
                                {r.status === "OPEN" && (
                                  <button
                                    type="button"
                                    className="tp-btn-icon-xs tp-text-emerald"
                                    title="Marcar como Recebido"
                                    onClick={() => handleUpdateReceivableStatus(r.id, "RECEIVED")}
                                  >
                                    <Check size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="tp-btn-icon-xs tp-text-rose"
                                  title="Excluir recebível"
                                  onClick={() => handleDeleteReceivable(r.id)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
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

          {/* ========================================================
              TAB 3: CONTAS A PAGAR MANUAIS
              ======================================================== */}
          {activeTab === "payables" && (
            <div className="tp-cockpit-tab-pane">
              <div className="tp-cockpit-pane-intro">
                <p className="tp-cockpit-intro-text">
                  Para compromissos que <strong>não vêm automaticamente do TagPlus</strong> (aluguel, pró-labore, parcelamentos, impostos sem título).
                </p>
                <div className="tp-cockpit-source-tag">
                  <span className="tp-badge tp-badge-wine">MANUAL • Compromissos Extrabancários</span>
                </div>
              </div>

              {/* Form de Cadastro de Conta a Pagar */}
              <form onSubmit={handleAddPayable} className="tp-cockpit-form-card">
                <div className="tp-form-header-row">
                  <h4 className="tp-form-card-title">Adicionar Conta a Pagar Manual</h4>
                  <div className="tp-form-quick-pills">
                    <span className="tp-pill-label">Exemplos:</span>
                    {["Aluguel", "Pró-Labore Sócios", "DAS Simples", "Honorários Contábeis"].map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        className="tp-pill-btn"
                        onClick={() => {
                          setPayDescription(ex);
                          if (ex.includes("DAS")) setPayCategory("Impostos");
                          else setPayCategory("Custos Fixos");
                        }}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tp-cockpit-form-grid">
                  <div className="tp-form-field">
                    <label className="tp-field-label">Descrição *</label>
                    <input
                      type="text"
                      className="tp-cockpit-input"
                      value={payDescription}
                      onChange={(e) => setPayDescription(e.target.value)}
                      placeholder="Ex: Aluguel Galpão, DAS do Mês"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Categoria</label>
                    <select
                      className="tp-cockpit-select"
                      value={payCategory}
                      onChange={(e) => setPayCategory(e.target.value)}
                    >
                      <option value="Custos Fixos">Custos Fixos / Operacionais</option>
                      <option value="Fornecedores">Fornecedores Diretos</option>
                      <option value="Impostos">Impostos / Tributos</option>
                      <option value="Empréstimos">Empréstimos / Parcelamentos</option>
                      <option value="Outros">Outras Saídas</option>
                    </select>
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Valor (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      className="tp-cockpit-input tp-input-bold"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Data de Vencimento *</label>
                    <input
                      type="date"
                      className="tp-cockpit-input"
                      value={payDueDate}
                      onChange={(e) => setPayDueDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="tp-cockpit-form-grid tp-grid-2 tp-mt-2">
                  <div className="tp-form-field">
                    <label className="tp-field-label">Nível de Confiança</label>
                    <select
                      className="tp-cockpit-select"
                      value={payConfidence}
                      onChange={(e) => setPayConfidence(e.target.value as ConfidenceLevel)}
                    >
                      <option value="CONFIRMED">Confirmado (valor exato / boleto)</option>
                      <option value="EXPECTED">Previsto (recorrente)</option>
                      <option value="ESTIMATED">Estimado (projeção aproximada)</option>
                    </select>
                  </div>
                  <div className="tp-form-field">
                    <label className="tp-field-label">Observação (opcional)</label>
                    <input
                      type="text"
                      className="tp-cockpit-input"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Ex: Vencimento todo dia 10"
                    />
                  </div>
                </div>

                <div className="tp-form-actions">
                  <button
                    type="submit"
                    className="tp-btn-primary tp-btn-sm"
                    disabled={isLoading}
                  >
                    <Plus size={14} />
                    <span>ADICIONAR CONTA A PAGAR</span>
                  </button>
                </div>
              </form>

              {/* Lista: Contas a Pagar Manuais em Aberto */}
              <div className="tp-cockpit-sub-card">
                <div className="tp-sub-card-header">
                  <div className="tp-sub-card-title-group">
                    <Building2 size={16} className="tp-text-rose" />
                    <h4 className="tp-sub-card-title">Contas a Pagar Manuais em Aberto</h4>
                  </div>
                  <span className="tp-badge tp-badge-muted">
                    {payablesList.filter((p) => p.status === "OPEN").length} pendente(s)
                  </span>
                </div>

                <div className="tp-cockpit-table-wrap">
                  <table className="tp-cockpit-table">
                    <thead>
                      <tr>
                        <th>Descrição</th>
                        <th>Categoria</th>
                        <th>Vencimento</th>
                        <th>Confiança</th>
                        <th className="tp-th-right">Valor</th>
                        <th className="tp-th-center">Status</th>
                        <th className="tp-th-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payablesList.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="tp-text-center tp-text-muted">
                            Nenhuma conta manual cadastrada. Lance despesas fixas ou parcelamentos acima.
                          </td>
                        </tr>
                      ) : (
                        payablesList.map((p) => (
                          <tr key={p.id}>
                            <td className="tp-fw-bold">{p.description}</td>
                            <td className="tp-text-muted">{p.category}</td>
                            <td>{p.dueDate}</td>
                            <td>
                              <span
                                className={`tp-badge ${
                                  p.confidence === "CONFIRMED"
                                    ? "tp-badge-success"
                                    : p.confidence === "EXPECTED"
                                    ? "tp-badge-cyan"
                                    : "tp-badge-warning"
                                }`}
                              >
                                {p.confidence === "CONFIRMED"
                                  ? "Confirmado"
                                  : p.confidence === "EXPECTED"
                                  ? "Previsto"
                                  : "Estimado"}
                              </span>
                            </td>
                            <td className="tp-th-right tp-fw-bold tp-text-rose">
                              {formatCurrency(p.amount)}
                            </td>
                            <td className="tp-th-center">
                              <span
                                className={`tp-badge ${
                                  p.status === "PAID" ? "tp-badge-success" : "tp-badge-muted"
                                }`}
                              >
                                {p.status === "PAID" ? "Pago" : "Pendente"}
                              </span>
                            </td>
                            <td className="tp-th-center">
                              <div className="tp-table-actions">
                                {p.status === "OPEN" && (
                                  <button
                                    type="button"
                                    className="tp-btn-icon-xs tp-text-emerald"
                                    title="Marcar como Pago"
                                    onClick={() => handleUpdatePayableStatus(p.id, "PAID")}
                                  >
                                    <Check size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="tp-btn-icon-xs tp-text-rose"
                                  title="Excluir conta"
                                  onClick={() => handleDeletePayable(p.id)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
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

          {/* ========================================================
              TAB 4: RESERVA E PARÂMETROS
              ======================================================== */}
          {activeTab === "settings" && (
            <div className="tp-cockpit-tab-pane">
              <div className="tp-cockpit-pane-intro">
                <p className="tp-cockpit-intro-text">
                  Configure as premissas de segurança e horizontes operacionais que guiam os cálculos do Cockpit.
                </p>
                <div className="tp-cockpit-source-tag">
                  <span className="tp-badge tp-badge-blue">PARÂMETROS • Regras de Decisão</span>
                </div>
              </div>

              <form onSubmit={handleSaveSettings} className="tp-cockpit-form-card">
                <div className="tp-cockpit-settings-stack">
                  {/* Campo: Reserva Mínima */}
                  <div className="tp-setting-item-box">
                    <div className="tp-setting-info">
                      <div className="tp-setting-title-row">
                        <ShieldCheck size={16} className="tp-text-cyan" />
                        <label className="tp-setting-title">Reserva Mínima Operacional (R$)</label>
                      </div>
                      <p className="tp-setting-desc">
                        Valor que deve permanecer disponível mesmo após investimentos. É a linha vermelha de proteção do caixa da empresa.
                      </p>
                    </div>
                    <div className="tp-setting-control">
                      <input
                        type="number"
                        step="1000"
                        className="tp-cockpit-input tp-input-bold tp-input-lg"
                        value={minReserve}
                        onChange={(e) => setMinReserve(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {/* Campo: Horizonte Padrão */}
                  <div className="tp-setting-item-box">
                    <div className="tp-setting-info">
                      <div className="tp-setting-title-row">
                        <Clock size={16} className="tp-text-cyan" />
                        <label className="tp-setting-title">Horizonte Padrão de Projeção</label>
                      </div>
                      <p className="tp-setting-desc">
                        Meses futuros projetados no fluxo de caixa para cálculo do menor saldo e capacidade segura de investimento.
                      </p>
                    </div>
                    <div className="tp-setting-control">
                      <div className="tp-horizon-btn-group">
                        <button
                          type="button"
                          className={`tp-btn-horizon ${horizonMonths === 3 ? "is-active" : ""}`}
                          onClick={() => setHorizonMonths(3)}
                        >
                          3 Meses
                        </button>
                        <button
                          type="button"
                          className={`tp-btn-horizon ${horizonMonths === 6 ? "is-active" : ""}`}
                          onClick={() => setHorizonMonths(6)}
                        >
                          6 Meses
                        </button>
                        <button
                          type="button"
                          className={`tp-btn-horizon ${horizonMonths === 12 ? "is-active" : ""}`}
                          onClick={() => setHorizonMonths(12)}
                        >
                          12 Meses
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Campo: Custo Fixo Estimado */}
                  <div className="tp-setting-item-box">
                    <div className="tp-setting-info">
                      <div className="tp-setting-title-row">
                        <FileText size={16} className="tp-text-cyan" />
                        <label className="tp-setting-title">Custo Fixo Mensal Estimado (R$)</label>
                      </div>
                      <p className="tp-setting-desc">
                        Base fixa estimada mensal para meses futuros sem despesas detalhadas lançadas no TagPlus.
                      </p>
                    </div>
                    <div className="tp-setting-control">
                      <input
                        type="number"
                        step="500"
                        className="tp-cockpit-input tp-input-bold tp-input-lg"
                        value={defFixedCost}
                        onChange={(e) => setDefFixedCost(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="tp-form-actions tp-mt-4">
                  <button
                    type="submit"
                    className="tp-btn-primary"
                    disabled={isLoading}
                  >
                    <Check size={16} />
                    <span>SALVAR PARÂMETROS</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="tp-modal-footer tp-cockpit-modal-footer">
          <button
            type="button"
            className="tp-btn-secondary"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
