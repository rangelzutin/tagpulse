import { useState, useEffect, useCallback, type ReactNode } from "react";
import {
  BarChart3,
  Package,
  Boxes,
  PieChart,
  Menu,
  X,
  RefreshCw,
  TrendingUp,
  SlidersHorizontal,
  CircleDollarSign,
  Gauge,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { SyncModal } from "./SyncModal";
import { fetchTagPlusSyncStatus } from "../api/sync";

export const SIDEBAR_COLLAPSED_KEY = "tagpulse.sidebar.collapsed";

interface AppShellProps {
  children: ReactNode;
  activeNav?: "commercial" | "products" | "inventory" | "profitability" | "decisions" | "financial" | "cockpit";
  onSelectNav?: (
    nav: "commercial" | "products" | "inventory" | "profitability" | "decisions" | "financial" | "cockpit",
  ) => void;
  onSyncSuccess?: () => void;
}

export function AppShell({
  children,
  activeNav = "commercial",
  onSelectNav,
  onSyncSuccess,
}: AppShellProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
      }
      if (typeof localStorage !== "undefined") {
        return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
      }
      return false;
    } catch {
      return false;
    }
  });

  const toggleCollapsed = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
        } else if (typeof localStorage !== "undefined") {
          localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
        }
      } catch {
        // ignora se localStorage não disponível
      }
      return next;
    });
  }, []);

  const [isSyncModalOpen, setIsSyncModalOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.search.includes("modal=sync"),
  );
  const [lastCompletedSync, setLastCompletedSync] = useState<string | null>(null);
  const [lastAttemptAt, setLastAttemptAt] = useState<string | null>(null);
  const [lastAttemptStatus, setLastAttemptStatus] = useState<string | null>(null);

  const loadFreshness = useCallback(async () => {
    try {
      const data = await fetchTagPlusSyncStatus();
      setLastCompletedSync(data.lastSuccessfulSync ?? data.lastCompletedSync ?? null);
      setLastAttemptAt(data.lastAttemptAt ?? null);
      setLastAttemptStatus(data.lastAttemptStatus ?? null);
    } catch {
      // ignora falha inicial
    }
  }, []);

  useEffect(() => {
    void loadFreshness();
  }, [loadFreshness]);

  const handleSyncSuccess = useCallback(() => {
    void loadFreshness();
    onSyncSuccess?.();
  }, [loadFreshness, onSyncSuccess]);

  const scrollToSection = (id: string) => {
    setIsMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className={`tp-shell ${isCollapsed ? "is-collapsed" : ""}`}>
      {/* Mobile Top Bar */}
      <header className="tp-mobile-bar">
        <div className="tp-mobile-brand">
          <div className="tp-brand-logo-icon">
            <span className="tp-logo-dot" />
          </div>
          <div className="tp-brand-names">
            <span className="tp-brand-name">TAGPULSE</span>
            <span className="tp-brand-company">Nineclouds</span>
          </div>
        </div>
        <div className="tp-mobile-actions">
          <button
            type="button"
            className="tp-mobile-sync-btn"
            onClick={() => setIsSyncModalOpen(true)}
            aria-label="Sincronizar Dados"
          >
            <RefreshCw size={17} />
          </button>
          <button
            type="button"
            className="tp-mobile-toggle"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-label={isMobileMenuOpen ? "Fechar menu" : "Abrir menu"}
          >
            {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Backdrop for mobile */}
      {isMobileMenuOpen && (
        <div
          className="tp-sidebar-backdrop"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Sidebar */}
      <aside
        className={`tp-sidebar ${isCollapsed ? "is-collapsed" : ""} ${isMobileMenuOpen ? "is-open" : ""}`}
        aria-label="Navegação Principal"
      >
        <div className="tp-sidebar-header">
          <div className="tp-brand-wrapper">
            <div className="tp-brand-logo-icon" title="TagPulse">
              <span className="tp-logo-dot" />
            </div>
            <div className="tp-brand-names">
              <span className="tp-brand-name">TAGPULSE</span>
              <span className="tp-brand-company">Nineclouds</span>
            </div>
          </div>
          <button
            type="button"
            className="tp-sidebar-collapse-btn"
            onClick={toggleCollapsed}
            aria-label={isCollapsed ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? "Expandir menu" : "Recolher menu"}
            data-tooltip={isCollapsed ? "Expandir menu" : "Recolher menu"}
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <nav className="tp-sidebar-nav">
          {/* Painel Executivo */}
          <div className="tp-nav-group">
            <span className="tp-nav-group-title">PAINEL EXECUTIVO</span>
            <ul className="tp-nav-list">
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "commercial" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("commercial");
                    scrollToSection("topo");
                  }}
                  aria-label="Performance Comercial"
                  title={isCollapsed ? "Performance Comercial" : undefined}
                  data-tooltip="Performance Comercial"
                >
                  <BarChart3 size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Performance Comercial</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "products" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("products");
                    scrollToSection("topo");
                  }}
                  aria-label="Produtos"
                  title={isCollapsed ? "Produtos" : undefined}
                  data-tooltip="Produtos"
                >
                  <Package size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Produtos</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "inventory" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("inventory");
                    scrollToSection("topo");
                  }}
                  aria-label="Estoque & Giro"
                  title={isCollapsed ? "Estoque & Giro" : undefined}
                  data-tooltip="Estoque & Giro"
                >
                  <Boxes size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Estoque &amp; Giro</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "profitability" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("profitability");
                    scrollToSection("topo");
                  }}
                  aria-label="Rentabilidade"
                  title={isCollapsed ? "Rentabilidade" : undefined}
                  data-tooltip="Rentabilidade"
                >
                  <TrendingUp size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Rentabilidade</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "decisions" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("decisions");
                    scrollToSection("topo");
                  }}
                  aria-label="Decisões"
                  title={isCollapsed ? "Decisões" : undefined}
                  data-tooltip="Decisões"
                >
                  <SlidersHorizontal size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Decisões</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "cockpit" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("cockpit");
                    scrollToSection("topo");
                  }}
                  aria-label="Cockpit Financeiro"
                  title={isCollapsed ? "Cockpit Financeiro" : undefined}
                  data-tooltip="Cockpit Financeiro"
                >
                  <Gauge size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Cockpit Financeiro</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`tp-nav-item ${activeNav === "financial" ? "is-active" : ""}`}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSelectNav?.("financial");
                    scrollToSection("topo");
                  }}
                  aria-label="Financeiro"
                  title={isCollapsed ? "Financeiro" : undefined}
                  data-tooltip="Financeiro"
                >
                  <CircleDollarSign size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Financeiro</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Futuro */}
          <div className="tp-nav-group">
            <span className="tp-nav-group-title">FUTURO</span>
            <ul className="tp-nav-list">
              <li>
                <div
                  className="tp-nav-item is-disabled"
                  aria-label="Margem Histórica (Futuro)"
                  title={isCollapsed ? "Margem Histórica (Futuro)" : undefined}
                  data-tooltip="Margem Histórica (Futuro)"
                  tabIndex={isCollapsed ? 0 : undefined}
                >
                  <PieChart size={17} className="tp-nav-icon" />
                  <span className="tp-nav-text">Margem Histórica</span>
                  <span className="tp-badge-soon">Futuro</span>
                </div>
              </li>
            </ul>
          </div>
        </nav>

        {/* Sidebar Footer: Sincronização & Freshness */}
        <div className="tp-sidebar-footer">
          <button
            type="button"
            className="tp-sidebar-sync-btn"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsSyncModalOpen(true);
            }}
            aria-label="Sincronizar Dados"
            title={isCollapsed ? "Sincronizar Dados" : undefined}
            data-tooltip="Sincronizar Dados"
          >
            <RefreshCw size={15} />
            <span className="tp-sync-btn-text">Sincronizar Dados</span>
          </button>
          <div className="tp-sidebar-freshness">
            <span className="tp-freshness-label">Última sincronização:</span>
            <span className="tp-freshness-val">
              {lastCompletedSync
                ? new Date(lastCompletedSync).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : "Nunca sincronizado pela aplicação"}
            </span>
            {lastAttemptStatus === "FAILED" && lastAttemptAt && (
              <span
                className="tp-freshness-attempt-failed"
                style={{
                  display: "block",
                  marginTop: "4px",
                  fontSize: "11px",
                  color: "#f87171",
                  fontWeight: 500,
                }}
              >
                Última tentativa:{" "}
                {new Date(lastAttemptAt).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}{" "}
                · Falha
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Main Layout Area */}
      <div className="tp-main-wrapper" id="topo">
        {children}
      </div>

      {/* Modal de Sincronização TagPlus */}
      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSyncSuccess={handleSyncSuccess}
      />
    </div>
  );
}
