import type { PrismaClient } from "@prisma/client";
import {
  TagPlusHttpError,
  type TagPlusClient,
} from "../../integrations/tagplus/tagplus-client.js";
import {
  normalizeTagPlusFinancialRecord,
  type NormalizedFinancialRecord,
  type RawTagPlusFinancialRecord,
} from "../../integrations/tagplus/financial/financial-record-normalizer.js";
import type { FinancialRecordRepository } from "./financial-record-repository.js";

export interface WorkerProgress {
  processed: number;
  completed: number;
  failed: number;
  notFound: number;
  lastSourceId: string;
  action: "COMPLETED" | "FAILED" | "NOT_FOUND";
  recordAction?: "inserted" | "updated" | "unchanged" | undefined;
}

export interface WorkerOptions {
  limit?: number | undefined;
  specificSourceId?: string | undefined;
  candidateSourceIds?: string[] | undefined;
  prefetchedPayloads?: ReadonlyMap<string, RawTagPlusFinancialRecord> | undefined;
  rateLimitDelayMs?: number | undefined; // default 2150ms (~28 req/min) for residual detail requests
  maxRetries?: number | undefined; // default 3 for 5xx/network
  staleMinutes?: number | undefined; // default 15
  onProgress?: ((progress: WorkerProgress) => void) | undefined;
}

export interface WorkerSummary {
  processed: number;
  completed: number;
  failed: number;
  notFound: number;
  elapsedMs: number;
  inserted: number;
  updated: number;
  unchanged: number;
  prefetchedUsed?: number | undefined;
  detailRequests?: number | undefined;
  apiTimeMs?: number | undefined;
  dbTimeMs?: number | undefined;
  delayTimeMs?: number | undefined;
}

export interface FinancialRecordWorkerDeps {
  prisma: PrismaClient;
  repository: FinancialRecordRepository;
  getClient: () => TagPlusClient;
  updateClientToken?: ((newToken: string) => void) | undefined;
  refreshToken?: (() => Promise<string | null>) | undefined;
}

export interface FinancialRecordWorker {
  processQueue(connectionId: string, options?: WorkerOptions | undefined): Promise<WorkerSummary>;
}

const PREFETCH_BATCH_SIZE = 50;

function isLegacySourceId(sourceId: string): boolean {
  return /^(HUSTLER_LEGACY|GLOBALLINK_LEGACY):/i.test(String(sourceId ?? "").trim());
}

export function createFinancialRecordWorker(
  deps: FinancialRecordWorkerDeps,
): FinancialRecordWorker {
  const { prisma, repository } = deps;

  return {
    async processQueue(
      connectionId: string,
      options: WorkerOptions = {},
    ): Promise<WorkerSummary> {
      const startTime = performance.now();
      const limit = options.limit ?? Number.POSITIVE_INFINITY;
      const rateLimitDelayMs = options.rateLimitDelayMs ?? 2150;
      const maxRetries = options.maxRetries ?? 3;
      const staleMinutes = options.staleMinutes ?? 15;
      const prefetchedPayloads = options.prefetchedPayloads;

      let processed = 0;
      let completed = 0;
      let failed = 0;
      let notFound = 0;
      let inserted = 0;
      let updated = 0;
      let unchanged = 0;
      let prefetchedUsed = 0;
      let detailRequests = 0;
      let apiTimeMs = 0;
      let dbTimeMs = 0;
      let delayTimeMs = 0;
      let lastDetailHttpAt: number | null = null;

      // Reclaim stale PROCESSING items ONCE before the batch/loop instead of per item
      if (repository.reclaimStaleItems) {
        const reclaimStart = performance.now();
        await repository.reclaimStaleItems(connectionId, { staleMinutes });
        dbTimeMs += performance.now() - reclaimStart;
      }

      const sleepMeasured = async (ms: number): Promise<void> => {
        if (ms <= 0) return;
        const dStart = performance.now();
        await new Promise((resolve) => setTimeout(resolve, ms));
        delayTimeMs += performance.now() - dStart;
      };

      const enforceDetailRateLimit = async (): Promise<void> => {
        if (lastDetailHttpAt !== null && rateLimitDelayMs > 0) {
          const elapsedSinceLast = performance.now() - lastDetailHttpAt;
          const waitMs = rateLimitDelayMs - elapsedSinceLast;
          if (waitMs > 0) {
            await sleepMeasured(waitMs);
          }
        }
      };

      const tryNormalizePrefetched = (
        sourceId: string,
      ): NormalizedFinancialRecord | null => {
        const raw = prefetchedPayloads?.get(sourceId);
        if (!raw) return null;
        try {
          return normalizeTagPlusFinancialRecord(raw);
        } catch {
          return null;
        }
      };

      const persistSinglePrefetched = async (
        sourceId: string,
        normalized: NormalizedFinancialRecord,
      ): Promise<void> => {
        const now = new Date();
        let saveResult: { action: "inserted" | "updated" | "unchanged"; id: string } | undefined;
        const dbStart = performance.now();
        await prisma.$transaction(async (tx) => {
          saveResult = await repository.saveFinancialRecordWithTx(tx, connectionId, normalized, now);
          await repository.markItemCompletedWithTx(tx, connectionId, sourceId, now);
        });
        dbTimeMs += performance.now() - dbStart;

        if (saveResult?.action === "inserted") inserted++;
        else if (saveResult?.action === "updated") updated++;
        else if (saveResult?.action === "unchanged") unchanged++;

        prefetchedUsed++;
        completed++;
        processed++;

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
      };

      const processSingleDetailHttp = async (sourceId: string): Promise<void> => {
        let attempt = 0;
        let success = false;
        let item429Retries = 0;
        const max429Retries = 3;

        while (!success && attempt <= maxRetries) {
          try {
            await enforceDetailRateLimit();
            const client = deps.getClient();
            const apiStart = performance.now();
            lastDetailHttpAt = apiStart;
            detailRequests++;
            const response = await client.get(`/financeiros/${sourceId}`);
            apiTimeMs += performance.now() - apiStart;

            // Normalize payload
            const normalized = normalizeTagPlusFinancialRecord(response.data);

            // Persist record & checkpoint in a short, atomic Prisma transaction
            const now = new Date();
            let saveResult: { action: "inserted" | "updated" | "unchanged"; id: string } | undefined;
            const dbStart = performance.now();
            await prisma.$transaction(async (tx) => {
              saveResult = await repository.saveFinancialRecordWithTx(tx, connectionId, normalized, now);
              await repository.markItemCompletedWithTx(tx, connectionId, sourceId, now);
            });
            dbTimeMs += performance.now() - dbStart;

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
            // Check HTTP 401 (token expiration)
            if (error instanceof TagPlusHttpError && error.status === 401 && deps.refreshToken) {
              try {
                const newToken = await deps.refreshToken();
                if (newToken && deps.updateClientToken) {
                  deps.updateClientToken(newToken);
                  // Retry once immediately with new token
                  lastDetailHttpAt = null;
                  continue;
                }
              } catch (refreshErr: unknown) {
                const refreshMsg = refreshErr instanceof Error ? refreshErr.message : "Unknown error";
                const dbStart = performance.now();
                await repository.markItemFailed(
                  connectionId,
                  sourceId,
                  `OAuth token refresh failed: ${refreshMsg}`,
                  401,
                );
                dbTimeMs += performance.now() - dbStart;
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
                let waitMs = 30_000 * Math.pow(2, item429Retries - 1); // 30s, 60s, 120s
                const retryAfterHeader = error.headers?.get("retry-after");
                if (retryAfterHeader) {
                  const parsedSeconds = Number.parseInt(retryAfterHeader, 10);
                  if (!Number.isNaN(parsedSeconds) && parsedSeconds > 0) {
                    waitMs = parsedSeconds * 1000;
                  }
                }
                await sleepMeasured(waitMs);
                lastDetailHttpAt = null;
                continue;
              }
            }

            // Check HTTP 404 (not found)
            if (error instanceof TagPlusHttpError && error.status === 404) {
              const dbStart = performance.now();
              await repository.markItemNotFound(connectionId, sourceId, 404);
              dbTimeMs += performance.now() - dbStart;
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

            // 5xx / timeout / network retry
            attempt++;
            if (attempt <= maxRetries) {
              const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 10_000);
              await sleepMeasured(backoffMs);
              lastDetailHttpAt = null;
            } else {
              const status = error instanceof TagPlusHttpError ? error.status : undefined;
              const errorMsg = error instanceof Error ? error.message : "Unknown error";
              const dbStart = performance.now();
              await repository.markItemFailed(connectionId, sourceId, errorMsg, status);
              dbTimeMs += performance.now() - dbStart;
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
      };

      const candidateQueue = options.candidateSourceIds
        ? options.candidateSourceIds.filter((id) => !isLegacySourceId(id))
        : null;
      let candidateIndex = 0;

      while (processed < limit) {
        if (candidateQueue) {
          if (candidateIndex >= candidateQueue.length) {
            break;
          }

          // Fast path: batch contiguous candidates that already have complete list payloads
          const firstCandidateId = candidateQueue[candidateIndex] as string;
          const firstNormalized = tryNormalizePrefetched(firstCandidateId);

          if (firstNormalized) {
            const maxBatch = Math.min(PREFETCH_BATCH_SIZE, limit - processed);
            const normalizedBatch: NormalizedFinancialRecord[] = [firstNormalized];
            candidateIndex++;

            while (
              normalizedBatch.length < maxBatch &&
              candidateIndex < candidateQueue.length
            ) {
              const nextId = candidateQueue[candidateIndex] as string;
              const nextNorm = tryNormalizePrefetched(nextId);
              if (!nextNorm) break;
              normalizedBatch.push(nextNorm);
              candidateIndex++;
            }

            if (repository.persistPrefetchedBatch) {
              const dbStart = performance.now();
              const batchResult = await repository.persistPrefetchedBatch(
                connectionId,
                normalizedBatch,
                new Date(),
              );
              dbTimeMs += performance.now() - dbStart;

              for (const itemResult of batchResult.results) {
                if (itemResult.action === "inserted") inserted++;
                else if (itemResult.action === "updated") updated++;
                else if (itemResult.action === "unchanged") unchanged++;

                prefetchedUsed++;
                completed++;
                processed++;

                if (options.onProgress) {
                  options.onProgress({
                    processed,
                    completed,
                    failed,
                    notFound,
                    lastSourceId: itemResult.sourceId,
                    action: "COMPLETED",
                    recordAction: itemResult.action,
                  });
                }
              }
            } else {
              // Fallback for partial mock repositories without persistPrefetchedBatch
              for (const normalized of normalizedBatch) {
                if (processed >= limit) break;
                const claimStart = performance.now();
                const claimed = await repository.claimNextPendingItem(connectionId, {
                  specificSourceId: normalized.sourceId,
                  staleMinutes,
                  skipReclaim: true,
                });
                dbTimeMs += performance.now() - claimStart;
                if (!claimed) continue;
                await persistSinglePrefetched(claimed.sourceId, normalized);
              }
            }
            continue;
          }

          // Residual candidate without complete prefetched payload -> detail HTTP path
          const nextCandidateId = candidateQueue[candidateIndex++];
          const claimStart = performance.now();
          const item = await repository.claimNextPendingItem(connectionId, {
            specificSourceId: nextCandidateId,
            staleMinutes,
            skipReclaim: true,
          });
          dbTimeMs += performance.now() - claimStart;

          if (!item) {
            continue;
          }

          if (isLegacySourceId(item.sourceId)) {
            continue;
          }

          await processSingleDetailHttp(item.sourceId);
        } else {
          if (options.specificSourceId && isLegacySourceId(options.specificSourceId)) {
            break;
          }

          const claimStart = performance.now();
          const item = await repository.claimNextPendingItem(connectionId, {
            specificSourceId: options.specificSourceId,
            staleMinutes,
            skipReclaim: true,
          });
          dbTimeMs += performance.now() - claimStart;

          if (!item) {
            break;
          }

          if (isLegacySourceId(item.sourceId)) {
            if (options.specificSourceId) break;
            continue;
          }

          const prefetchedNorm = tryNormalizePrefetched(item.sourceId);
          if (prefetchedNorm) {
            await persistSinglePrefetched(item.sourceId, prefetchedNorm);
          } else {
            await processSingleDetailHttp(item.sourceId);
          }

          if (options.specificSourceId) {
            break;
          }
        }
      }

      const elapsedMs = Math.round(performance.now() - startTime);

      return {
        processed,
        completed,
        failed,
        notFound,
        elapsedMs,
        inserted,
        updated,
        unchanged,
        prefetchedUsed,
        detailRequests,
        apiTimeMs: Math.round(apiTimeMs),
        dbTimeMs: Math.round(dbTimeMs),
        delayTimeMs: Math.round(delayTimeMs),
      };
    },
  };
}
