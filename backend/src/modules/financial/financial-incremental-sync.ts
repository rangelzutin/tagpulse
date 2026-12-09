import type { PrismaClient } from "@prisma/client";
import {
  TagPlusHttpError,
  type TagPlusClient,
  type TagPlusResponse,
} from "../../integrations/tagplus/tagplus-client.js";
import {
  parseTagPlusCivilDate,
  type RawTagPlusFinancialRecord,
} from "../../integrations/tagplus/financial/financial-record-normalizer.js";
import type { FinancialRecordRepository } from "./financial-record-repository.js";
import type { FinancialRecordWorker, WorkerProgress, WorkerSummary } from "./financial-record-worker.js";

export interface TagPlusFinancialListItem {
  id?: number | string | null;
  [key: string]: unknown;
}

export interface ListFetchWithPayloadsResult {
  sourceIds: string[];
  payloadsBySourceId: Map<string, RawTagPlusFinancialRecord>;
  listRequests: number;
  apiTimeMs: number;
  delayTimeMs: number;
}

export interface DiscoveryMetrics {
  recentListRequests: number;
  tailListRequests: number;
  listApiTimeMs: number;
  listDelayTimeMs: number;
  candidateDbTimeMs: number;
}

export interface IncrementalCandidateResult {
  sinceDate: string;
  lookbackDays?: number | undefined;
  recentCandidates: string[];
  tailCandidates?: string[] | undefined;
  openCandidates: string[];
  undatedCandidates: string[];
  additionalCandidates?: string[] | undefined;
  uniqueCandidates: string[];
  overlapDeduplicated: number;
  prefetchedPayloads?: Map<string, RawTagPlusFinancialRecord> | undefined;
  discoveryMetrics?: DiscoveryMetrics | undefined;
}

export interface IncrementalSyncPerformance {
  listRequests: number;
  recentListRequests: number;
  tailListRequests: number;
  detailRequests: number;
  prefetchedUsed: number;
  apiTimeMs: number;
  dbTimeMs: number;
  delayTimeMs: number;
}

export interface IncrementalSyncReport {
  sinceDate: string;
  lookbackDays?: number | undefined;
  dryRun: boolean;
  candidates: {
    recentCount: number;
    tailCount?: number | undefined;
    openCount: number;
    undatedCount: number;
    additionalCount?: number | undefined;
    uniqueCount: number;
    overlapDeduplicated: number;
  };
  candidateSourceIds?: string[] | undefined;
  prepResult?: {
    total: number;
    newlyCreated: number;
    refreshed: number;
  } | undefined;
  workerSummary?: WorkerSummary | undefined;
  performance?: IncrementalSyncPerformance | undefined;
  durationMs: number;
  averageDetailRateMs?: number | undefined;
}

export interface RunIncrementalSyncOptions {
  prisma: PrismaClient;
  repository: FinancialRecordRepository;
  worker: FinancialRecordWorker;
  getClient: () => TagPlusClient;
  connectionId: string;
  lookbackDays?: number | undefined;
  since?: string | undefined;
  dryRun?: boolean | undefined;
  limit?: number | undefined;
  rateLimitDelayMs?: number | undefined;
  pageDelayMs?: number | undefined;
  enableTailScan?: boolean | undefined;
  tailLookbackPages?: number | undefined;
  knownMaxSourceId?: number | undefined;
  additionalCandidateIds?: string[] | undefined;
  candidateSourceIds?: string[] | undefined;
  onCandidatesDiscovered?: ((candidates: IncrementalCandidateResult) => void) | undefined;
  onProgress?: ((progress: WorkerProgress) => void) | undefined;
  refreshToken?: (() => Promise<string | null>) | undefined;
  updateClientToken?: ((newToken: string) => void) | undefined;
  now?: Date | undefined;
}

export function parseTotalPagesHeader(
  paginationHeaders?: Record<string, string>,
): number | null {
  if (!paginationHeaders) return null;
  const raw = paginationHeaders["x-total-pages"];
  if (!raw) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function isCompleteFinancialListPayload(
  item: unknown,
): item is RawTagPlusFinancialRecord {
  if (!item || typeof item !== "object") return false;
  const rec = item as Record<string, unknown>;
  if (rec.id === undefined || rec.id === null) return false;
  if (parseTagPlusCivilDate(rec.data_vencimento) === null) return false;
  const hasType = rec.tipo !== undefined && rec.tipo !== null;
  const hasConfirmed = rec.confirmado !== undefined;
  const hasAmount =
    rec.valor_original !== undefined ||
    rec.valor_total !== undefined ||
    rec.valor_bruto !== undefined;
  return hasType && hasConfirmed && hasAmount;
}

export function resolveSinceDate(options?: {
  since?: string | undefined;
  lookbackDays?: number | undefined;
  now?: Date | undefined;
}): { sinceDate: string; lookbackDays?: number | undefined } {
  if (options?.since) {
    const trimmed = options.since.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw new Error(`Invalid --since date format: "${options.since}". Expected YYYY-MM-DD.`);
    }
    return { sinceDate: trimmed };
  }

  const lookbackDays = options?.lookbackDays ?? 30;
  if (lookbackDays < 0) {
    throw new Error(`Invalid lookbackDays: ${lookbackDays}. Must be non-negative.`);
  }

  const now = options?.now ?? new Date();
  const pastTime = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  const sinceDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(pastTime);

  return { sinceDate, lookbackDays };
}

export async function fetchRecentCandidatesWithPayloads(
  getClient: () => TagPlusClient,
  sinceDate: string,
  options?: {
    pageDelayMs?: number | undefined;
    refreshToken?: (() => Promise<string | null>) | undefined;
    updateClientToken?: ((newToken: string) => void) | undefined;
  },
): Promise<ListFetchWithPayloadsResult> {
  const pageDelayMs = options?.pageDelayMs ?? 300;
  const ids: string[] = [];
  const payloadsBySourceId = new Map<string, RawTagPlusFinancialRecord>();
  let page = 1;
  let listRequests = 0;
  let apiTimeMs = 0;
  let delayTimeMs = 0;

  while (true) {
    let client = getClient();
    let res: TagPlusResponse<TagPlusFinancialListItem[]>;
    const path = `/financeiros?since=${sinceDate}&page=${page}&per_page=100&fields=*`;

    try {
      const apiStart = performance.now();
      listRequests++;
      res = await client.get<TagPlusFinancialListItem[]>(path);
      apiTimeMs += performance.now() - apiStart;
    } catch (err: unknown) {
      if (err instanceof TagPlusHttpError && err.status === 401 && options?.refreshToken) {
        const newToken = await options.refreshToken();
        if (newToken && options.updateClientToken) {
          options.updateClientToken(newToken);
          client = getClient();
          const apiStart = performance.now();
          listRequests++;
          res = await client.get<TagPlusFinancialListItem[]>(path);
          apiTimeMs += performance.now() - apiStart;
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    const items = res.data;
    if (!Array.isArray(items)) {
      throw new Error(`Invalid TagPlus response at page ${page}: expected array, got ${typeof items}`);
    }

    // Stop condition: empty array [] OR x-total-pages reached (short pages without header do NOT terminate)
    if (items.length === 0) {
      break;
    }

    for (const item of items) {
      if (item && item.id != null) {
        const idStr = String(item.id).trim();
        if (idStr) {
          ids.push(idStr);
          if (isLiveTagPlusFinancialSourceId(idStr) && isCompleteFinancialListPayload(item)) {
            payloadsBySourceId.set(idStr, item);
          }
        }
      }
    }

    const totalPages = parseTotalPagesHeader(res.paginationHeaders);
    if (totalPages !== null && page >= totalPages) {
      break;
    }

    page++;
    if (pageDelayMs > 0) {
      const dStart = performance.now();
      await new Promise((resolve) => setTimeout(resolve, pageDelayMs));
      delayTimeMs += performance.now() - dStart;
    }
  }

  return {
    sourceIds: Array.from(new Set(ids)),
    payloadsBySourceId,
    listRequests,
    apiTimeMs: Math.round(apiTimeMs),
    delayTimeMs: Math.round(delayTimeMs),
  };
}

export async function fetchRecentSourceIds(
  getClient: () => TagPlusClient,
  sinceDate: string,
  options?: {
    pageDelayMs?: number | undefined;
    refreshToken?: (() => Promise<string | null>) | undefined;
    updateClientToken?: ((newToken: string) => void) | undefined;
  },
): Promise<string[]> {
  const result = await fetchRecentCandidatesWithPayloads(getClient, sinceDate, options);
  return result.sourceIds;
}

export function isLiveTagPlusFinancialSourceId(sourceId: string): boolean {
  const trimmed = String(sourceId ?? "").trim();
  if (!trimmed) return false;
  if (/^(HUSTLER_LEGACY|GLOBALLINK_LEGACY):/i.test(trimmed)) return false;
  return true;
}

export async function fetchOpenSourceIds(
  prisma: PrismaClient,
  connectionId: string,
): Promise<string[]> {
  const records = await prisma.financialRecord.findMany({
    where: {
      connectionId,
      sourceSystem: "TAGPLUS_CURRENT",
      sourcePresent: true,
      isConfirmed: false,
    },
    select: { sourceId: true, sourceSystem: true },
  });

  return records
    .filter((r: any) => !r.sourceSystem || r.sourceSystem === "TAGPLUS_CURRENT")
    .map((r) => r.sourceId)
    .filter(isLiveTagPlusFinancialSourceId);
}

export async function fetchUndatedConfirmedSourceIds(
  prisma: PrismaClient,
  connectionId: string,
): Promise<string[]> {
  const records = await prisma.financialRecord.findMany({
    where: {
      connectionId,
      sourceSystem: "TAGPLUS_CURRENT",
      sourcePresent: true,
      isConfirmed: true,
      confirmationDate: null,
    },
    select: { sourceId: true, sourceSystem: true },
  });

  return records
    .filter((r: any) => !r.sourceSystem || r.sourceSystem === "TAGPLUS_CURRENT")
    .map((r) => r.sourceId)
    .filter(isLiveTagPlusFinancialSourceId);
}

export async function getKnownMaxSourceId(
  prisma: PrismaClient,
  connectionId: string,
): Promise<number> {
  if (!prisma) return 0;
  try {
    let max = 0;

    if ((prisma as any).financialRecordSyncItem?.findMany) {
      const items = await (prisma as any).financialRecordSyncItem.findMany({
        where: {
          connectionId,
          NOT: { sourceId: { startsWith: "HUSTLER_LEGACY:" } },
        },
        select: { sourceId: true },
        orderBy: { createdAt: "desc" },
        take: 500,
      });
      if (Array.isArray(items)) {
        for (const item of items) {
          const sid = String(item.sourceId).trim();
          if (!isLiveTagPlusFinancialSourceId(sid)) continue;
          const num = Number.parseInt(sid, 10);
          if (!Number.isNaN(num) && num > max) max = num;
        }
      }
      return max;
    }

    return 0;
  } catch {
    return 0;
  }
}

export async function fetchCatalogTailWithPayloads(
  getClient: () => TagPlusClient,
  prisma: PrismaClient,
  connectionId: string,
  options?: {
    pageDelayMs?: number | undefined;
    refreshToken?: (() => Promise<string | null>) | undefined;
    updateClientToken?: ((newToken: string) => void) | undefined;
    tailLookbackPages?: number | undefined;
    knownMaxSourceId?: number | undefined;
    maxScanPages?: number | undefined;
  },
): Promise<ListFetchWithPayloadsResult> {
  const pageDelayMs = options?.pageDelayMs ?? 300;
  const tailLookbackPages = options?.tailLookbackPages ?? 3;
  const perPage = 100;

  let knownMaxId = options?.knownMaxSourceId ?? 0;
  if (knownMaxId <= 0 && prisma) {
    knownMaxId = await getKnownMaxSourceId(prisma, connectionId);
  }

  let knownCount = 0;
  if (prisma && (prisma as any).financialRecordSyncItem?.count) {
    try {
      knownCount = await (prisma as any).financialRecordSyncItem.count({
        where: {
          connectionId,
          NOT: { sourceId: { startsWith: "HUSTLER_LEGACY:" } },
        },
      });
    } catch {
      knownCount = 0;
    }
  }

  if (knownCount === 0 && knownMaxId === 0) {
    return {
      sourceIds: [],
      payloadsBySourceId: new Map(),
      listRequests: 0,
      apiTimeMs: 0,
      delayTimeMs: 0,
    };
  }

  let startPage = 1;
  if (knownCount > 0) {
    startPage = Math.max(1, Math.floor(knownCount / perPage) - tailLookbackPages);
  } else if (knownMaxId > 0) {
    startPage = Math.max(1, Math.floor(knownMaxId / perPage) - tailLookbackPages);
  }

  const ids: string[] = [];
  const payloadsBySourceId = new Map<string, RawTagPlusFinancialRecord>();
  let page = startPage;
  let steppedBack = false;
  let scannedPagesCount = 0;
  let listRequests = 0;
  let apiTimeMs = 0;
  let delayTimeMs = 0;
  const maxScanPages = options?.maxScanPages ?? 200;

  while (scannedPagesCount < maxScanPages) {
    let client = getClient();
    let res: TagPlusResponse<TagPlusFinancialListItem[]>;
    const path = `/financeiros?page=${page}&per_page=${perPage}&fields=*`;

    try {
      const apiStart = performance.now();
      listRequests++;
      res = await client.get<TagPlusFinancialListItem[]>(path);
      apiTimeMs += performance.now() - apiStart;
    } catch (err: unknown) {
      if (err instanceof TagPlusHttpError && err.status === 401 && options?.refreshToken) {
        const newToken = await options.refreshToken();
        if (newToken && options.updateClientToken) {
          options.updateClientToken(newToken);
          client = getClient();
          const apiStart = performance.now();
          listRequests++;
          res = await client.get<TagPlusFinancialListItem[]>(path);
          apiTimeMs += performance.now() - apiStart;
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    const items = res.data;
    if (!Array.isArray(items)) {
      throw new Error(
        `Invalid TagPlus response at page ${page}: expected array, got ${typeof items}`,
      );
    }

    const totalPages = parseTotalPagesHeader(res.paginationHeaders);

    if (items.length === 0) {
      if (page === startPage && startPage > 1) {
        if (totalPages !== null && totalPages < startPage) {
          startPage = Math.max(1, totalPages - tailLookbackPages);
        } else {
          startPage = Math.max(1, startPage - 5);
        }
        page = startPage;
        continue;
      }
      break;
    }

    if (knownMaxId > 0 && startPage > 1 && !steppedBack) {
      const firstItem = items[0];
      const firstId = firstItem && firstItem.id != null ? Number(firstItem.id) : null;
      if (firstId != null && !Number.isNaN(firstId) && firstId > knownMaxId) {
        startPage = Math.max(1, startPage - 5);
        page = startPage;
        continue;
      }
      steppedBack = true;
    }

    for (const item of items) {
      if (item && item.id != null) {
        const idStr = String(item.id).trim();
        if (idStr) {
          ids.push(idStr);
          if (isLiveTagPlusFinancialSourceId(idStr) && isCompleteFinancialListPayload(item)) {
            payloadsBySourceId.set(idStr, item);
          }
        }
      }
    }

    scannedPagesCount++;
    if (totalPages !== null && page >= totalPages) {
      break;
    }

    page++;
    if (pageDelayMs > 0 && scannedPagesCount < maxScanPages) {
      const dStart = performance.now();
      await new Promise((resolve) => setTimeout(resolve, pageDelayMs));
      delayTimeMs += performance.now() - dStart;
    }
  }

  return {
    sourceIds: Array.from(new Set(ids)),
    payloadsBySourceId,
    listRequests,
    apiTimeMs: Math.round(apiTimeMs),
    delayTimeMs: Math.round(delayTimeMs),
  };
}

export async function fetchCatalogTailSourceIds(
  getClient: () => TagPlusClient,
  prisma: PrismaClient,
  connectionId: string,
  options?: {
    pageDelayMs?: number | undefined;
    refreshToken?: (() => Promise<string | null>) | undefined;
    updateClientToken?: ((newToken: string) => void) | undefined;
    tailLookbackPages?: number | undefined;
    knownMaxSourceId?: number | undefined;
    maxScanPages?: number | undefined;
  },
): Promise<string[]> {
  const result = await fetchCatalogTailWithPayloads(getClient, prisma, connectionId, options);
  return result.sourceIds;
}

export async function collectIncrementalCandidates(options: {
  prisma: PrismaClient;
  getClient: () => TagPlusClient;
  connectionId: string;
  lookbackDays?: number | undefined;
  since?: string | undefined;
  now?: Date | undefined;
  pageDelayMs?: number | undefined;
  enableTailScan?: boolean | undefined;
  tailLookbackPages?: number | undefined;
  knownMaxSourceId?: number | undefined;
  additionalCandidateIds?: string[] | undefined;
  candidateSourceIds?: string[] | undefined;
  refreshToken?: (() => Promise<string | null>) | undefined;
  updateClientToken?: ((newToken: string) => void) | undefined;
}): Promise<IncrementalCandidateResult> {
  const { sinceDate, lookbackDays } = resolveSinceDate({
    since: options.since,
    lookbackDays: options.lookbackDays,
    now: options.now,
  });

  // Source A: RECENT (filtro por data_vencimento na API TagPlus com fields=*)
  const recentResult = await fetchRecentCandidatesWithPayloads(
    options.getClient,
    sinceDate,
    {
      pageDelayMs: options.pageDelayMs,
      refreshToken: options.refreshToken,
      updateClientToken: options.updateClientToken,
    },
  );
  const recentCandidates = recentResult.sourceIds;

  // Source B: CATALOG TAIL (novos lançamentos criados no TagPlus com qualquer vencimento, com fields=*)
  const enableTailScan = options.enableTailScan ?? true;
  const tailResult = enableTailScan
    ? await fetchCatalogTailWithPayloads(
        options.getClient,
        options.prisma,
        options.connectionId,
        {
          pageDelayMs: options.pageDelayMs,
          refreshToken: options.refreshToken,
          updateClientToken: options.updateClientToken,
          tailLookbackPages: options.tailLookbackPages,
          knownMaxSourceId: options.knownMaxSourceId,
        },
      )
    : {
        sourceIds: [] as string[],
        payloadsBySourceId: new Map<string, RawTagPlusFinancialRecord>(),
        listRequests: 0,
        apiTimeMs: 0,
        delayTimeMs: 0,
      };
  const tailCandidates = tailResult.sourceIds;

  const dbCandStart = performance.now();
  // Source C: OPEN RECONCILIATION
  const openCandidates = await fetchOpenSourceIds(options.prisma, options.connectionId);

  // Source D: UNDATED CONFIRMED
  const undatedCandidates = await fetchUndatedConfirmedSourceIds(
    options.prisma,
    options.connectionId,
  );
  const candidateDbTimeMs = Math.round(performance.now() - dbCandStart);

  // Source E: ADDITIONAL CANDIDATES (backfill controlado / IDs explícitos)
  const explicitIds = [
    ...(options.additionalCandidateIds ?? []),
    ...(options.candidateSourceIds ?? []),
  ];
  const additionalCandidates = Array.from(
    new Set(explicitIds.map((id) => String(id).trim())),
  ).filter(isLiveTagPlusFinancialSourceId);

  // Deduplicated payload map across recent & tail listings (by sourceId)
  const prefetchedPayloads = new Map<string, RawTagPlusFinancialRecord>();
  for (const [sourceId, payload] of recentResult.payloadsBySourceId) {
    if (isLiveTagPlusFinancialSourceId(sourceId)) {
      prefetchedPayloads.set(sourceId, payload);
    }
  }
  for (const [sourceId, payload] of tailResult.payloadsBySourceId) {
    if (isLiveTagPlusFinancialSourceId(sourceId)) {
      prefetchedPayloads.set(sourceId, payload);
    }
  }

  // Deduplicated UNION (priority order: recent -> open -> tail -> undated -> additional)
  const candidateSet = new Set<string>();
  for (const id of recentCandidates) {
    if (isLiveTagPlusFinancialSourceId(id)) candidateSet.add(id);
  }
  for (const id of openCandidates) {
    if (isLiveTagPlusFinancialSourceId(id)) candidateSet.add(id);
  }
  for (const id of tailCandidates) {
    if (isLiveTagPlusFinancialSourceId(id)) candidateSet.add(id);
  }
  for (const id of undatedCandidates) {
    if (isLiveTagPlusFinancialSourceId(id)) candidateSet.add(id);
  }
  for (const id of additionalCandidates) {
    if (isLiveTagPlusFinancialSourceId(id)) candidateSet.add(id);
  }

  const uniqueCandidates = Array.from(candidateSet);
  const totalCandidateEntries =
    recentCandidates.length +
    tailCandidates.length +
    openCandidates.length +
    undatedCandidates.length +
    additionalCandidates.length;
  const overlapDeduplicated = totalCandidateEntries - uniqueCandidates.length;

  return {
    sinceDate,
    lookbackDays,
    recentCandidates,
    tailCandidates,
    openCandidates,
    undatedCandidates,
    additionalCandidates,
    uniqueCandidates,
    overlapDeduplicated,
    prefetchedPayloads,
    discoveryMetrics: {
      recentListRequests: recentResult.listRequests,
      tailListRequests: tailResult.listRequests,
      listApiTimeMs: recentResult.apiTimeMs + tailResult.apiTimeMs,
      listDelayTimeMs: recentResult.delayTimeMs + tailResult.delayTimeMs,
      candidateDbTimeMs,
    },
  };
}

export async function runIncrementalSync(
  options: RunIncrementalSyncOptions,
): Promise<IncrementalSyncReport> {
  const startTime = performance.now();
  const dryRun = options.dryRun ?? false;

  // 1. Discover and deduplicate candidates across all vectors
  const candidates = await collectIncrementalCandidates({
    prisma: options.prisma,
    getClient: options.getClient,
    connectionId: options.connectionId,
    lookbackDays: options.lookbackDays,
    since: options.since,
    now: options.now,
    pageDelayMs: options.pageDelayMs,
    enableTailScan: options.enableTailScan,
    tailLookbackPages: options.tailLookbackPages,
    knownMaxSourceId: options.knownMaxSourceId,
    additionalCandidateIds: options.additionalCandidateIds,
    candidateSourceIds: options.candidateSourceIds,
    refreshToken: options.refreshToken,
    updateClientToken: options.updateClientToken,
  });

  options.onCandidatesDiscovered?.(candidates);

  if (dryRun) {
    const durationMs = Math.round(performance.now() - startTime);
    return {
      sinceDate: candidates.sinceDate,
      lookbackDays: candidates.lookbackDays,
      dryRun: true,
      candidates: {
        recentCount: candidates.recentCandidates.length,
        tailCount: candidates.tailCandidates?.length ?? 0,
        openCount: candidates.openCandidates.length,
        undatedCount: candidates.undatedCandidates.length,
        additionalCount: candidates.additionalCandidates?.length ?? 0,
        uniqueCount: candidates.uniqueCandidates.length,
        overlapDeduplicated: candidates.overlapDeduplicated,
      },
      candidateSourceIds: candidates.uniqueCandidates,
      durationMs,
    };
  }

  // 2. Prepare / refresh sync items for candidate IDs
  const prepStart = performance.now();
  const prepResult = await options.repository.prepareIncrementalCandidates(
    options.connectionId,
    candidates.uniqueCandidates,
  );
  const prepDbTimeMs = Math.round(performance.now() - prepStart);

  // 3. Process candidates through worker (using prefetched full payloads when available)
  const workerSummary = await options.worker.processQueue(options.connectionId, {
    candidateSourceIds: candidates.uniqueCandidates,
    prefetchedPayloads: candidates.prefetchedPayloads,
    limit: options.limit,
    rateLimitDelayMs: options.rateLimitDelayMs,
    onProgress: options.onProgress,
  });

  const durationMs = Math.round(performance.now() - startTime);
  const averageDetailRateMs =
    workerSummary.processed > 0
      ? Math.round(workerSummary.elapsedMs / workerSummary.processed)
      : undefined;

  const dm = candidates.discoveryMetrics;
  const performanceMetrics: IncrementalSyncPerformance = {
    listRequests: (dm?.recentListRequests ?? 0) + (dm?.tailListRequests ?? 0),
    recentListRequests: dm?.recentListRequests ?? 0,
    tailListRequests: dm?.tailListRequests ?? 0,
    detailRequests: workerSummary.detailRequests ?? 0,
    prefetchedUsed: workerSummary.prefetchedUsed ?? 0,
    apiTimeMs: (dm?.listApiTimeMs ?? 0) + (workerSummary.apiTimeMs ?? 0),
    dbTimeMs: (dm?.candidateDbTimeMs ?? 0) + prepDbTimeMs + (workerSummary.dbTimeMs ?? 0),
    delayTimeMs: (dm?.listDelayTimeMs ?? 0) + (workerSummary.delayTimeMs ?? 0),
  };

  return {
    sinceDate: candidates.sinceDate,
    lookbackDays: candidates.lookbackDays,
    dryRun: false,
    candidates: {
      recentCount: candidates.recentCandidates.length,
      tailCount: candidates.tailCandidates?.length ?? 0,
      openCount: candidates.openCandidates.length,
      undatedCount: candidates.undatedCandidates.length,
      additionalCount: candidates.additionalCandidates?.length ?? 0,
      uniqueCount: candidates.uniqueCandidates.length,
      overlapDeduplicated: candidates.overlapDeduplicated,
    },
    candidateSourceIds: candidates.uniqueCandidates,
    prepResult,
    workerSummary,
    performance: performanceMetrics,
    durationMs,
    averageDetailRateMs,
  };
}
