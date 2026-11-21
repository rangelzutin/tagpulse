export type CockpitSourceType = "AUTOMATIC" | "MANUAL" | "ESTIMATED";
export type CockpitConfidence = "CONFIRMED" | "EXPECTED" | "ESTIMATED";
export type ManualReceivableStatus = "OPEN" | "RECEIVED" | "CANCELLED";
export type ManualPayableStatus = "OPEN" | "PAID" | "CANCELLED";

export type InvestmentType =
  | "ESTOQUE"
  | "MARKETING"
  | "EQUIPAMENTO"
  | "CONTRATACAO"
  | "OUTRO";

export type SimulationRiskLevel = "SAFE" | "ATTENTION" | "RISKY";

export interface FinancialAccountBalanceDto {
  id: string;
  name: string;
  accountType: string;
  balance: number;
  referenceDate: string; // YYYY-MM-DD
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountBalanceInput {
  name: string;
  accountType?: string | undefined;
  balance: number;
  referenceDate?: string | undefined;
  notes?: string | null | undefined;
}

export interface ManualReceivableDto {
  id: string;
  description: string;
  source: string; // "CARD" | "OTHER" | "MANUAL"
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: ManualReceivableStatus;
  confidence: CockpitConfidence;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateManualReceivableInput {
  description: string;
  source?: string | undefined;
  amount: number;
  dueDate: string;
  status?: ManualReceivableStatus | undefined;
  confidence?: CockpitConfidence | undefined;
  notes?: string | null | undefined;
}

export interface UpdateManualReceivableInput {
  description?: string | undefined;
  source?: string | undefined;
  amount?: number | undefined;
  dueDate?: string | undefined;
  status?: ManualReceivableStatus | undefined;
  confidence?: CockpitConfidence | undefined;
  notes?: string | null | undefined;
}

export interface ManualPayableDto {
  id: string;
  description: string;
  category: string; // "SUPPLIERS" | "FIXED_COSTS" | "TAXES" | "LOANS" | "OTHER"
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: ManualPayableStatus;
  confidence: CockpitConfidence;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateManualPayableInput {
  description: string;
  category?: string | undefined;
  amount: number;
  dueDate: string;
  status?: ManualPayableStatus | undefined;
  confidence?: CockpitConfidence | undefined;
  notes?: string | null | undefined;
}

export interface UpdateManualPayableInput {
  description?: string | undefined;
  category?: string | undefined;
  amount?: number | undefined;
  dueDate?: string | undefined;
  status?: ManualPayableStatus | undefined;
  confidence?: CockpitConfidence | undefined;
  notes?: string | null | undefined;
}

export interface FinancialCockpitSettingsDto {
  minimumReserve: number;
  projectionHorizonMonths: number;
  defaultFixedCostEstimate: number;
  updatedAt: string;
}

export interface UpdateCockpitSettingsInput {
  minimumReserve?: number | undefined;
  projectionHorizonMonths?: number | undefined;
  defaultFixedCostEstimate?: number | undefined;
}

export interface MonthlyProjectedFlow {
  month: string; // "YYYY-MM"
  monthKey?: string | undefined; // alias
  monthLabel: string; // e.g. "Nov/2026"
  initialBalance: number;
  automaticInflows: number;
  manualInflows: number;
  estimatedInflows: number;
  totalInflows: number;
  automaticOutflows: number;
  manualOutflows: number;
  estimatedOutflows: number;
  totalOutflows: number;
  netCashFlow: number;
  netFlow?: number | undefined; // alias
  finalBalance: number;
  safeInvestmentCapacity: number;
  monthlySafeCapacity?: number | undefined; // alias
  isBelowReserve: boolean;
  isNegative: boolean;
  isNegativeBalance?: boolean | undefined; // alias
}

export interface CockpitAlert {
  id: string;
  type: "INFO" | "WARNING" | "DANGER";
  severity?: "INFO" | "WARNING" | "DANGER" | undefined; // alias
  title?: string | undefined;
  message: string;
  month?: string | undefined;
  monthKey?: string | undefined; // alias
}

export interface InflowsByOrigin {
  tagplus: number;
  card: number;
  manual: number;
  other: number;
  total?: number | undefined;
}

export interface OutflowsByCategory {
  suppliers: number;
  fixedCosts: number;
  taxes: number;
  loans: number;
  other: number;
  total?: number | undefined;
}

export interface CockpitKpisDto {
  availableCash: number;
  totalReceivables: number;
  automaticReceivables: number;
  manualReceivables: number;
  totalPayables: number;
  automaticPayables: number;
  manualPayables: number;
  projectedBalance30Days: number;
  minProjectedBalance: number;
  minProjectedBalanceMonth: string;
  minimumReserve: number;
  safeInvestmentCapacity: number;
  highestPressureMonth: string;
  highestPressureMonthNetFlow: number;
}

export interface CockpitCapacityTiersDto {
  safeCapacity: number;
  moderateCapacity: number;
  theoreticalMaxCapacity: number;
}

export interface CockpitCompositionDto {
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
}

export interface CockpitOverviewDto {
  availableCash: number;
  totalReceivables: number;
  automaticReceivables: number;
  manualReceivables: number;
  totalPayables: number;
  automaticPayables: number;
  manualPayables: number;
  projectedBalance30Days: number;
  minProjectedBalance: number;
  minProjectedBalanceMonth: string;
  minProjectedBalanceDate?: string | undefined;
  minimumReserve: number;
  safeInvestmentCapacity: number;
  moderateInvestmentCapacity: number;
  theoreticalMaxCapacity: number;
  mostCriticalMonth: string;
  mostCriticalMonthBalance: number;
  lastManualUpdate: string | null;
  lastManualUpdateAt?: string | null | undefined;
  kpis?: CockpitKpisDto | undefined;
  capacityTiers?: CockpitCapacityTiersDto | undefined;
  composition?: CockpitCompositionDto | undefined;
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
  alerts: CockpitAlert[];
  projectedFlow: MonthlyProjectedFlow[];
  settings: FinancialCockpitSettingsDto;
  activeBalances: FinancialAccountBalanceDto[];
}

export interface SimulationInput {
  amount: number;
  date: string; // "YYYY-MM-DD"
  type: InvestmentType;
}

export interface SimulationResultDto {
  investmentAmount: number;
  investmentDate: string;
  investmentType: InvestmentType;
  input?: SimulationInput | undefined;
  currentMinProjectedBalance: number;
  newMinProjectedBalance: number;
  currentSafeCapacity: number;
  currentSafeInvestmentCapacity?: number | undefined; // alias
  newSafeCapacity: number;
  newSafeInvestmentCapacity?: number | undefined; // alias
  mostCriticalMonth: string;
  reservePreserved: boolean;
  riskLevel: SimulationRiskLevel;
  newProjectedFlow: MonthlyProjectedFlow[];
  recalculatedFlow?: MonthlyProjectedFlow[] | undefined; // alias
}
