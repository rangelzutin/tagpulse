import type { PrismaClient } from "@prisma/client";
import {
  TagPlusHttpError,
  type TagPlusClient,
} from "../../integrations/tagplus/tagplus-client.js";
import { normalizeTagPlusStockAdjustment } from "../../integrations/tagplus/stock-adjustments/stock-adjustment-normalizer.js";
import { normalizeTagPlusFinancialRecord } from "../../integrations/tagplus/financial/financial-record-normalizer.js";
import type { FinancialRecordRepository } from "../financial/financial-record-repository.js";
import type { StockAdjustmentRepository } from "./stock-adjustment-repository.js";

export interface StockAdjustmentWorkerProgress {
  processed: number;
  completed: number;
  failed: number;
  notFound: number;
  lastSourceId: string;
  action: "COMPLETED" | "FAILED" | "NOT_FOUND";
  recordAction?: "inserted" | "updated" | "unchanged" | undefined;
}

export interface StockAdjustmentWorkerOptions {
  limit?: number | undefined;
  specificSourceId?: string | undefined;
  candidateSourceIds?: string[] | undefined;
  rateLimitDelayMs?: number | undefined; // default 1200ms
  maxRetries?: number | undefined; // default 3 for 5xx/network
  staleMinutes?: number | undefined; // default 15
  onProgress?: ((progress: StockAdjustmentWorkerProgress) => void) | undefined;
}

export interface StockAdjustmentWorkerSummary {
  processed: number;
  completed: number;
  failed: number;
  notFound: number;
  elapsedMs: number;
  inserted: number;
  updated: number;
  unchanged: number;
  jitResolvedCount: number;
  detailRequests?: number | undefined;
  apiTimeMs?: number | undefined;
  dbTimeMs?: number | undefined;
  delayTimeMs?: number | undefined;
}

export interface StockAdjustmentWorkerDeps {
  prisma: PrismaClient;
  repository: StockAdjustmentRepository;
  getClient: () => TagPlusClient;
  updateClientToken?: ((newToken: string) => void) | undefined;
  refreshToken?: (() => Promise<string | null>) | undefined;
  financialRecordRepository?: FinancialRecordRepository | undefined;
  resolveMissingFinancialRecord?: ((
    connectionId: string,
    sourceId: string,
  ) => Promise<{ id: string } | null>) | undefined;
}

export interface StockAdjustmentWorker {
  processQueue(
    connectionId: string,
    options?: StockAdjustmentWorkerOptions | undefined,
  ): Promise<StockAdjustmentWorkerSummary>;
}

export function createStockAdjustmentWorker(
  deps: StockAdjustmentWorkerDeps,
): StockAdjustmentWorker {
  const { prisma, repository } = deps;

  return {
    async processQueue(
      connectionId: string,
      options: StockAdjustmentWorkerOptions = {},
    ): Promise<StockAdjustmentWorkerSummary> {
      const startTime = performance.now();
      const limit = options.limit ?? Number.POSITIVE_INFINITY;
      const rateLimitDelayMs = options.rateLimitDelayMs ?? 1200;
      const maxRetries = options.maxRetries ?? 3;
      const staleMinutes = options.staleMinutes ?? 15;

      let processed = 0;
      let completed = 0;
      let failed = 0;
      let notFound = 0;
      let inserted = 0;
      let updated = 0;
      let unchanged = 0;
      let jitResolvedCount = 0;
      let detailRequests = 0;
      let apiTimeMs = 0;
      let dbTimeMs = 0;
      let delayTimeMs = 0;

      const candidateQueue = options.candidateSourceIds
        ? [...options.candidateSourceIds]
        : null;
      let candidateIndex = 0;

      while (processed < limit) {
        let item: { sourceId: string; attemptCount: number } | null = null;

        if (candidateQueue) {
          if (candidateIndex >= candidateQueue.length) {
            break;
          }
          const nextCandidateId = candidateQueue[candidateIndex++];
          item = await repository.claimNextPendingItem(connectionId, {
            specificSourceId: nextCandidateId,
            staleMinutes,
          });
        } else {
          item = await repository.claimNextPendingItem(connectionId, {
            specificSourceId: options.specificSourceId,
            staleMinutes,
          });
        }

        if (!item) {
          if (candidateQueue) {
            continue;
          }
          break;
        }

        const { sourceId } = item;
        let attempt = 0;
        let success = false;
        let item429Retries = 0;
        const max429Retries = 3;

        while (!success && attempt <= maxRetries) {
          try {
            const client = deps.getClient();
            const apiStart = performance.now();
            detailRequests++;
            const response = await client.get(`/ajustes_estoque/${sourceId}`);
            apiTimeMs += performance.now() - apiStart;

            const normalized = normalizeTagPlusStockAdjustment(response.data as Record<string, unknown>);

            const now = new Date();

            // Auto-resolução JIT de FinancialRecords ausentes referenciados por vínculos
            if (
              normalized.financialLinks.length > 0 &&
              (deps.resolveMissingFinancialRecord || deps.financialRecordRepository)
            ) {
              for (const link of normalized.financialLinks) {
                const dbFindStart = performance.now();
                const existingFr = await prisma.financialRecord.findUnique({
                  where: {
                    connectionId_sourceId: {
                      connectionId,
                      sourceId: link.financialRecordSourceId,
                    },
                  },
                  select: { id: true },
                });
                dbTimeMs += performance.now() - dbFindStart;

                if (!existingFr) {
                  let resolvedId: string | null = null;
                  if (deps.resolveMissingFinancialRecord) {
                    const res = await deps.resolveMissingFinancialRecord(
                      connectionId,
                      link.financialRecordSourceId,
                    );
                    resolvedId = res?.id ?? null;
                  } else if (deps.financialRecordRepository) {
                    const jitApiStart = performance.now();
                    detailRequests++;
                    const frRes = await client.get(`/financeiros/${link.financialRecordSourceId}`);
                    apiTimeMs += performance.now() - jitApiStart;
                    if (!frRes?.data) {
                      throw new Error(
                        `JIT_RESOLUTION_NOT_FOUND: Lançamento financeiro ${link.financialRecordSourceId} não encontrado no TagPlus`,
                      );
                    }
                    const normalizedFr = normalizeTagPlusFinancialRecord(
                      frRes.data as Record<string, unknown>,
                    );
                    const jitDbStart = performance.now();
                    const savedFr = await deps.financialRecordRepository.saveFinancialRecord(
                      connectionId,
                      normalizedFr,
                      now,
                    );
                    dbTimeMs += performance.now() - jitDbStart;
                    resolvedId = savedFr.id;
                  }

                  if (!resolvedId) {
                    throw new Error(
                      `JIT_RESOLUTION_FAILED: Lançamento financeiro ${link.financialRecordSourceId} referenciado pelo Ajuste ${sourceId} não pôde ser resolvido`,
                    );
                  }
                  jitResolvedCount++;
                }
              }
            }

            let saveResult: { action: "inserted" | "updated" | "unchanged"; id: string } | undefined;
            const dbSaveStart = performance.now();
            await prisma.$transaction(async (tx) => {
              saveResult = await repository.saveStockAdjustmentWithTx(tx, connectionId, normalized, now);
              await repository.markItemCompletedWithTx(tx, connectionId, sourceId, now);
            });
            dbTimeMs += performance.now() - dbSaveStart;

            // Validação estrita: se resolução JIT estiver ativa, nenhum vínculo ativo pode ter financialRecordId nulo
            if (deps.resolveMissingFinancialRecord || deps.financialRecordRepository) {
              const brokenLinks = await prisma.stockAdjustmentFinancialLink.count({
                where: {
                  stockAdjustmentId: saveResult!.id,
                  sourcePresent: true,
                  financialRecordId: null,
                },
              });
              if (brokenLinks > 0) {
                throw new Error(
                  `INCONSISTENT_FINANCIAL_LINK: Ajuste ${sourceId} possui ${brokenLinks} vínculo(s) com financialRecordId nulo`,
                );
              }
            }

            if (saveResult?.action === "inserted") inserted++;
            else if (saveResult?.action === "updated") updated++;
            else if (saveResult?.action === "unchanged") unchanged++;

            completed++;
            processed++;
            success = true;

            if (options.onProgress) {
              options.onProgress({
                processed,
                completed,
                failed,
                notFound,
                lastSourceId: sourceId,
                action: "COMPLETED",
                recordAction: saveResult?.action,
              });
            }
          } catch (error: unknown) {
            // Check HTTP 401 (token refresh)
            if (error instanceof TagPlusHttpError && error.status === 401 && deps.refreshToken) {
              try {
                const newToken = await deps.refreshToken();
                if (newToken && deps.updateClientToken) {
                  deps.updateClientToken(newToken);
                  continue;
                }
              } catch (refreshErr: unknown) {
                const refreshMsg = refreshErr instanceof Error ? refreshErr.message : "Unknown error";
                await repository.markItemFailed(
                  connectionId,
                  sourceId,
                  `OAuth token refresh failed: ${refreshMsg}`,
                  401,
                );
                failed++;
                processed++;
                if (options.onProgress) {
                  options.onProgress({
                    processed,
                    completed,
                    failed,
                    notFound,
                    lastSourceId: sourceId,
                    action: "FAILED",
                  });
                }
                break;
              }
            }

            // Check HTTP 429 (rate limit)
            if (error instanceof TagPlusHttpError && error.status === 429) {
              item429Retries++;
              if (item429Retries <= max429Retries) {
                let waitMs = 30_000 * Math.pow(2, item429Retries - 1);
                const retryAfterHeader = error.headers?.get("retry-after");
                if (retryAfterHeader) {
                  const parsedSeconds = Number.parseInt(retryAfterHeader, 10);
                  if (!Number.isNaN(parsedSeconds) && parsedSeconds >= 0) {
                    waitMs = parsedSeconds * 1000;
                  }
                }
                await new Promise((resolve) => setTimeout(resolve, waitMs));
                continue;
              }
            }

            // Check HTTP 404 (not found)
            if (error instanceof TagPlusHttpError && error.status === 404) {
              await repository.markItemNotFound(connectionId, sourceId);
              notFound++;
              processed++;
              if (options.onProgress) {
                options.onProgress({
                  processed,
                  completed,
                  failed,
                  notFound,
                  lastSourceId: sourceId,
                  action: "NOT_FOUND",
                });
              }
              break;
            }

            // 5xx / Network / other retryable errors
            attempt++;
            if (attempt <= maxRetries) {
              const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 10_000);
              await new Promise((resolve) => setTimeout(resolve, backoffMs));
            } else {
              const errMsg = error instanceof Error ? error.message : "Unknown error";
              const httpStatus = error instanceof TagPlusHttpError ? error.status : undefined;
              await repository.markItemFailed(connectionId, sourceId, errMsg, httpStatus);
              failed++;
              processed++;
              if (options.onProgress) {
                options.onProgress({
                  processed,
                  completed,
                  failed,
                  notFound,
                  lastSourceId: sourceId,
                  action: "FAILED",
                });
              }
            }
          }
        }

        // If specific sourceId was requested, stop after this single item
        if (options.specificSourceId) {
          break;
        }

        // Inter-request rate limit delay (skip trailing delay after final candidate)
        const hasMoreCandidates = !candidateQueue || candidateIndex < candidateQueue.length;
        if (processed < limit && hasMoreCandidates && rateLimitDelayMs > 0) {
          const dStart = performance.now();
          await new Promise((resolve) => setTimeout(resolve, rateLimitDelayMs));
          delayTimeMs += performance.now() - dStart;
        }
      }

      return {
        processed,
        completed,
        failed,
        notFound,
        elapsedMs: Math.round(performance.now() - startTime),
        inserted,
        updated,
        unchanged,
        jitResolvedCount,
        detailRequests,
        apiTimeMs: Math.round(apiTimeMs),
        dbTimeMs: Math.round(dbTimeMs),
        delayTimeMs: Math.round(delayTimeMs),
      };
    },
  };
}
