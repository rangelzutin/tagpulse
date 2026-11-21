import type {
  CockpitAlert,
  InflowsByOrigin,
  MonthlyProjectedFlow,
  OutflowsByCategory,
  SimulationInput,
  SimulationResultDto,
  SimulationRiskLevel,
} from "./cockpit-types.js";

export interface FlowItem {
  amount: number;
  dueDate: string; // YYYY-MM-DD
  source?: string;
  category?: string;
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

  // Group items by month
  // Note: items due before current month (overdue) are rolled into current month (month 0)
  const autoInflowsByMonth = new Map<string, number>();
  const manualInflowsByMonth = new Map<string, number>();
  const autoOutflowsByMonth = new Map<string, number>();
  const manualOutflowsByMonth = new Map<string, number>();

  for (const m of monthKeys) {
    autoInflowsByMonth.set(m, 0);
    manualInflowsByMonth.set(m, 0);
    autoOutflowsByMonth.set(m, 0);
    manualOutflowsByMonth.set(m, 0);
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
    }
  }

  for (const item of params.manualReceivables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (manualInflowsByMonth.has(targetMonth)) {
      manualInflowsByMonth.set(
        targetMonth,
        (manualInflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
    }
  }

  for (const item of params.automaticPayables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (autoOutflowsByMonth.has(targetMonth)) {
      autoOutflowsByMonth.set(
        targetMonth,
        (autoOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
    }
  }

  for (const item of params.manualPayables) {
    const targetMonth = assignMonthKey(item.dueDate);
    if (manualOutflowsByMonth.has(targetMonth)) {
      manualOutflowsByMonth.set(
        targetMonth,
        (manualOutflowsByMonth.get(targetMonth) ?? 0) + item.amount,
      );
    }
  }

  for (let i = 0; i < monthKeys.length; i++) {
    const month = monthKeys[i];
    if (!month) continue;
    const initialBalance = currentBalance;

    const automaticInflows = round2(autoInflowsByMonth.get(month) ?? 0);
    const manualInflows = round2(manualInflowsByMonth.get(month) ?? 0);
    const estimatedInflows = 0;
    const totalInflows = round2(
      automaticInflows + manualInflows + estimatedInflows,
    );

    const automaticOutflows = round2(autoOutflowsByMonth.get(month) ?? 0);
    const manualOutflows = round2(manualOutflowsByMonth.get(month) ?? 0);

    // Apply default fixed cost estimate for future months if configured
    let estimatedOutflows = i > 0 ? round2(params.defaultFixedCostEstimate) : 0;
    if (params.extraOutflow && params.extraOutflow.month === month) {
      estimatedOutflows = round2(
        estimatedOutflows + params.extraOutflow.amount,
      );
    }

    const totalOutflows = round2(
      automaticOutflows + manualOutflows + estimatedOutflows,
    );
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
      totalInflows,
      automaticOutflows,
      manualOutflows,
      estimatedOutflows,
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

  return {
    safeCapacity,
    moderateCapacity,
    theoreticalMaxCapacity,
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

  function categorize(catStr: string | undefined): keyof OutflowsByCategory {
    if (!catStr) return "other";
    const c = catStr.toUpperCase();
    if (c.includes("FORNECEDOR") || c.includes("SUPPLIER") || c.includes("MERCADORIA") || c.includes("ESTOQUE")) {
      return "suppliers";
    }
    if (c.includes("IMPOSTO") || c.includes("DAS") || c.includes("ICMS") || c.includes("TAX")) {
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
    const k = categorize(p.category);
    outflowsByCategory[k] += p.amount;
  }

  for (const p of manualPayables) {
    const k = categorize(p.category);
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
    message: `Capacidade de investimento segura atualmente: ${formatCurrencyBr(safeCapacity)}`,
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
