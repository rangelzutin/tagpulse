export type CockpitSourceType = "AUTOMATIC" | "MANUAL" | "ESTIMATED";
export type CockpitConfidence = "CONFIRMED" | "EXPECTED" | "ESTIMATED";
export type ManualReceivableStatus = "OPEN" | "RECEIVED" | "CANCELLED";
export type ManualPayableStatus = "OPEN" | "PAID" | "CANCELLED";
export type FixedCostWindowMonths = 3 | 6;

export type InvestmentType =
  | "ESTOQUE"
  | "MARKETING"
  | "EQUIPAMENTO"
  | "CONTRATACAO"
  | "OUTRO";

export type SimulationRiskLevel = "SAFE" | "ATTENTION" | "RISKY";

export interface FinancialAccountDto {
  id: string;
  name: string;
  type: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFinancialAccountInput {
  name: string;
  type?: string | undefined;
  displayOrder?: number | undefined;
  active?: boolean | undefined;
}

export interface UpdateFinancialAccountInput {
  name?: string | undefined;
  type?: string | undefined;
  displayOrder?: number | undefined;
  active?: boolean | undefined;
}

export interface FinancialAccountBalanceDto {
  id: string;
  accountId?: string | null | undefined;
  name: string;
  accountType: string;
  displayOrder?: number | undefined;
  active?: boolean | undefined;
  balance: number;
  referenceDate: string; // YYYY-MM-DD
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountBalanceInput {
  accountId?: string | undefined;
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
  fixedCostWindowMonths: FixedCostWindowMonths;
  defaultFixedCostEstimate: number;
  updatedAt: string;
}

export interface UpdateCockpitSettingsInput {
  minimumReserve?: number | undefined;
  projectionHorizonMonths?: number | undefined;
  fixedCostWindowMonths?: FixedCostWindowMonths | undefined;
  defaultFixedCostEstimate?: number | undefined;
}

export interface CockpitDrilldownItemDto {
  id: string;
  sourceId?: string | null | undefined;
  counterparty: string; // Cliente ou Fornecedor / Descrição
  description: string;
  documentNumber: string | null;
  category: string | null;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  origin: "TAGPLUS" | "CARD" | "MANUAL" | "OTHER";
  sourceSystem?: string | undefined;
  status: "OVERDUE" | "OPEN";
  confidence: CockpitConfidence;
  isFixedOperational?: boolean | undefined;
  installmentNumber?: number | null | undefined;
  installmentCount?: number | null | undefined;
}

export interface CockpitDrilldownGroupDto {
  bucketKey: string; // "OVERDUE" | "YYYY-MM"
  label: string; // "Vencidos" | "Dez/2026" ...
  isOverdue: boolean;
  count: number;
  subtotal: number;
  items: CockpitDrilldownItemDto[];
}

export interface CockpitDrilldownDto {
  totalAmount: number;
  totalCount: number;
  overdueAmount: number;
  overdueCount: number;
  currentMonthAmount: number;
  currentMonthCount: number;
  futureMonthsAmount: number;
  futureMonthsCount: number;
  groups: CockpitDrilldownGroupDto[];
}

export interface HistoricalFixedCostMonthDto {
  month: string; // YYYY-MM
  monthLabel: string;
  totalFixedCost: number;
  isCompleteComparable: boolean;
  byCategory: Record<string, number>;
}

export interface FixedCostProjectionModelDto {
  windowMonths: FixedCostWindowMonths;
  average3m: number;
  average6m: number;
  activeAverage: number;
  monthsUsed3m: string[];
  monthsUsed6m: string[];
  activeMonthsUsed: string[];
  paidFixedCurrentMonth: number;
  includedCategories: string[];
  monthlyHistory: HistoricalFixedCostMonthDto[];
}

export interface MonthlyProjectedFlow {
  month: string; // "YYYY-MM"
  monthKey?: string | undefined; // alias
  monthLabel: string; // e.g. "Dez/2026"
  initialBalance: number;
  automaticInflows: number;
  manualInflows: number;
  estimatedInflows: number;
  overdueInflows?: number | undefined;
  currentMonthInflows?: number | undefined;
  totalInflows: number;
  automaticOutflows: number;
  manualOutflows: number;
  knownOutflows?: number | undefined;
  knownFixedOperationalOutflows?: number | undefined;
  estimatedFixedCostComplement?: number | undefined;
  totalProjectedFixedCost?: number | undefined;
  estimatedOutflows: number;
  overdueOutflows?: number | undefined;
  currentMonthOutflows?: number | undefined;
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
  overdueReceivables: number;
  overdueReceivablesCount: number;
  currentMonthReceivables: number;
  futureReceivables: number;
  totalPayables: number;
  automaticPayables: number;
  manualPayables: number;
  overduePayables: number;
  overduePayablesCount: number;
  currentMonthPayables: number;
  futurePayables: number;
  totalEstimatedFixedComplements: number;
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

/**
 * Architectural scaffolding for multi-layer investment capacity (Phase 2+).
 * Phase 1 uses projectedFlowSafeLimit = MAX(minProjectedBalance - minimumReserve, 0).
 * Guaranteed / probable risk-weighted layers remain explicitly null until backed by audited historical calibration.
 */
export interface CockpitCapacityLayersDto {
  projectedFlowSafeLimit: number;
  guaranteedCapacity: number | null;
  probableCapacity: number | null;
  theoreticalCapacity: number;
  methodologyLabel: string;
  methodologyNote: string;
}

export interface CockpitCompositionDto {
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
}

export interface CockpitOverviewDto {
  referenceDate: string;
  horizonMonths: number;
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
  capacityLayers?: CockpitCapacityLayersDto | undefined;
  fixedCostModel?: FixedCostProjectionModelDto | undefined;
  receivablesDrilldown?: CockpitDrilldownDto | undefined;
  payablesDrilldown?: CockpitDrilldownDto | undefined;
  composition?: CockpitCompositionDto | undefined;
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
  alerts: CockpitAlert[];
  projectedFlow: MonthlyProjectedFlow[];
  settings: FinancialCockpitSettingsDto;
  activeBalances: FinancialAccountBalanceDto[];
  accounts?: FinancialAccountDto[] | undefined;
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
