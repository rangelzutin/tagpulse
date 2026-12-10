import type {
  CockpitAlert,
  CockpitCapacityLayersDto,
  CockpitConfidence,
  CockpitDrilldownDto,
  CockpitDrilldownGroupDto,
  CockpitDrilldownItemDto,
  FixedCostProjectionModelDto,
  FixedCostWindowMonths,
  HistoricalFixedCostMonthDto,
  InflowsByOrigin,
  MonthlyProjectedFlow,
  OutflowsByCategory,
  SimulationInput,
  SimulationResultDto,
  SimulationRiskLevel,
} from "./cockpit-types.js";
import type { DreEconomicCategory } from "../financial-dre-types.js";

/**
 * Official recurring fixed operational categories included in the Cockpit
 * automatic fixed-cost average & complement projection (Section 12).
 * Explicitly excludes: INVENTORY_PURCHASE, TRANSFER, LOAN_PRINCIPAL, VARIABLE_*,
 * FINANCIAL_EXPENSE/INCOME, CAPITAL_MOVEMENT, OPERATING_LOSSES, extraordinary items.
 */
export const FIXED_OPERATIONAL_DRE_CATEGORIES: ReadonlySet<DreEconomicCategory> =
  new Set<DreEconomicCategory>([
    "OPERATING_PARTNER_COMPENSATION",
    "OPERATING_PERSONNEL",
    "OPERATING_MARKETING",
    "OPERATING_ATHLETES",
    "OPERATING_OCCUPANCY",
    "OPERATING_UTILITIES",
    "OPERATING_SOFTWARE",
    "OPERATING_ACCOUNTING",
    "OPERATING_INFRASTRUCTURE",
    "OPERATING_ADMINISTRATIVE",
  ]);

export const FIXED_OPERATIONAL_CATEGORY_LABELS: Record<string, string> = {
  OPERATING_PARTNER_COMPENSATION: "Pró-labore dos Sócios",
  OPERATING_PERSONNEL: "Encargos sobre Pró-labore / Pessoal",
  OPERATING_MARKETING: "Marketing e Publicidade",
  OPERATING_ATHLETES: "Atletas / Patrocínios",
  OPERATING_OCCUPANCY: "Aluguel e Espaço Físico",
  OPERATING_UTILITIES: "Serviços Operacionais",
  OPERATING_SOFTWARE: "Software e Assinaturas",
  OPERATING_ACCOUNTING: "Contabilidade / Jurídico",
  OPERATING_INFRASTRUCTURE: "Infraestrutura / Manutenção",
  OPERATING_ADMINISTRATIVE: "Administrativo",
};

export const DRE_CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  ...FIXED_OPERATIONAL_CATEGORY_LABELS,
  INVENTORY_PURCHASE: "Compras de Estoque",
  LOAN_PRINCIPAL: "Principal de Empréstimos",
  COMMERCIAL_RECEIVABLE: "Recebível Comercial",
  VARIABLE_PAYMENT_FEE: "Taxas de Pagamento",
  VARIABLE_TAX_ON_REVENUE: "Impostos sobre Vendas",
  VARIABLE_FREIGHT_LOGISTICS: "Fretes / Logística",
  VARIABLE_SALES_COMMISSION: "Comissões de Venda",
  VARIABLE_PACKAGING: "Embalagens",
  VARIABLE_OTHER: "Outras Despesas Variáveis",
  FINANCIAL_EXPENSE: "Despesas Financeiras",
  FINANCIAL_INCOME: "Receitas Financeiras",
  TRANSFER: "Transferência Interna",
  OPERATING_LOSSES: "Perdas / Inadimplência",
  OPERATING_OTHER: "Outras Despesas Operacionais",
  OTHER_OPERATING_EXPENSE: "Outras Despesas",
  OTHER_OPERATING_INCOME: "Outras Receitas",
  CAPITAL_MOVEMENT: "Movimentação de Capital",
  UNCLASSIFIED_REVIEW_REQUIRED: "A Classificar",
  UNKNOWN: "Outros",
};

export const CURRENT_OPERATIONAL_REGIME_START_MONTH = "2026-07";

export interface FlowItem {
  id?: string | undefined;
  sourceId?: string | null | undefined;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  source?: string | undefined;
  sourceSystem?: string | undefined;
  category?: string | undefined;
  categoryLabel?: string | null | undefined;
  dreCategory?: DreEconomicCategory | undefined;
  isFixedOperational?: boolean | undefined;
  description?: string | undefined;
  documentNumber?: string | null | undefined;
  entityName?: string | null | undefined;
  confidence?: CockpitConfidence | undefined;
  installmentNumber?: number | null | undefined;
  installmentCount?: number | null | undefined;
}

export interface HistoricalFixedCostInputItem {
  month: string; // YYYY-MM (by dueDate)
  category: DreEconomicCategory;
  amount: number;
  isConfirmed: boolean;
}

export interface CalculateFlowParams {
  availableCash: number;
  horizonMonths: number;
  referenceDate: string; // YYYY-MM-DD
  automaticReceivables: FlowItem[];
  manualReceivables: FlowItem[];
  automaticPayables: FlowItem[];
  manualPayables: FlowItem[];
  defaultFixedCostEstimate: number;
  /**
   * Automatic recent fixed operational cost average (3M or 6M).
   * When provided and > 0, each month uses the complement rule:
   * MAX(recentFixedCostAverage - knownFixedOperationalOutflowsForMonth, 0).
   */
  recentFixedCostAverage?: number | undefined;
  /**
   * Fixed operational expenses already paid (confirmed) in the current month (month 0),
   * counted as already-realized fixed costs so month 0 complement never double-counts them.
   */
  paidFixedCurrentMonth?: number | undefined;
  minimumReserve: number;
  extraOutflow?: {
    month: string; // YYYY-MM
    amount: number;
  };
}

const MONTH_NAMES_BR = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export function formatMonthLabel(monthKey: string): string {
  const parts = monthKey.split("-");
  const year = parts[0] ?? "";
  const month = parts[1] ?? "";
  const monthIdx = parseInt(month, 10) - 1;
  const name = MONTH_NAMES_BR[monthIdx] || month;
  return `${name}/${year}`;
}

export function generateHorizonMonths(
  startDateStr: string,
  horizonCount: number,
): string[] {
  const parts = startDateStr.split("-").map(Number);
  const startYear = parts[0] ?? new Date().getFullYear();
  const startMonth = parts[1] ?? new Date().getMonth() + 1;
  const months: string[] = [];

  let curYear = startYear;
  let curMonth = startMonth;

  for (let i = 0; i < horizonCount; i++) {
    const monthStr = String(curMonth).padStart(2, "0");
    months.push(`${curYear}-${monthStr}`);

    curMonth++;
    if (curMonth > 12) {
      curMonth = 1;
      curYear++;
    }
  }

  return months;
}

export function isManualPayableFixedOperational(category?: string, description?: string): boolean {
  const text = `${category ?? ""} ${description ?? ""}`.toUpperCase();
  if (
    text.includes("FIXED") ||
    text.includes("FIXO") ||
    text.includes("ALUGUEL") ||
    text.includes("PRO-LABORE") ||
    text.includes("PRÓ-LABORE") ||
    text.includes("CONTABIL") ||
    text.includes("JURIDIC") ||
    text.includes("MARKETING") ||
    text.includes("SOFTWARE") ||
    text.includes("ASSINATURA") ||
    text.includes("ATLETA") ||
    text.includes("PATROC") ||
    text.includes("ENERGIA") ||
    text.includes("ELEKTRO") ||
    text.includes("INTERNET") ||
    text.includes("INFRA") ||
    text.includes("MANUTEN") ||
    text.includes("ADMIN") ||
    text.includes("GPS") ||
    text.includes("PESSOAL") ||
    text.includes("ENCARGO") ||
    text.includes("SALARIO") ||
    text.includes("SALÁRIO")
  ) {
    return true;
  }
  return false;
}

/**
 * Computes automatic recurring fixed operational cost averages (3M and 6M)
 * strictly from complete, comparable months of the current operational structure (>= 2026-07, < currentMonth).
 */
export function calculateHistoricalFixedCostAverages(
  items: HistoricalFixedCostInputItem[],
  currentMonthKey: string,
  selectedWindowMonths: FixedCostWindowMonths = 3,
): FixedCostProjectionModelDto {
  const byMonth = new Map<string, Record<string, number>>();
  let paidFixedCurrentMonth = 0;

  for (const item of items) {
    if (!FIXED_OPERATIONAL_DRE_CATEGORIES.has(item.category)) {
      continue;
    }
    if (item.month === currentMonthKey) {
      if (item.isConfirmed) {
        paidFixedCurrentMonth += item.amount;
      }
      continue;
    }
    if (item.month < CURRENT_OPERATIONAL_REGIME_START_MONTH || item.month > currentMonthKey) {
      continue;
    }
    let catMap = byMonth.get(item.month);
    if (!catMap) {
      catMap = {};
      byMonth.set(item.month, catMap);
    }
    catMap[item.category] = round2((catMap[item.category] ?? 0) + item.amount);
  }

  const sortedMonths = Array.from(byMonth.keys()).sort();
  const monthlyHistory: HistoricalFixedCostMonthDto[] = [];

  for (const month of sortedMonths) {
    const cats = byMonth.get(month) ?? {};
    const totalFixedCost = round2(
      Object.values(cats).reduce((acc, v) => acc + v, 0),
    );
    // Complete & comparable operational structure (aligned with financial-dre-calculator.ts):
    // requires core fixed pillars present in the month.
    const isCompleteComparable =
      (cats.OPERATING_PARTNER_COMPENSATION ?? 0) > 0 &&
      (cats.OPERATING_PERSONNEL ?? 0) > 0 &&
      (cats.OPERATING_OCCUPANCY ?? 0) > 0 &&
      (cats.OPERATING_ACCOUNTING ?? 0) > 0 &&
      (cats.OPERATING_MARKETING ?? 0) > 0;

    monthlyHistory.push({
      month,
      monthLabel: formatMonthLabel(month),
      totalFixedCost,
      isCompleteComparable,
      byCategory: cats,
    });
  }

  const eligible = monthlyHistory.filter((m) => m.isCompleteComparable);
  const window3 = eligible.slice(-3);
  const window6 = eligible.slice(-6);

  const avgOf = (list: HistoricalFixedCostMonthDto[]): number =>
    list.length > 0
      ? round2(list.reduce((s, m) => s + m.totalFixedCost, 0) / list.length)
      : 0;

  const average3m = avgOf(window3);
  const average6m = avgOf(window6);
  const windowMonths: FixedCostWindowMonths = selectedWindowMonths === 6 ? 6 : 3;
  const activeAverage = windowMonths === 6 ? average6m : average3m;
  const activeMonthsUsed =
    windowMonths === 6
      ? window6.map((m) => m.month)
      : window3.map((m) => m.month);

  return {
    windowMonths,
    average3m,
    average6m,
    activeAverage,
    monthsUsed3m: window3.map((m) => m.month),
    monthsUsed6m: window6.map((m) => m.month),
    activeMonthsUsed,
    paidFixedCurrentMonth: round2(paidFixedCurrentMonth),
    includedCategories: Object.values(FIXED_OPERATIONAL_CATEGORY_LABELS),
    monthlyHistory,
  };
}

export function buildDrilldown(
  items: FlowItem[],
  referenceDateStr: string,
  kind: "RECEIVABLES" | "PAYABLES",
): CockpitDrilldownDto {
  const currentMonthKey = referenceDateStr.slice(0, 7);
  const groupMap = new Map<string, CockpitDrilldownGroupDto>();

  let totalAmount = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let currentMonthAmount = 0;
  let currentMonthCount = 0;
  let futureMonthsAmount = 0;
  let futureMonthsCount = 0;

  const sorted = [...items].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  for (let idx = 0; idx < sorted.length; idx++) {
    const item = sorted[idx]!;
    const isOverdue = item.dueDate < referenceDateStr;
    const itemMonth = item.dueDate.slice(0, 7);
    const bucketKey = isOverdue ? "OVERDUE" : itemMonth;
    const label = isOverdue ? "Vencidos" : formatMonthLabel(itemMonth);

    totalAmount += item.amount;
    if (isOverdue) {
      overdueAmount += item.amount;
      overdueCount++;
    } else if (itemMonth === currentMonthKey) {
      currentMonthAmount += item.amount;
      currentMonthCount++;
    } else {
      futureMonthsAmount += item.amount;
      futureMonthsCount++;
    }

    let group = groupMap.get(bucketKey);
    if (!group) {
      group = {
        bucketKey,
        label,
        isOverdue,
        count: 0,
        subtotal: 0,
        items: [],
      };
      groupMap.set(bucketKey, group);
    }

    const rawSrc = (item.source || (kind === "RECEIVABLES" ? "MANUAL" : "TAGPLUS")).toUpperCase();
    let origin: CockpitDrilldownItemDto["origin"] = "OTHER";
    if (rawSrc === "TAGPLUS") origin = "TAGPLUS";
    else if (rawSrc === "CARD" || rawSrc === "CARTAO" || rawSrc === "CARTÃO") origin = "CARD";
    else if (rawSrc === "MANUAL") origin = "MANUAL";

    const counterparty =
      item.entityName?.trim() ||
      item.description?.trim() ||
      (kind === "RECEIVABLES" ? "Cliente não informado" : "Fornecedor / Despesa");

    const dtoItem: CockpitDrilldownItemDto = {
      id: item.id ?? `${bucketKey}-${idx}`,
      sourceId: item.sourceId ?? null,
      counterparty,
      description: item.description?.trim() || counterparty,
      documentNumber: item.documentNumber ?? null,
      category:
        item.categoryLabel ??
        (item.dreCategory ? DRE_CATEGORY_DISPLAY_LABELS[item.dreCategory] ?? item.dreCategory : null) ??
        item.category ??
        null,
      amount: round2(item.amount),
      dueDate: item.dueDate,
      origin,
      sourceSystem: item.sourceSystem,
      status: isOverdue ? "OVERDUE" : "OPEN",
      confidence: item.confidence ?? (origin === "TAGPLUS" ? "CONFIRMED" : "EXPECTED"),
      isFixedOperational: item.isFixedOperational,
      installmentNumber: item.installmentNumber ?? null,
      installmentCount: item.installmentCount ?? null,
    };

    group.items.push(dtoItem);
    group.count++;
    group.subtotal = round2(group.subtotal + item.amount);
  }

  // Order: OVERDUE first, then chronological YYYY-MM
  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.isOverdue && !b.isOverdue) return -1;
    if (!a.isOverdue && b.isOverdue) return 1;
    return a.bucketKey.localeCompare(b.bucketKey);
  });

  return {
    totalAmount: round2(totalAmount),
    totalCount: sorted.length,
    overdueAmount: round2(overdueAmount),
    overdueCount,
    currentMonthAmount: round2(currentMonthAmount),
    currentMonthCount,
    futureMonthsAmount: round2(futureMonthsAmount),
    futureMonthsCount,
    groups,
  };
}

export function calculateProjectedFlow(
  params: CalculateFlowParams,
): MonthlyProjectedFlow[] {
  const horizonMonths = Math.max(1, params.horizonMonths || 6);
  const monthKeys = generateHorizonMonths(
    params.referenceDate,
    horizonMonths,
  );
  const currentMonthKey = monthKeys[0] ?? params.referenceDate.slice(0, 7);

  const result: MonthlyProjectedFlow[] = [];
  let currentBalance = round2(params.availableCash);

  const autoInflowsByMonth = new Map<string, number>();
  const manualInflowsByMonth = new Map<string, number>();
  const overdueInflowsByMonth = new Map<string, number>();
  const currentInflowsByMonth = new Map<string, number>();

  const autoOutflowsByMonth = new Map<string, number>();
  const manualOutflowsByMonth = new Map<string, number>();
  const overdueOutflowsByMonth = new Map<string, number>();
  const currentOutflowsByMonth = new Map<string, number>();
  const knownFixedByMonth = new Map<string, number>();

  for (const m of monthKeys) {
    autoInflowsByMonth.set(m, 0);
    manualInflowsByMonth.set(m, 0);
    overdueInflowsByMonth.set(m, 0);
    currentInflowsByMonth.set(m, 0);
    autoOutflowsByMonth.set(m, 0);
    manualOutflowsByMonth.set(m, 0);
    overdueOutflowsByMonth.set(m, 0);
    currentOutflowsByMonth.set(m, 0);
    knownFixedByMonth.set(m, 0);
  }

  function assignMonthKey(dueDate: string): string {
    const itemMonth = dueDate.slice(0, 7);
    if (itemMonth <= currentMonthKey) {
      return currentMonthKey;
    }
    return itemMonth;
  }

  for (const item of params.automaticReceivables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (autoInflowsByMonth.has(targetMonth)) {
      autoInflowsByMonth.set(
        targetMonth,
        (autoInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
      if (item.dueDate < params.referenceDate) {
        overdueInflowsByMonth.set(
          targetMonth,
          (overdueInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      } else {
        currentInflowsByMonth.set(
          targetMonth,
          (currentInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
    }
  }

  for (const item of params.manualReceivables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (manualInflowsByMonth.has(targetMonth)) {
      manualInflowsByMonth.set(
        targetMonth,
        (manualInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
      if (item.dueDate < params.referenceDate) {
        overdueInflowsByMonth.set(
          targetMonth,
          (overdueInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      } else {
        currentInflowsByMonth.set(
          targetMonth,
          (currentInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
    }
  }

  for (const item of params.automaticPayables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (autoOutflowsByMonth.has(targetMonth)) {
      autoOutflowsByMonth.set(
        targetMonth,
        (autoOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
      if (item.dueDate < params.referenceDate) {
        overdueOutflowsByMonth.set(
          targetMonth,
          (overdueOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      } else {
        currentOutflowsByMonth.set(
          targetMonth,
          (currentOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
      if (
        item.isFixedOperational ||
        (item.dreCategory && FIXED_OPERATIONAL_DRE_CATEGORIES.has(item.dreCategory))
      ) {
        knownFixedByMonth.set(
          targetMonth,
          (knownFixedByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
    }
  }

  for (const item of params.manualPayables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (manualOutflowsByMonth.has(targetMonth)) {
      manualOutflowsByMonth.set(
        targetMonth,
        (manualOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
      if (item.dueDate < params.referenceDate) {
        overdueOutflowsByMonth.set(
          targetMonth,
          (overdueOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      } else {
        currentOutflowsByMonth.set(
          targetMonth,
          (currentOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
      if (
        item.isFixedOperational ??
        isManualPayableFixedOperational(item.category, item.description)
      ) {
        knownFixedByMonth.set(
          targetMonth,
          (knownFixedByMonth.get(targetMonth) ?? 0) + item.amount,
        );
      }
    }
  }

  const useAutomaticComplement =
    typeof params.recentFixedCostAverage === "number" &&
    params.recentFixedCostAverage > 0;
  const fixedAverage = useAutomaticComplement
    ? round2(params.recentFixedCostAverage!)
    : 0;
  const paidFixedMonth0 = round2(params.paidFixedCurrentMonth ?? 0);

  for (let i = 0; i < monthKeys.length; i++) {
    const month = monthKeys[i];
    if (!month) continue;
    const initialBalance = currentBalance;

    const automaticInflows = round2(autoInflowsByMonth.get(month) ?? 0);
    const manualInflows = round2(manualInflowsByMonth.get(month) ?? 0);
    const estimatedInflows = 0;
    const overdueInflows = round2(overdueInflowsByMonth.get(month) ?? 0);
    const currentMonthInflows = round2(currentInflowsByMonth.get(month) ?? 0);
    const totalInflows = round2(
      automaticInflows + manualInflows + estimatedInflows,
    );

    const automaticOutflows = round2(autoOutflowsByMonth.get(month) ?? 0);
    const manualOutflows = round2(manualOutflowsByMonth.get(month) ?? 0);
    const overdueOutflows = round2(overdueOutflowsByMonth.get(month) ?? 0);
    const currentMonthOutflows = round2(currentOutflowsByMonth.get(month) ?? 0);
    const knownOutflows = round2(automaticOutflows + manualOutflows);

    const openKnownFixed = round2(knownFixedByMonth.get(month) ?? 0);
    const knownFixedOperationalOutflows =
      i === 0 ? round2(openKnownFixed + paidFixedMonth0) : openKnownFixed;

    let estimatedFixedCostComplement = 0;
    if (useAutomaticComplement) {
      // Complementary rule (Section 13): never double-count fixed expenses already launched/paid
      estimatedFixedCostComplement = round2(
        Math.max(fixedAverage - knownFixedOperationalOutflows, 0),
      );
    } else if (i > 0 && params.defaultFixedCostEstimate > 0) {
      // Backwards-compatible fallback when no historical fixed-cost average is provided
      estimatedFixedCostComplement = round2(params.defaultFixedCostEstimate);
    }

    const totalProjectedFixedCost = round2(
      knownFixedOperationalOutflows + estimatedFixedCostComplement,
    );

    let estimatedOutflows = estimatedFixedCostComplement;
    if (params.extraOutflow && params.extraOutflow.month === month) {
      estimatedOutflows = round2(
        estimatedOutflows + params.extraOutflow.amount,
      );
    }

    const totalOutflows = round2(knownOutflows + estimatedOutflows);
    const netCashFlow = round2(totalInflows - totalOutflows);
    const finalBalance = round2(initialBalance + netCashFlow);

    const safeInvestmentCapacity = round2(
      Math.max(finalBalance - params.minimumReserve, 0),
    );
    const isBelowReserve = finalBalance < params.minimumReserve;
    const isNegative = finalBalance < 0;

    result.push({
      month,
      monthLabel: formatMonthLabel(month),
      initialBalance,
      automaticInflows,
      manualInflows,
      estimatedInflows,
      overdueInflows,
      currentMonthInflows,
      totalInflows,
      automaticOutflows,
      manualOutflows,
      knownOutflows,
      knownFixedOperationalOutflows,
      estimatedFixedCostComplement,
      totalProjectedFixedCost,
      estimatedOutflows,
      overdueOutflows,
      currentMonthOutflows,
      totalOutflows,
      netCashFlow,
      finalBalance,
      safeInvestmentCapacity,
      isBelowReserve,
      isNegative,
    });

    currentBalance = finalBalance;
  }

  return result;
}

export function calculateInvestmentCapacities(
  minProjectedBalance: number,
  minimumReserve: number,
): {
  safeCapacity: number;
  moderateCapacity: number;
  theoreticalMaxCapacity: number;
  layers: CockpitCapacityLayersDto;
} {
  const safeCapacity = round2(
    Math.max(minProjectedBalance - minimumReserve, 0),
  );
  const moderateCapacity = round2(
    Math.max(minProjectedBalance - minimumReserve * 0.5, 0),
  );
  const theoreticalMaxCapacity = round2(
    Math.max(minProjectedBalance, 0),
  );

  const layers: CockpitCapacityLayersDto = {
    projectedFlowSafeLimit: safeCapacity,
    guaranteedCapacity: null,
    probableCapacity: null,
    theoreticalCapacity: theoreticalMaxCapacity,
    methodologyLabel: "Limite seguro pelo fluxo projetado",
    methodologyNote:
      "Calculado pelo menor saldo projetado no horizonte menos a reserva mínima, considerando parcelas em aberto e complemento automático de custos fixos (sem vendas futuras ainda não realizadas).",
  };

  return {
    safeCapacity,
    moderateCapacity,
    theoreticalMaxCapacity,
    layers,
  };
}

export function calculateProjectedBalance30Days(
  availableCash: number,
  referenceDateStr: string,
  receivables: FlowItem[],
  payables: FlowItem[],
): number {
  const refDate = new Date(`${referenceDateStr}T00:00:00.000Z`);
  const limitDate = new Date(refDate.getTime() + 30 * 24 * 60 * 60 * 1000);
  const limitDateStr = limitDate.toISOString().slice(0, 10);

  let totalRec = 0;
  for (const r of receivables) {
    if (r.dueDate <= limitDateStr) {
      totalRec += r.amount;
    }
  }

  let totalPay = 0;
  for (const p of payables) {
    if (p.dueDate <= limitDateStr) {
      totalPay += p.amount;
    }
  }

  return round2(availableCash + totalRec - totalPay);
}

export function calculateCompositions(
  automaticReceivables: FlowItem[],
  manualReceivables: FlowItem[],
  automaticPayables: FlowItem[],
  manualPayables: FlowItem[],
): {
  inflowsByOrigin: InflowsByOrigin;
  outflowsByCategory: OutflowsByCategory;
} {
  const inflowsByOrigin: InflowsByOrigin = {
    tagplus: 0,
    card: 0,
    manual: 0,
    other: 0,
  };

  for (const r of automaticReceivables) {
    inflowsByOrigin.tagplus += r.amount;
  }

  for (const r of manualReceivables) {
    const src = (r.source || "MANUAL").toUpperCase();
    if (src === "CARD" || src === "CARTAO" || src === "CARTÃO") {
      inflowsByOrigin.card += r.amount;
    } else if (src === "MANUAL") {
      inflowsByOrigin.manual += r.amount;
    } else {
      inflowsByOrigin.other += r.amount;
    }
  }

  inflowsByOrigin.tagplus = round2(inflowsByOrigin.tagplus);
  inflowsByOrigin.card = round2(inflowsByOrigin.card);
  inflowsByOrigin.manual = round2(inflowsByOrigin.manual);
  inflowsByOrigin.other = round2(inflowsByOrigin.other);

  const outflowsByCategory: OutflowsByCategory = {
    suppliers: 0,
    fixedCosts: 0,
    taxes: 0,
    loans: 0,
    other: 0,
  };

  function categorize(item: FlowItem): keyof OutflowsByCategory {
    if (item.dreCategory) {
      if (item.dreCategory === "INVENTORY_PURCHASE") return "suppliers";
      if (item.dreCategory === "VARIABLE_TAX_ON_REVENUE") return "taxes";
      if (item.dreCategory === "LOAN_PRINCIPAL") return "loans";
      if (FIXED_OPERATIONAL_DRE_CATEGORIES.has(item.dreCategory)) return "fixedCosts";
    }
    const catStr = item.category;
    if (!catStr) return "other";
    const c = catStr.toUpperCase();
    if (c.includes("FORNECEDOR") || c.includes("SUPPLIER") || c.includes("MERCADORIA") || c.includes("ESTOQUE")) {
      return "suppliers";
    }
    if (c.includes("IMPOSTO") || c.includes("DAS") || c.includes("ICMS") || c.includes("TAX") || c.includes("SIMPLES")) {
      return "taxes";
    }
    if (c.includes("EMPRESTIMO") || c.includes("EMPRÉSTIMO") || c.includes("FINANCIAMENTO") || c.includes("LOAN")) {
      return "loans";
    }
    if (
      c.includes("FIXO") ||
      c.includes("ALUGUEL") ||
      c.includes("PRO-LABORE") ||
      c.includes("PRÓ-LABORE") ||
      c.includes("SALARIO") ||
      c.includes("SOFTWARE") ||
      c.includes("ENERGIA") ||
      c.includes("FIXED")
    ) {
      return "fixedCosts";
    }
    return "other";
  }

  for (const p of automaticPayables) {
    const k = categorize(p);
    outflowsByCategory[k] += p.amount;
  }

  for (const p of manualPayables) {
    const k = categorize(p);
    outflowsByCategory[k] += p.amount;
  }

  outflowsByCategory.suppliers = round2(outflowsByCategory.suppliers);
  outflowsByCategory.fixedCosts = round2(outflowsByCategory.fixedCosts);
  outflowsByCategory.taxes = round2(outflowsByCategory.taxes);
  outflowsByCategory.loans = round2(outflowsByCategory.loans);
  outflowsByCategory.other = round2(outflowsByCategory.other);

  return { inflowsByOrigin, outflowsByCategory };
}

export function generateDeterministicAlerts(
  flow: MonthlyProjectedFlow[],
  minimumReserve: number,
  safeCapacity: number,
): CockpitAlert[] {
  const alerts: CockpitAlert[] = [];

  // 1. Check for negative cash flow
  const negativeMonth = flow.find((m) => m.finalBalance < 0);
  if (negativeMonth) {
    alerts.push({
      id: `neg-${negativeMonth.month}`,
      type: "DANGER",
      message: `Caixa projetado negativo em ${negativeMonth.monthLabel} (${formatCurrencyBr(negativeMonth.finalBalance)})`,
      month: negativeMonth.month,
    });
  }

  // 2. Check for balance below minimum reserve (if not already negative)
  const belowReserveMonth = flow.find(
    (m) => m.finalBalance >= 0 && m.finalBalance < minimumReserve,
  );
  if (belowReserveMonth) {
    alerts.push({
      id: `reserve-${belowReserveMonth.month}`,
      type: "WARNING",
      message: `Saldo projetado abaixo da reserva mínima em ${belowReserveMonth.monthLabel} (${formatCurrencyBr(belowReserveMonth.finalBalance)})`,
      month: belowReserveMonth.month,
    });
  }

  // 3. Check for outflows exceeding inflows in any month
  const deficitMonth = flow.find((m) => m.totalOutflows > m.totalInflows);
  if (deficitMonth) {
    alerts.push({
      id: `deficit-${deficitMonth.month}`,
      type: "WARNING",
      message: `Saídas previstas superam entradas em ${deficitMonth.monthLabel} (Déficit de ${formatCurrencyBr(deficitMonth.totalOutflows - deficitMonth.totalInflows)})`,
      month: deficitMonth.month,
    });
  }

  // 4. Most critical cash pressure month
  if (flow.length > 0 && flow[0]) {
    let minFlow = flow[0];
    for (const m of flow) {
      if (m.finalBalance < minFlow.finalBalance) {
        minFlow = m;
      }
    }
    alerts.push({
      id: `pressure-${minFlow.month}`,
      type: minFlow.finalBalance < 0 ? "DANGER" : "INFO",
      message: `Mês de maior pressão de caixa: ${minFlow.monthLabel} com saldo de ${formatCurrencyBr(minFlow.finalBalance)}`,
      month: minFlow.month,
    });
  }

  // 5. Safe investment capacity alert
  alerts.push({
    id: "safe-capacity",
    type: safeCapacity > 0 ? "INFO" : "WARNING",
    message: `Limite seguro pelo fluxo projetado atualmente: ${formatCurrencyBr(safeCapacity)}`,
  });

  return alerts;
}

export function simulateInvestment(
  baseParams: CalculateFlowParams,
  input: SimulationInput,
): SimulationResultDto {
  const currentFlow = calculateProjectedFlow(baseParams);
  const currentMin = Math.min(...currentFlow.map((f) => f.finalBalance));
  const currentSafe = Math.max(currentMin - baseParams.minimumReserve, 0);

  const simMonth = input.date.slice(0, 7);
  const newFlow = calculateProjectedFlow({
    ...baseParams,
    extraOutflow: {
      month: simMonth,
      amount: input.amount,
    },
  });

  const newMin = Math.min(...newFlow.map((f) => f.finalBalance));
  const newSafe = Math.max(newMin - baseParams.minimumReserve, 0);

  let mostCriticalMonth = newFlow[0]?.monthLabel || "";
  let lowestBal = newFlow[0]?.finalBalance ?? 0;
  for (const f of newFlow) {
    if (f.finalBalance < lowestBal) {
      lowestBal = f.finalBalance;
      mostCriticalMonth = f.monthLabel;
    }
  }

  const reservePreserved = newMin >= baseParams.minimumReserve;
  let riskLevel: SimulationRiskLevel = "SAFE";
  if (newMin < 0) {
    riskLevel = "RISKY";
  } else if (!reservePreserved) {
    riskLevel = "ATTENTION";
  }

  const mappedNewFlow = newFlow.map((f) => ({
    ...f,
    monthKey: f.month,
    netFlow: f.netCashFlow,
    monthlySafeCapacity: f.safeInvestmentCapacity,
    isNegativeBalance: f.isNegative,
  }));

  return {
    investmentAmount: round2(input.amount),
    investmentDate: input.date,
    investmentType: input.type,
    input,
    currentMinProjectedBalance: round2(currentMin),
    newMinProjectedBalance: round2(newMin),
    currentSafeCapacity: round2(currentSafe),
    currentSafeInvestmentCapacity: round2(currentSafe),
    newSafeCapacity: round2(newSafe),
    newSafeInvestmentCapacity: round2(newSafe),
    mostCriticalMonth,
    reservePreserved,
    riskLevel,
    newProjectedFlow: mappedNewFlow,
    recalculatedFlow: mappedNewFlow,
  };
}

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function formatCurrencyBr(val: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(val);
}
