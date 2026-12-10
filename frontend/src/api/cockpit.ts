export type SourceType = "AUTOMATIC" | "MANUAL" | "ESTIMATED";
export type ConfidenceLevel = "CONFIRMED" | "EXPECTED" | "ESTIMATED";
export type ManualStatus = "OPEN" | "RECEIVED" | "PAID" | "CANCELLED";
export type FixedCostWindowMonths = 3 | 6;
export type InvestmentType =
  | "ESTOQUE"
  | "MARKETING"
  | "EQUIPAMENTO"
  | "CONTRATACAO"
  | "OUTRO";
export type RiskLevel = "SAFE" | "ATTENTION" | "RISKY";
export type AlertSeverity = "INFO" | "WARNING" | "DANGER";

export interface FinancialAccount {
  id: string;
  name: string;
  type: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialAccountBalance {
  id: string;
  accountId?: string | null;
  name: string;
  accountType: string;
  displayOrder?: number;
  active?: boolean;
  balance: number;
  referenceDate: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManualReceivable {
  id: string;
  description: string;
  source: string;
  amount: number;
  dueDate: string;
  status: ManualStatus;
  confidence: ConfidenceLevel;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManualPayable {
  id: string;
  description: string;
  category: string;
  amount: number;
  dueDate: string;
  status: ManualStatus;
  confidence: ConfidenceLevel;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialCockpitSettings {
  id: string;
  minimumReserve: number;
  projectionHorizonMonths: number;
  fixedCostWindowMonths?: FixedCostWindowMonths;
  defaultFixedCostEstimate: number;
  createdAt: string;
  updatedAt: string;
}

export interface CockpitDrilldownItem {
  id: string;
  sourceId?: string | null;
  counterparty: string;
  description: string;
  documentNumber: string | null;
  category: string | null;
  amount: number;
  dueDate: string;
  origin: "TAGPLUS" | "CARD" | "MANUAL" | "OTHER";
  sourceSystem?: string;
  status: "OVERDUE" | "OPEN";
  confidence: ConfidenceLevel;
  isFixedOperational?: boolean;
  installmentNumber?: number | null;
  installmentCount?: number | null;
}

export interface CockpitDrilldownGroup {
  bucketKey: string;
  label: string;
  isOverdue: boolean;
  count: number;
  subtotal: number;
  items: CockpitDrilldownItem[];
}

export interface CockpitDrilldown {
  totalAmount: number;
  totalCount: number;
  overdueAmount: number;
  overdueCount: number;
  currentMonthAmount: number;
  currentMonthCount: number;
  futureMonthsAmount: number;
  futureMonthsCount: number;
  groups: CockpitDrilldownGroup[];
}

export interface HistoricalFixedCostMonth {
  month: string;
  monthLabel: string;
  totalFixedCost: number;
  isCompleteComparable: boolean;
  byCategory: Record<string, number>;
}

export interface FixedCostProjectionModel {
  windowMonths: FixedCostWindowMonths;
  average3m: number;
  average6m: number;
  activeAverage: number;
  monthsUsed3m: string[];
  monthsUsed6m: string[];
  activeMonthsUsed: string[];
  paidFixedCurrentMonth: number;
  includedCategories: string[];
  monthlyHistory: HistoricalFixedCostMonth[];
}

export interface MonthlyProjectedFlow {
  month?: string;
  monthKey: string;
  monthLabel: string;
  initialBalance: number;
  automaticInflows: number;
  manualInflows: number;
  estimatedInflows: number;
  overdueInflows?: number;
  currentMonthInflows?: number;
  totalInflows: number;
  automaticOutflows: number;
  manualOutflows: number;
  knownOutflows?: number;
  knownFixedOperationalOutflows?: number;
  estimatedFixedCostComplement?: number;
  totalProjectedFixedCost?: number;
  estimatedOutflows: number;
  overdueOutflows?: number;
  currentMonthOutflows?: number;
  totalOutflows: number;
  netFlow: number;
  netCashFlow?: number;
  finalBalance: number;
  monthlySafeCapacity: number;
  safeInvestmentCapacity?: number;
  isBelowReserve: boolean;
  isNegative?: boolean;
  isNegativeBalance: boolean;
}

export interface InflowsByOrigin {
  tagplus: number;
  card: number;
  manual: number;
  other: number;
  total: number;
}

export interface OutflowsByCategory {
  suppliers: number;
  fixedCosts: number;
  taxes: number;
  loans: number;
  other: number;
  total: number;
}

export interface CashFlowComposition {
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
}

export interface CockpitAlert {
  id: string;
  type?: AlertSeverity;
  severity: AlertSeverity;
  title: string;
  message: string;
  month?: string;
  monthKey?: string;
}

export interface CockpitCapacityTiers {
  safeCapacity: number;
  moderateCapacity: number;
  theoreticalMaxCapacity: number;
}

export interface CockpitCapacityLayers {
  projectedFlowSafeLimit: number;
  guaranteedCapacity: number | null;
  probableCapacity: number | null;
  theoreticalCapacity: number;
  methodologyLabel: string;
  methodologyNote: string;
}

export interface CockpitKpis {
  availableCash: number;
  totalReceivables: number;
  automaticReceivables?: number;
  manualReceivables?: number;
  overdueReceivables?: number;
  overdueReceivablesCount?: number;
  currentMonthReceivables?: number;
  futureReceivables?: number;
  totalPayables: number;
  automaticPayables?: number;
  manualPayables?: number;
  overduePayables?: number;
  overduePayablesCount?: number;
  currentMonthPayables?: number;
  futurePayables?: number;
  totalEstimatedFixedComplements?: number;
  projectedBalance30Days: number;
  minProjectedBalance: number;
  minProjectedBalanceMonth: string;
  minimumReserve: number;
  safeInvestmentCapacity: number;
  highestPressureMonth: string;
  highestPressureMonthNetFlow: number;
}

export interface CockpitOverviewResponse {
  referenceDate?: string;
  horizonMonths?: number;
  availableCash?: number;
  totalReceivables?: number;
  totalPayables?: number;
  projectedBalance30Days?: number;
  minProjectedBalance?: number;
  minProjectedBalanceMonth?: string;
  minimumReserve?: number;
  safeInvestmentCapacity?: number;
  moderateInvestmentCapacity?: number;
  theoreticalMaxCapacity?: number;
  mostCriticalMonth?: string;
  mostCriticalMonthBalance?: number;
  lastManualUpdate?: string | null;
  lastManualUpdateAt?: string | null;
  kpis?: CockpitKpis;
  capacityTiers?: CockpitCapacityTiers;
  capacityLayers?: CockpitCapacityLayers;
  fixedCostModel?: FixedCostProjectionModel;
  receivablesDrilldown?: CockpitDrilldown;
  payablesDrilldown?: CockpitDrilldown;
  projectedFlow: MonthlyProjectedFlow[];
  composition?: CashFlowComposition;
  inflowsByOrigin?: InflowsByOrigin;
  outflowsByCategory?: OutflowsByCategory;
  alerts?: CockpitAlert[];
  balances?: FinancialAccountBalance[];
  activeBalances?: FinancialAccountBalance[];
  accounts?: FinancialAccount[];
  settings?: FinancialCockpitSettings;
}

export interface SimulationInput {
  amount: number;
  date: string;
  type: InvestmentType;
}

export interface SimulationResult {
  input: SimulationInput;
  investmentAmount?: number;
  investmentDate?: string;
  investmentType?: InvestmentType;
  currentMinProjectedBalance: number;
  newMinProjectedBalance: number;
  currentSafeCapacity?: number;
  currentSafeInvestmentCapacity: number;
  newSafeCapacity?: number;
  newSafeInvestmentCapacity: number;
  mostCriticalMonth: string;
  reservePreserved: boolean;
  riskLevel: RiskLevel;
  newProjectedFlow?: MonthlyProjectedFlow[];
  recalculatedFlow: MonthlyProjectedFlow[];
}

export interface CreateAccountBalanceInput {
  accountId?: string;
  name: string;
  balance: number;
  accountType?: string;
  referenceDate?: string;
  notes?: string;
}

export interface CreateFinancialAccountInput {
  name: string;
  type?: string;
  displayOrder?: number;
  active?: boolean;
}

export interface UpdateFinancialAccountInput {
  name?: string;
  type?: string;
  displayOrder?: number;
  active?: boolean;
}

export interface CreateManualReceivableInput {
  description: string;
  source?: string;
  amount: number;
  dueDate: string;
  status?: ManualStatus;
  confidence?: ConfidenceLevel;
  notes?: string;
}

export interface UpdateManualReceivableInput {
  description?: string;
  source?: string;
  amount?: number;
  dueDate?: string;
  status?: ManualStatus;
  confidence?: ConfidenceLevel;
  notes?: string;
}

export interface CreateManualPayableInput {
  description: string;
  category?: string;
  amount: number;
  dueDate: string;
  status?: ManualStatus;
  confidence?: ConfidenceLevel;
  notes?: string;
}

export interface UpdateManualPayableInput {
  description?: string;
  category?: string;
  amount?: number;
  dueDate?: string;
  status?: ManualStatus;
  confidence?: ConfidenceLevel;
  notes?: string;
}

export interface UpdateCockpitSettingsInput {
  minimumReserve?: number;
  projectionHorizonMonths?: number;
  fixedCostWindowMonths?: FixedCostWindowMonths;
  defaultFixedCostEstimate?: number;
}

function getBaseUrl(): string {
  const rawBaseUrl = import.meta.env.VITE_API_URL || "";
  return rawBaseUrl.endsWith("/") ? rawBaseUrl.slice(0, -1) : rawBaseUrl;
}

function buildCockpitUrl(
  path: string,
  params?: Record<string, string | number | undefined | null>,
): string {
  const rawBaseUrl = getBaseUrl();
  const base =
    rawBaseUrl ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost:3001");

  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(cleanPath, base);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  errorMessage: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  } catch (err: unknown) {
    const details = err instanceof Error ? err.message : String(err);
    console.error(`[Cockpit API] Connection failure at ${url}:`, err);
    throw new Error(`${errorMessage}: ${details}`);
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || errorMessage);
  }

  return (await response.json()) as T;
}

function normalizeFlowRow(f: any): MonthlyProjectedFlow {
  const netFlow = Number(f.netFlow ?? f.netCashFlow ?? 0);
  const safeCap = Number(f.monthlySafeCapacity ?? f.safeInvestmentCapacity ?? 0);
  const isNeg = Boolean(f.isNegativeBalance ?? f.isNegative ?? false);
  const mKey = String(f.monthKey ?? f.month ?? "");
  const automaticOutflows = Number(f.automaticOutflows || 0);
  const manualOutflows = Number(f.manualOutflows || 0);
  const estimatedOutflows = Number(f.estimatedOutflows || 0);
  return {
    month: String(f.month ?? mKey),
    monthKey: mKey,
    monthLabel: String(f.monthLabel ?? mKey),
    initialBalance: Number(f.initialBalance || 0),
    automaticInflows: Number(f.automaticInflows || 0),
    manualInflows: Number(f.manualInflows || 0),
    estimatedInflows: Number(f.estimatedInflows || 0),
    overdueInflows:
      f.overdueInflows !== undefined ? Number(f.overdueInflows) : undefined,
    currentMonthInflows:
      f.currentMonthInflows !== undefined
        ? Number(f.currentMonthInflows)
        : undefined,
    totalInflows: Number(f.totalInflows || 0),
    automaticOutflows,
    manualOutflows,
    knownOutflows:
      f.knownOutflows !== undefined
        ? Number(f.knownOutflows)
        : automaticOutflows + manualOutflows,
    knownFixedOperationalOutflows:
      f.knownFixedOperationalOutflows !== undefined
        ? Number(f.knownFixedOperationalOutflows)
        : undefined,
    estimatedFixedCostComplement:
      f.estimatedFixedCostComplement !== undefined
        ? Number(f.estimatedFixedCostComplement)
        : estimatedOutflows,
    totalProjectedFixedCost:
      f.totalProjectedFixedCost !== undefined
        ? Number(f.totalProjectedFixedCost)
        : undefined,
    estimatedOutflows,
    overdueOutflows:
      f.overdueOutflows !== undefined ? Number(f.overdueOutflows) : undefined,
    currentMonthOutflows:
      f.currentMonthOutflows !== undefined
        ? Number(f.currentMonthOutflows)
        : undefined,
    totalOutflows: Number(f.totalOutflows || 0),
    netFlow,
    netCashFlow: netFlow,
    finalBalance: Number(f.finalBalance || 0),
    monthlySafeCapacity: safeCap,
    safeInvestmentCapacity: safeCap,
    isBelowReserve: Boolean(f.isBelowReserve),
    isNegative: isNeg,
    isNegativeBalance: isNeg,
  };
}

export function normalizeCockpitOverview(raw: any): CockpitOverviewResponse {
  if (!raw || typeof raw !== "object") {
    throw new Error("Resposta inválida do Cockpit Financeiro.");
  }

  const minimumReserve = Number(
    raw.minimumReserve ??
      raw.settings?.minimumReserve ??
      raw.kpis?.minimumReserve ??
      50000,
  );
  const availableCash = Number(
    raw.availableCash ?? raw.kpis?.availableCash ?? 0,
  );
  const totalReceivables = Number(
    raw.totalReceivables ?? raw.kpis?.totalReceivables ?? 0,
  );
  const totalPayables = Number(
    raw.totalPayables ?? raw.kpis?.totalPayables ?? 0,
  );
  const projectedBalance30Days = Number(
    raw.projectedBalance30Days ?? raw.kpis?.projectedBalance30Days ?? 0,
  );
  const minProjectedBalance = Number(
    raw.minProjectedBalance ?? raw.kpis?.minProjectedBalance ?? 0,
  );
  const minProjectedBalanceMonth = String(
    raw.minProjectedBalanceMonth ??
      raw.kpis?.minProjectedBalanceMonth ??
      raw.mostCriticalMonth ??
      "",
  );
  const safeInvestmentCapacity = Number(
    raw.safeInvestmentCapacity ??
      raw.kpis?.safeInvestmentCapacity ??
      raw.capacityTiers?.safeCapacity ??
      0,
  );
  const moderateInvestmentCapacity = Number(
    raw.moderateInvestmentCapacity ?? raw.capacityTiers?.moderateCapacity ?? 0,
  );
  const theoreticalMaxCapacity = Number(
    raw.theoreticalMaxCapacity ??
      raw.capacityTiers?.theoreticalMaxCapacity ??
      0,
  );

  const kpis: CockpitKpis = {
    availableCash,
    totalReceivables,
    automaticReceivables:
      raw.kpis?.automaticReceivables !== undefined
        ? Number(raw.kpis.automaticReceivables)
        : raw.automaticReceivables !== undefined
          ? Number(raw.automaticReceivables)
          : undefined,
    manualReceivables:
      raw.kpis?.manualReceivables !== undefined
        ? Number(raw.kpis.manualReceivables)
        : raw.manualReceivables !== undefined
          ? Number(raw.manualReceivables)
          : undefined,
    overdueReceivables:
      raw.kpis?.overdueReceivables !== undefined
        ? Number(raw.kpis.overdueReceivables)
        : raw.receivablesDrilldown?.overdueAmount !== undefined
          ? Number(raw.receivablesDrilldown.overdueAmount)
          : undefined,
    overdueReceivablesCount:
      raw.kpis?.overdueReceivablesCount !== undefined
        ? Number(raw.kpis.overdueReceivablesCount)
        : raw.receivablesDrilldown?.overdueCount !== undefined
          ? Number(raw.receivablesDrilldown.overdueCount)
          : undefined,
    currentMonthReceivables:
      raw.kpis?.currentMonthReceivables !== undefined
        ? Number(raw.kpis.currentMonthReceivables)
        : raw.receivablesDrilldown?.currentMonthAmount !== undefined
          ? Number(raw.receivablesDrilldown.currentMonthAmount)
          : undefined,
    futureReceivables:
      raw.kpis?.futureReceivables !== undefined
        ? Number(raw.kpis.futureReceivables)
        : raw.receivablesDrilldown?.futureMonthsAmount !== undefined
          ? Number(raw.receivablesDrilldown.futureMonthsAmount)
          : undefined,
    totalPayables,
    automaticPayables:
      raw.kpis?.automaticPayables !== undefined
        ? Number(raw.kpis.automaticPayables)
        : raw.automaticPayables !== undefined
          ? Number(raw.automaticPayables)
          : undefined,
    manualPayables:
      raw.kpis?.manualPayables !== undefined
        ? Number(raw.kpis.manualPayables)
        : raw.manualPayables !== undefined
          ? Number(raw.manualPayables)
          : undefined,
    overduePayables:
      raw.kpis?.overduePayables !== undefined
        ? Number(raw.kpis.overduePayables)
        : raw.payablesDrilldown?.overdueAmount !== undefined
          ? Number(raw.payablesDrilldown.overdueAmount)
          : undefined,
    overduePayablesCount:
      raw.kpis?.overduePayablesCount !== undefined
        ? Number(raw.kpis.overduePayablesCount)
        : raw.payablesDrilldown?.overdueCount !== undefined
          ? Number(raw.payablesDrilldown.overdueCount)
          : undefined,
    currentMonthPayables:
      raw.kpis?.currentMonthPayables !== undefined
        ? Number(raw.kpis.currentMonthPayables)
        : raw.payablesDrilldown?.currentMonthAmount !== undefined
          ? Number(raw.payablesDrilldown.currentMonthAmount)
          : undefined,
    futurePayables:
      raw.kpis?.futurePayables !== undefined
        ? Number(raw.kpis.futurePayables)
        : raw.payablesDrilldown?.futureMonthsAmount !== undefined
          ? Number(raw.payablesDrilldown.futureMonthsAmount)
          : undefined,
    totalEstimatedFixedComplements:
      raw.kpis?.totalEstimatedFixedComplements !== undefined
        ? Number(raw.kpis.totalEstimatedFixedComplements)
        : undefined,
    projectedBalance30Days,
    minProjectedBalance,
    minProjectedBalanceMonth,
    minimumReserve,
    safeInvestmentCapacity,
    highestPressureMonth: String(
      raw.kpis?.highestPressureMonth ??
        raw.mostCriticalMonth ??
        minProjectedBalanceMonth,
    ),
    highestPressureMonthNetFlow: Number(
      raw.kpis?.highestPressureMonthNetFlow ??
        raw.mostCriticalMonthBalance ??
        minProjectedBalance,
    ),
  };

  const capacityTiers: CockpitCapacityTiers = {
    safeCapacity: safeInvestmentCapacity,
    moderateCapacity: moderateInvestmentCapacity,
    theoreticalMaxCapacity,
  };

  const rawInflows = raw.inflowsByOrigin ?? raw.composition?.inflowsByOrigin ?? {};
  const inflowsTotal = Number(
    rawInflows.total ??
      Number(rawInflows.tagplus || 0) +
        Number(rawInflows.card || 0) +
        Number(rawInflows.manual || 0) +
        Number(rawInflows.other || 0),
  );
  const inflowsByOrigin: InflowsByOrigin = {
    tagplus: Number(rawInflows.tagplus || 0),
    card: Number(rawInflows.card || 0),
    manual: Number(rawInflows.manual || 0),
    other: Number(rawInflows.other || 0),
    total: inflowsTotal,
  };

  const rawOutflows = raw.outflowsByCategory ?? raw.composition?.outflowsByCategory ?? {};
  const outflowsTotal = Number(
    rawOutflows.total ??
      Number(rawOutflows.suppliers || 0) +
        Number(rawOutflows.fixedCosts || 0) +
        Number(rawOutflows.taxes || 0) +
        Number(rawOutflows.loans || 0) +
        Number(rawOutflows.other || 0),
  );
  const outflowsByCategory: OutflowsByCategory = {
    suppliers: Number(rawOutflows.suppliers || 0),
    fixedCosts: Number(rawOutflows.fixedCosts || 0),
    taxes: Number(rawOutflows.taxes || 0),
    loans: Number(rawOutflows.loans || 0),
    other: Number(rawOutflows.other || 0),
    total: outflowsTotal,
  };

  const composition: CashFlowComposition = {
    inflowsByOrigin,
    outflowsByCategory,
  };

  const rawFlow = Array.isArray(raw.projectedFlow) ? raw.projectedFlow : [];
  const projectedFlow: MonthlyProjectedFlow[] = rawFlow.map(normalizeFlowRow);

  const rawAlerts = Array.isArray(raw.alerts) ? raw.alerts : [];
  const alerts: CockpitAlert[] = rawAlerts.map((a: any, idx: number) => {
    const sev: AlertSeverity = a.severity || a.type || "INFO";
    return {
      id: String(a.id || `alert-${idx}`),
      type: sev,
      severity: sev,
      title: String(
        a.title ||
          (sev === "DANGER"
            ? "Alerta Crítico"
            : sev === "WARNING"
              ? "Atenção"
              : "Informativo"),
      ),
      message: String(a.message || ""),
      month: a.month ? String(a.month) : undefined,
      monthKey:
        a.monthKey || a.month ? String(a.monthKey || a.month) : undefined,
    };
  });

  const fixedWindow: FixedCostWindowMonths =
    raw.settings?.fixedCostWindowMonths === 6 ||
    raw.fixedCostModel?.windowMonths === 6
      ? 6
      : 3;

  const settings: FinancialCockpitSettings = {
    id: String(raw.settings?.id || "default"),
    minimumReserve: Number(raw.settings?.minimumReserve ?? minimumReserve),
    projectionHorizonMonths: Number(
      raw.settings?.projectionHorizonMonths ?? raw.horizonMonths ?? 6,
    ),
    fixedCostWindowMonths: fixedWindow,
    defaultFixedCostEstimate: Number(raw.settings?.defaultFixedCostEstimate ?? 0),
    createdAt: String(raw.settings?.createdAt || ""),
    updatedAt: String(raw.settings?.updatedAt || ""),
  };

  const lastManualUpdate = raw.lastManualUpdate ?? raw.lastManualUpdateAt ?? null;

  return {
    referenceDate: String(
      raw.referenceDate || new Date().toISOString().slice(0, 10),
    ),
    horizonMonths: Number(
      raw.horizonMonths || settings.projectionHorizonMonths || 6,
    ),
    availableCash,
    totalReceivables,
    totalPayables,
    projectedBalance30Days,
    minProjectedBalance,
    minProjectedBalanceMonth,
    minimumReserve,
    safeInvestmentCapacity,
    moderateInvestmentCapacity,
    theoreticalMaxCapacity,
    mostCriticalMonth: minProjectedBalanceMonth,
    mostCriticalMonthBalance: minProjectedBalance,
    lastManualUpdate,
    lastManualUpdateAt: lastManualUpdate,
    kpis,
    capacityTiers,
    capacityLayers: raw.capacityLayers ?? undefined,
    fixedCostModel: raw.fixedCostModel ?? undefined,
    receivablesDrilldown: raw.receivablesDrilldown ?? undefined,
    payablesDrilldown: raw.payablesDrilldown ?? undefined,
    composition,
    inflowsByOrigin,
    outflowsByCategory,
    projectedFlow,
    alerts,
    balances: Array.isArray(raw.balances)
      ? raw.balances
      : raw.activeBalances || [],
    activeBalances: Array.isArray(raw.activeBalances)
      ? raw.activeBalances
      : raw.balances || [],
    accounts: Array.isArray(raw.accounts) ? raw.accounts : undefined,
    settings,
  };
}

export async function fetchCockpitOverview(
  horizonMonths?: number,
  fixedCostWindowMonths?: FixedCostWindowMonths,
): Promise<CockpitOverviewResponse> {
  const url = buildCockpitUrl("/financial/cockpit/overview", {
    horizonMonths,
    fixedCostWindowMonths,
  });
  const raw = await requestJson<any>(
    url,
    { method: "GET" },
    "Erro ao consultar a visão geral do Cockpit Financeiro",
  );
  return normalizeCockpitOverview(raw);
}

export async function simulateCockpitInvestment(
  input: SimulationInput,
  horizonMonths?: number,
  fixedCostWindowMonths?: FixedCostWindowMonths,
): Promise<SimulationResult> {
  const url = buildCockpitUrl("/financial/cockpit/simulate");
  const raw = await requestJson<any>(
    url,
    {
      method: "POST",
      body: JSON.stringify({ ...input, horizonMonths, fixedCostWindowMonths }),
    },
    "Erro ao simular investimento financeiro",
  );

  const rawFlow = Array.isArray(raw.recalculatedFlow)
    ? raw.recalculatedFlow
    : Array.isArray(raw.newProjectedFlow)
      ? raw.newProjectedFlow
      : [];

  const recalculatedFlow: MonthlyProjectedFlow[] = rawFlow.map(normalizeFlowRow);

  const curSafe = Number(
    raw.currentSafeInvestmentCapacity ?? raw.currentSafeCapacity ?? 0,
  );
  const newSafe = Number(
    raw.newSafeInvestmentCapacity ?? raw.newSafeCapacity ?? 0,
  );

  return {
    input: raw.input || input,
    investmentAmount: Number(raw.investmentAmount ?? input.amount),
    investmentDate: String(raw.investmentDate ?? input.date),
    investmentType: raw.investmentType || input.type,
    currentMinProjectedBalance: Number(raw.currentMinProjectedBalance || 0),
    newMinProjectedBalance: Number(raw.newMinProjectedBalance || 0),
    currentSafeCapacity: curSafe,
    currentSafeInvestmentCapacity: curSafe,
    newSafeCapacity: newSafe,
    newSafeInvestmentCapacity: newSafe,
    mostCriticalMonth: String(raw.mostCriticalMonth || ""),
    reservePreserved: Boolean(raw.reservePreserved),
    riskLevel: raw.riskLevel || "SAFE",
    newProjectedFlow: recalculatedFlow,
    recalculatedFlow,
  };
}

export async function fetchFinancialAccounts(
  includeInactive = false,
): Promise<FinancialAccount[]> {
  const url = buildCockpitUrl("/financial/cockpit/accounts", {
    includeInactive: includeInactive ? "true" : undefined,
  });
  return requestJson<FinancialAccount[]>(
    url,
    { method: "GET" },
    "Erro ao consultar contas financeiras",
  );
}

export async function createFinancialAccount(
  data: CreateFinancialAccountInput,
): Promise<FinancialAccount> {
  const url = buildCockpitUrl("/financial/cockpit/accounts");
  return requestJson<FinancialAccount>(
    url,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    "Erro ao criar conta financeira",
  );
}

export async function updateFinancialAccount(
  id: string,
  data: UpdateFinancialAccountInput,
): Promise<FinancialAccount> {
  const url = buildCockpitUrl(`/financial/cockpit/accounts/${id}`);
  return requestJson<FinancialAccount>(
    url,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    "Erro ao atualizar conta financeira",
  );
}

export async function fetchAccountBalances(): Promise<FinancialAccountBalance[]> {
  const url = buildCockpitUrl("/financial/cockpit/balances");
  return requestJson<FinancialAccountBalance[]>(
    url,
    { method: "GET" },
    "Erro ao carregar saldos de contas",
  );
}

export async function fetchAccountBalancesHistory(): Promise<
  FinancialAccountBalance[]
> {
  const url = buildCockpitUrl("/financial/cockpit/balances/history");
  return requestJson<FinancialAccountBalance[]>(
    url,
    { method: "GET" },
    "Erro ao carregar histórico de saldos",
  );
}

export async function createAccountBalance(
  data: CreateAccountBalanceInput,
): Promise<FinancialAccountBalance> {
  const url = buildCockpitUrl("/financial/cockpit/balances");
  return requestJson<FinancialAccountBalance>(
    url,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    "Erro ao registrar saldo bancário",
  );
}

export async function fetchManualReceivables(
  status?: ManualStatus,
): Promise<ManualReceivable[]> {
  const url = buildCockpitUrl("/financial/cockpit/manual-receivables", {
    status,
  });
  return requestJson<ManualReceivable[]>(
    url,
    { method: "GET" },
    "Erro ao carregar recebíveis manuais",
  );
}

export async function createManualReceivable(
  data: CreateManualReceivableInput,
): Promise<ManualReceivable> {
  const url = buildCockpitUrl("/financial/cockpit/manual-receivables");
  return requestJson<ManualReceivable>(
    url,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    "Erro ao criar recebível manual",
  );
}

export async function updateManualReceivable(
  id: string,
  data: UpdateManualReceivableInput,
): Promise<ManualReceivable> {
  const url = buildCockpitUrl(`/financial/cockpit/manual-receivables/${id}`);
  return requestJson<ManualReceivable>(
    url,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    "Erro ao atualizar recebível manual",
  );
}

export async function deleteManualReceivable(
  id: string,
): Promise<{ success: boolean }> {
  const url = buildCockpitUrl(`/financial/cockpit/manual-receivables/${id}`);
  return requestJson<{ success: boolean }>(
    url,
    { method: "DELETE" },
    "Erro ao excluir recebível manual",
  );
}

export async function fetchManualPayables(
  status?: ManualStatus,
): Promise<ManualPayable[]> {
  const url = buildCockpitUrl("/financial/cockpit/manual-payables", {
    status,
  });
  return requestJson<ManualPayable[]>(
    url,
    { method: "GET" },
    "Erro ao carregar contas a pagar manuais",
  );
}

export async function createManualPayable(
  data: CreateManualPayableInput,
): Promise<ManualPayable> {
  const url = buildCockpitUrl("/financial/cockpit/manual-payables");
  return requestJson<ManualPayable>(
    url,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    "Erro ao criar conta a pagar manual",
  );
}

export async function updateManualPayable(
  id: string,
  data: UpdateManualPayableInput,
): Promise<ManualPayable> {
  const url = buildCockpitUrl(`/financial/cockpit/manual-payables/${id}`);
  return requestJson<ManualPayable>(
    url,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    "Erro ao atualizar conta a pagar manual",
  );
}

export async function deleteManualPayable(
  id: string,
): Promise<{ success: boolean }> {
  const url = buildCockpitUrl(`/financial/cockpit/manual-payables/${id}`);
  return requestJson<{ success: boolean }>(
    url,
    { method: "DELETE" },
    "Erro ao excluir conta a pagar manual",
  );
}

export async function fetchCockpitSettings(): Promise<FinancialCockpitSettings> {
  const url = buildCockpitUrl("/financial/cockpit/settings");
  return requestJson<FinancialCockpitSettings>(
    url,
    { method: "GET" },
    "Erro ao consultar configurações do cockpit",
  );
}

export async function updateCockpitSettings(
  data: UpdateCockpitSettingsInput,
): Promise<FinancialCockpitSettings> {
  const url = buildCockpitUrl("/financial/cockpit/settings");
  return requestJson<FinancialCockpitSettings>(
    url,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    "Erro ao atualizar configurações do cockpit",
  );
}
