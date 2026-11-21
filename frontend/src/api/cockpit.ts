export type SourceType = "AUTOMATIC" | "MANUAL" | "ESTIMATED";
export type ConfidenceLevel = "CONFIRMED" | "EXPECTED" | "ESTIMATED";
export type ManualStatus = "OPEN" | "RECEIVED" | "PAID" | "CANCELLED";
export type InvestmentType =
  | "ESTOQUE"
  | "MARKETING"
  | "EQUIPAMENTO"
  | "CONTRATACAO"
  | "OUTRO";
export type RiskLevel = "SAFE" | "ATTENTION" | "RISKY";
export type AlertSeverity = "INFO" | "WARNING" | "DANGER";

export interface FinancialAccountBalance {
  id: string;
  name: string;
  accountType: string;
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
  defaultFixedCostEstimate: number;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyProjectedFlow {
  monthKey: string;
  monthLabel: string;
  initialBalance: number;
  automaticInflows: number;
  manualInflows: number;
  estimatedInflows: number;
  totalInflows: number;
  automaticOutflows: number;
  manualOutflows: number;
  estimatedOutflows: number;
  totalOutflows: number;
  netFlow: number;
  finalBalance: number;
  monthlySafeCapacity: number;
  isBelowReserve: boolean;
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
  severity: AlertSeverity;
  title: string;
  message: string;
  monthKey?: string;
}

export interface CockpitCapacityTiers {
  safeCapacity: number;
  moderateCapacity: number;
  theoreticalMaxCapacity: number;
}

export interface CockpitOverviewResponse {
  referenceDate: string;
  horizonMonths: number;
  lastManualUpdateAt: string | null;
  kpis: {
    availableCash: number;
    totalReceivables: number;
    totalPayables: number;
    projectedBalance30Days: number;
    minProjectedBalance: number;
    minProjectedBalanceMonth: string;
    minimumReserve: number;
    safeInvestmentCapacity: number;
    highestPressureMonth: string;
    highestPressureMonthNetFlow: number;
  };
  capacityTiers: CockpitCapacityTiers;
  projectedFlow: MonthlyProjectedFlow[];
  composition: CashFlowComposition;
  alerts: CockpitAlert[];
  balances: FinancialAccountBalance[];
  settings: FinancialCockpitSettings;
}

export interface SimulationInput {
  amount: number;
  date: string;
  type: InvestmentType;
}

export interface SimulationResult {
  input: SimulationInput;
  currentMinProjectedBalance: number;
  newMinProjectedBalance: number;
  currentSafeInvestmentCapacity: number;
  newSafeInvestmentCapacity: number;
  mostCriticalMonth: string;
  reservePreserved: boolean;
  riskLevel: RiskLevel;
  recalculatedFlow: MonthlyProjectedFlow[];
}

export interface CreateAccountBalanceInput {
  name: string;
  balance: number;
  accountType?: string;
  referenceDate?: string;
  notes?: string;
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

export async function fetchCockpitOverview(
  horizonMonths?: number,
): Promise<CockpitOverviewResponse> {
  const url = buildCockpitUrl("/financial/cockpit/overview", { horizonMonths });
  return requestJson<CockpitOverviewResponse>(
    url,
    { method: "GET" },
    "Erro ao consultar a visão geral do Cockpit Financeiro",
  );
}

export async function simulateCockpitInvestment(
  input: SimulationInput,
  horizonMonths?: number,
): Promise<SimulationResult> {
  const url = buildCockpitUrl("/financial/cockpit/simulate");
  return requestJson<SimulationResult>(
    url,
    {
      method: "POST",
      body: JSON.stringify({ ...input, horizonMonths }),
    },
    "Erro ao simular investimento financeiro",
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
