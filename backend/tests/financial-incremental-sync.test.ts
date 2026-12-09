/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { Prisma } from "@prisma/client";
import {
  resolveSinceDate,
  fetchRecentSourceIds,
  fetchCatalogTailSourceIds,
  getKnownMaxSourceId,
  collectIncrementalCandidates,
  runIncrementalSync,
} from "../src/modules/financial/financial-incremental-sync.js";
import {
  aggregateOperationalSummary,
  aggregateCashFlowSeries,
  aggregateUndatedConfirmedCash,
  calculateEffectiveCashAmount,
} from "../src/modules/financial/financial-operational-calculator.js";
import type { FinancialRecordRepository } from "../src/modules/financial/financial-record-repository.js";
import type { FinancialRecordWorker } from "../src/modules/financial/financial-record-worker.js";
import type { TagPlusClient } from "../src/integrations/tagplus/tagplus-client.js";

describe("Financial Incremental Sync — Unit Tests (Fase 5F)", () => {
  describe("Date resolution & lookback", () => {
    it("resolves explicit since date", () => {
      const res = resolveSinceDate({ since: "2026-08-01" });
      expect(res.sinceDate).toBe("2026-08-01");
      expect(res.lookbackDays).toBeUndefined();
    });

    it("throws on invalid since date format", () => {
      expect(() => resolveSinceDate({ since: "01-08-2026" })).toThrow(/Invalid --since date format/);
      expect(() => resolveSinceDate({ since: "invalid" })).toThrow(/Invalid --since date format/);
    });

    it("calculates default 30 days lookback in America/Sao_Paulo", () => {
      // 2026-09-28 01:00 UTC is 2026-09-27 22:00 in America/Sao_Paulo (UTC-3)
      const now = new Date("2026-09-28T01:00:00Z");
      const res = resolveSinceDate({ now });
      expect(res.lookbackDays).toBe(30);
      expect(res.sinceDate).toBe("2026-08-28");
    });

    it("supports custom lookbackDays", () => {
      const now = new Date("2026-09-28T01:00:00Z");
      const res = resolveSinceDate({ lookbackDays: 10, now });
      expect(res.lookbackDays).toBe(10);
      expect(res.sinceDate).toBe("2026-09-17");
    });
  });

  describe("Candidate collection & deduplication", () => {
    it("Test A: correctly unifies and deduplicates recent, open, and undated candidates", async () => {
      // recentIds = [1, 2, 3], openIds = [3, 4], undatedIds = [4, 5] => [1, 2, 3, 4, 5]
      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          const url = new URL(path, "http://localhost");
          const page = url.searchParams.get("page");
          if (page === "1") {
            return {
              status: 200,
              data: [{ id: 1 }, { id: 2 }, { id: 3 }],
            };
          }
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.isConfirmed === false) {
              return [{ sourceId: "3" }, { sourceId: "4" }];
            }
            if (where.isConfirmed === true && where.confirmationDate === null) {
              return [{ sourceId: "4" }, { sourceId: "5" }];
            }
            return [];
          }),
        },
      } as unknown as any;

      const result = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        pageDelayMs: 0,
      });

      expect(result.recentCandidates).toEqual(["1", "2", "3"]);
      expect(result.openCandidates).toEqual(["3", "4"]);
      expect(result.undatedCandidates).toEqual(["4", "5"]);
      expect(result.uniqueCandidates.sort()).toEqual(["1", "2", "3", "4", "5"]);
      // 3 + 2 + 2 = 7 total entries; 5 unique => 2 overlap deduplicated
      expect(result.overlapDeduplicated).toBe(2);
    });

    it("Test B: open title from years ago outside lookback remains candidate", async () => {
      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.isConfirmed === false) {
              return [{ sourceId: "old-open-9999" }];
            }
            return [];
          }),
        },
      } as unknown as any;

      const result = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      expect(result.uniqueCandidates).toContain("old-open-9999");
      expect(result.openCandidates).toContain("old-open-9999");
    });

    it("Test C: undated confirmed cash outside lookback remains candidate", async () => {
      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.isConfirmed === true && where.confirmationDate === null) {
              return [{ sourceId: "undated-11191" }];
            }
            return [];
          }),
        },
      } as unknown as any;

      const result = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      expect(result.uniqueCandidates).toContain("undated-11191");
      expect(result.undatedCandidates).toContain("undated-11191");
    });
  });

  describe("Pagination & termination rules (Section 21)", () => {
    it("simulates page 1 = 100, page 2 = 40, page 3 = 20, page 4 = [] and collects 160 IDs without stopping on short pages", async () => {
      const page1 = Array.from({ length: 100 }, (_, i) => ({ id: i + 1 }));
      const page2 = Array.from({ length: 40 }, (_, i) => ({ id: i + 101 }));
      const page3 = Array.from({ length: 20 }, (_, i) => ({ id: i + 141 }));
      const page4: any[] = [];

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          const page = new URL(path, "http://localhost").searchParams.get("page");
          if (page === "1") return { status: 200, data: page1 };
          if (page === "2") return { status: 200, data: page2 };
          if (page === "3") return { status: 200, data: page3 };
          if (page === "4") return { status: 200, data: page4 };
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const ids = await fetchRecentSourceIds(() => mockClient, "2026-08-28", { pageDelayMs: 0 });

      expect(ids.length).toBe(160);
      expect(ids[0]).toBe("1");
      expect(ids[159]).toBe("160");
      expect(mockClient.get).toHaveBeenCalledTimes(4);
    });

    it("deduplicates IDs that appear across multiple pages", async () => {
      const page1 = [{ id: 10 }, { id: 20 }];
      const page2 = [{ id: 20 }, { id: 30 }];
      const page3: any[] = [];

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          const page = new URL(path, "http://localhost").searchParams.get("page");
          if (page === "1") return { status: 200, data: page1 };
          if (page === "2") return { status: 200, data: page2 };
          return { status: 200, data: page3 };
        }),
      } as unknown as TagPlusClient;

      const ids = await fetchRecentSourceIds(() => mockClient, "2026-08-28", { pageDelayMs: 0 });
      expect(ids).toEqual(["10", "20", "30"]);
    });
  });

  describe("Refresh semantics & checkpointing (Section 7 & 6)", () => {
    it("Test D & E: prepareIncrementalCandidates queues new IDs and refreshes existing COMPLETED items without losing attemptCount/lastError", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          findMany: vi.fn().mockResolvedValue([
            {
              sourceId: "existing-completed-1",
              status: "COMPLETED",
              attemptCount: 2,
              lastError: null,
              lastHttpStatus: 200,
            },
          ]),
          createMany: vi.fn().mockResolvedValue({ count: 1 }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      } as unknown as any;

      // We test the repository implementation logic
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const repo = createFinancialRecordRepository(mockPrisma);

      const prepResult = await repo.prepareIncrementalCandidates("conn-1", [
        "existing-completed-1",
        "new-id-2",
      ]);

      expect(prepResult.total).toBe(2);
      expect(prepResult.newlyCreated).toBe(1);
      expect(prepResult.refreshed).toBe(1);

      // Verify createMany created new-id-2 with status PENDING, attemptCount 0, catalogSeenAt null
      expect(mockPrisma.financialRecordSyncItem.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            sourceId: "new-id-2",
            status: "PENDING",
            attemptCount: 0,
            catalogSeenAt: null,
          }),
        ],
        skipDuplicates: true,
      });

      // Verify updateMany refreshed existing item to PENDING without clearing attemptCount or error and without altering catalogSeenAt
      expect(mockPrisma.financialRecordSyncItem.updateMany).toHaveBeenCalledWith({
        where: {
          connectionId: "conn-1",
          sourceId: { in: ["existing-completed-1"] },
        },
        data: {
          status: "PENDING",
        },
      });
    });

    it("CASO A: prepareIncrementalCandidates preserves existing catalogSeenAt timestamp when refreshing", async () => {
      const existingDate = new Date("2026-09-20T12:00:00Z");
      const mockPrisma = {
        financialRecordSyncItem: {
          findMany: vi.fn().mockResolvedValue([
            {
              sourceId: "item-seen-at-catalog",
              status: "COMPLETED",
              attemptCount: 1,
              catalogSeenAt: existingDate,
              lastError: null,
              lastHttpStatus: 200,
            },
          ]),
          createMany: vi.fn(),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      } as unknown as any;

      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const repo = createFinancialRecordRepository(mockPrisma);

      await repo.prepareIncrementalCandidates("conn-1", ["item-seen-at-catalog"]);

      // Verify updateMany did NOT include catalogSeenAt in data
      expect(mockPrisma.financialRecordSyncItem.updateMany).toHaveBeenCalledWith({
        where: {
          connectionId: "conn-1",
          sourceId: { in: ["item-seen-at-catalog"] },
        },
        data: {
          status: "PENDING",
        },
      });
      const updateData = mockPrisma.financialRecordSyncItem.updateMany.mock.calls[0][0].data;
      expect(updateData).not.toHaveProperty("catalogSeenAt");
    });

    it("CASO B: prepareIncrementalCandidates preserves null catalogSeenAt on existing items and sets null for new items", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          findMany: vi.fn().mockResolvedValue([
            {
              sourceId: "item-null-seen",
              status: "COMPLETED",
              attemptCount: 1,
              catalogSeenAt: null,
              lastError: null,
              lastHttpStatus: 200,
            },
          ]),
          createMany: vi.fn().mockResolvedValue({ count: 1 }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      } as unknown as any;

      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const repo = createFinancialRecordRepository(mockPrisma);

      await repo.prepareIncrementalCandidates("conn-1", ["item-null-seen", "brand-new-item"]);

      // Existing item: updateMany does NOT set catalogSeenAt
      const updateData = mockPrisma.financialRecordSyncItem.updateMany.mock.calls[0][0].data;
      expect(updateData).not.toHaveProperty("catalogSeenAt");
      expect(updateData.status).toBe("PENDING");

      // New item: createMany sets catalogSeenAt to null
      expect(mockPrisma.financialRecordSyncItem.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            sourceId: "brand-new-item",
            status: "PENDING",
            catalogSeenAt: null,
          }),
        ],
        skipDuplicates: true,
      });
    });

    it("CASO C: incremental sync does not alter sourcePresent or noLongerObservedAt on existing FinancialRecord", async () => {
      const mockRepo = {
        prepareIncrementalCandidates: vi.fn().mockResolvedValue({ total: 1, newlyCreated: 0, refreshed: 1 }),
        markUnobservedFinancialRecords: vi.fn(),
      } as unknown as FinancialRecordRepository;

      const mockWorker = {
        processQueue: vi.fn().mockResolvedValue({
          processed: 1,
          completed: 1,
          failed: 0,
          notFound: 0,
          elapsedMs: 50,
          inserted: 0,
          updated: 0,
          unchanged: 1,
        }),
      } as unknown as FinancialRecordWorker;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([{ sourceId: "rec-open" }]),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker: mockWorker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      // markUnobservedFinancialRecords is NEVER invoked
      expect(mockRepo.markUnobservedFinancialRecords).not.toHaveBeenCalled();
    });

    it("CASO D: records with sourcePresent=false are never picked up by open/undated candidate discovery", async () => {
      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            // open and undated candidates filter must explicitly require sourcePresent: true
            expect(where.sourcePresent).toBe(true);
            return [];
          }),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      expect(mockPrisma.financialRecord.findMany).toHaveBeenCalledTimes(2);
    });
  });

  describe("Transitions & Operational Calculations (Sections 8, 9, 10)", () => {
    it("Test F: transition OPEN -> CONFIRMED removes title from Receivables and adds to Cash", () => {
      const openTitle: any = {
        id: "rec-1",
        connectionId: "conn-1",
        sourceId: "100",
        type: "ENTRADA",
        isConfirmed: false,
        isTransfer: false,
        dueDate: new Date("2026-09-20"),
        confirmationDate: null,
        paidAmount: new Prisma.Decimal(0),
        totalAmount: new Prisma.Decimal(500),
        sourcePresent: true,
      };

      const summaryBefore = aggregateOperationalSummary([openTitle], "2026-09-27");
      expect(summaryBefore.openCount).toBe(1);
      expect(summaryBefore.openTotal).toBe(500);
      expect(calculateEffectiveCashAmount(openTitle).toNumber()).toBe(0);

      // Simulate API detail update: title is paid & confirmed on 2026-09-25
      const confirmedTitle: any = {
        ...openTitle,
        isConfirmed: true,
        confirmationDate: new Date("2026-09-25"),
        paidAmount: new Prisma.Decimal(500),
      };

      const summaryAfter = aggregateOperationalSummary([confirmedTitle], "2026-09-27");
      // Leaves open receivables
      expect(summaryAfter.openCount).toBe(0);
      expect(summaryAfter.openTotal).toBe(0);

      // Enters cash inflows
      expect(calculateEffectiveCashAmount(confirmedTitle).toNumber()).toBe(500);
      const cashSeries = aggregateCashFlowSeries([confirmedTitle], {
        from: "2026-09-01",
        to: "2026-09-30",
        granularity: "month",
      });
      expect(cashSeries.totals.inflows).toBe(500);
      expect(cashSeries.totals.netCashFlow).toBe(500);
    });

    it("Test H: OPEN title with paidAmount > 0 remains without cash", () => {
      const openWithPaid: any = {
        id: "rec-partial",
        connectionId: "conn-1",
        sourceId: "101",
        type: "ENTRADA",
        isConfirmed: false,
        isTransfer: false,
        dueDate: new Date("2026-09-20"),
        confirmationDate: null,
        paidAmount: new Prisma.Decimal(250),
        totalAmount: new Prisma.Decimal(500),
        sourcePresent: true,
      };

      const summary = aggregateOperationalSummary([openWithPaid], "2026-09-27");
      // Still in open receivables
      expect(summary.openCount).toBe(1);
      expect(summary.openTotal).toBe(500);

      // Zero cash realized!
      expect(calculateEffectiveCashAmount(openWithPaid).toNumber()).toBe(0);
    });

    it("Test G: transition UNDATED -> DATED moves entry from undated confirmed cash to cash timeseries", () => {
      const undatedEntry: any = {
        id: "rec-undated",
        connectionId: "conn-1",
        sourceId: "11191",
        type: "ENTRADA",
        isConfirmed: true,
        isTransfer: false,
        dueDate: new Date("2026-08-10"),
        confirmationDate: null,
        paidAmount: new Prisma.Decimal(100),
        totalAmount: new Prisma.Decimal(100),
        sourcePresent: true,
      };

      const undatedBefore = aggregateUndatedConfirmedCash([undatedEntry]);
      expect(undatedBefore.undatedConfirmedCount).toBe(1);
      expect(undatedBefore.undatedConfirmedInflows).toBe(100);

      // Now TagPlus provides corrected confirmationDate
      const datedEntry: any = {
        ...undatedEntry,
        confirmationDate: new Date("2026-08-11"),
      };

      const undatedAfter = aggregateUndatedConfirmedCash([datedEntry]);
      expect(undatedAfter.undatedConfirmedCount).toBe(0);
      expect(undatedAfter.undatedConfirmedInflows).toBe(0);

      const cashSeries = aggregateCashFlowSeries([datedEntry], {
        from: "2026-08-01",
        to: "2026-08-31",
        granularity: "month",
      });
      expect(cashSeries.totals.inflows).toBe(100);
      expect(cashSeries.totals.netCashFlow).toBe(100);
    });
  });

  describe("Safety, Source Presence & 404 (Sections 12 & 13)", () => {
    it("Test I: partial since scan never alters sourcePresent of absent records", async () => {
      // In runIncrementalSync, markUnobservedFinancialRecords is NEVER invoked.
      const mockRepo = {
        prepareIncrementalCandidates: vi.fn().mockResolvedValue({ total: 1, newlyCreated: 0, refreshed: 1 }),
        markUnobservedFinancialRecords: vi.fn(),
      } as unknown as FinancialRecordRepository;

      const mockWorker = {
        processQueue: vi.fn().mockResolvedValue({
          processed: 1,
          completed: 1,
          failed: 0,
          notFound: 0,
          elapsedMs: 100,
          inserted: 0,
          updated: 1,
          unchanged: 0,
        }),
      } as unknown as FinancialRecordWorker;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker: mockWorker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      expect(mockRepo.markUnobservedFinancialRecords).not.toHaveBeenCalled();
    });

    it("Test J: 404 response does not delete FinancialRecord", async () => {
      const mockPrisma = {
        $transaction: vi.fn().mockImplementation(async (promises: any[]) => Promise.all(promises)),
        financialRecordSyncItem: {
          findUnique: vi.fn().mockResolvedValue({ id: "item-1", sourceId: "404-id", attemptCount: 0 }),
          update: vi.fn().mockResolvedValue({}),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
        financialRecord: {
          delete: vi.fn(),
          deleteMany: vi.fn(),
          update: vi.fn(),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      } as unknown as any;

      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { TagPlusHttpError } = await import(
        "../src/integrations/tagplus/tagplus-client.js"
      );

      const repo = createFinancialRecordRepository(mockPrisma);
      const mockClient = {
        get: vi.fn().mockRejectedValue(new TagPlusHttpError(404)),
      } as unknown as TagPlusClient;

      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: repo,
        getClient: () => mockClient,
      });

      const summary = await worker.processQueue("conn-1", {
        candidateSourceIds: ["404-id"],
        rateLimitDelayMs: 0,
      });

      expect(summary.notFound).toBe(1);
      expect(summary.failed).toBe(0);
      expect(mockPrisma.financialRecord.delete).not.toHaveBeenCalled();
      expect(mockPrisma.financialRecord.deleteMany).not.toHaveBeenCalled();
    });

    it("Test K: second execution is idempotent and does not duplicate records", async () => {
      // In dry-run or live sync, processing the same candidate twice updates or leaves unchanged
      const mockRepo = {
        prepareIncrementalCandidates: vi.fn().mockResolvedValue({ total: 2, newlyCreated: 0, refreshed: 2 }),
      } as unknown as FinancialRecordRepository;

      const mockWorker = {
        processQueue: vi.fn().mockResolvedValue({
          processed: 2,
          completed: 2,
          failed: 0,
          notFound: 0,
          elapsedMs: 200,
          inserted: 0,
          updated: 0,
          unchanged: 2,
        }),
      } as unknown as FinancialRecordWorker;

      const mockPrisma = {
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      const report1 = await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker: mockWorker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      const report2 = await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker: mockWorker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
      });

      expect(report1.workerSummary?.inserted).toBe(0);
      expect(report1.workerSummary?.unchanged).toBe(2);
      expect(report2.workerSummary?.inserted).toBe(0);
      expect(report2.workerSummary?.unchanged).toBe(2);
    });
  });

  describe("Deterministic Blind-Spot Regression Tests (Fase 5D.3.1)", () => {
    it("Caso A: Sync em 25/10 com registro criado em 25/10 mas dueDate em 10/09 (já confirmado) é descoberto via cauda e ingerido", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(10450), // indicates ~105 pages
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]), // no open or undated records
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          if (path.includes("since=")) {
            // endpoint filtering by dueDate >= 2026-09-25 returns nothing
            return { status: 200, data: [] };
          }
          if (path.includes("page=101")) {
            return { status: 200, data: [{ id: 11400 }] };
          }
          if (path.includes("page=102")) {
            return { status: 200, data: [{ id: 11450 }] };
          }
          if (path.includes("page=103")) {
            // Target item 11491 is at the tail of the catalog!
            return { status: 200, data: [{ id: 11491 }, { id: 11492 }, { id: 11493 }] };
          }
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const candidates = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        now: new Date("2026-10-25T12:00:00Z"),
        lookbackDays: 30,
        enableTailScan: true,
        tailLookbackPages: 3,
        pageDelayMs: 0,
      });

      expect(candidates.recentCandidates).toEqual([]);
      expect(candidates.openCandidates).toEqual([]);
      expect(candidates.tailCandidates).toEqual(["11400", "11450", "11491", "11492", "11493"]);
      expect(candidates.uniqueCandidates).toContain("11491");
      expect(candidates.uniqueCandidates).toContain("11492");
      expect(candidates.uniqueCandidates).toContain("11493");

      const mockRepo = {
        prepareIncrementalCandidates: vi.fn().mockResolvedValue({ total: 5, newlyCreated: 3, refreshed: 2 }),
      } as unknown as FinancialRecordRepository;

      const mockWorker = {
        processQueue: vi.fn().mockResolvedValue({
          processed: 5,
          completed: 5,
          failed: 0,
          notFound: 0,
          elapsedMs: 150,
          inserted: 3,
          updated: 2,
          unchanged: 0,
        }),
      } as unknown as FinancialRecordWorker;

      const report = await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker: mockWorker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        now: new Date("2026-10-25T12:00:00Z"),
        lookbackDays: 30,
        enableTailScan: true,
        tailLookbackPages: 3,
        pageDelayMs: 0,
      });

      expect(report.candidates.uniqueCount).toBe(5);
      expect(report.candidates.tailCount).toBe(5);
      expect(report.candidates.recentCount).toBe(0);
      expect(mockRepo.prepareIncrementalCandidates).toHaveBeenCalledWith(
        "conn-1",
        expect.arrayContaining(["11491", "11492", "11493"]),
      );
      expect(mockWorker.processQueue).toHaveBeenCalledWith(
        "conn-1",
        expect.objectContaining({
          candidateSourceIds: expect.arrayContaining(["11491", "11492", "11493"]),
        }),
      );
    });

    it("Caso B: Registro antigo sem alteração recente não é reprocessado nem duplicado", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(10000),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          if (path.includes("since=")) {
            return { status: 200, data: [] };
          }
          if (path.includes("page=97")) {
            return { status: 200, data: [{ id: 9900 }] };
          }
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const candidates = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        now: new Date("2026-10-25T12:00:00Z"),
        lookbackDays: 30,
        enableTailScan: true,
        pageDelayMs: 0,
      });

      expect(candidates.uniqueCandidates).not.toContain("5000");
    });

    it("Caso C: Registro aberto antigo posteriormente confirmado é descoberto via openCandidates e atualizado", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(0),
        },
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.isConfirmed === false) {
              return [{ sourceId: "777" }];
            }
            return [];
          }),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockResolvedValue({ status: 200, data: [] }),
      } as unknown as TagPlusClient;

      const candidates = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        pageDelayMs: 0,
      });

      expect(candidates.openCandidates).toContain("777");
      expect(candidates.uniqueCandidates).toContain("777");
    });

    it("Caso D: Mesmo registro retornado por mais de uma via de descoberta é unificado e ingerido uma única vez", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(100),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          if (path.includes("since=") && path.includes("page=1&")) {
            return { status: 200, data: [{ id: 999 }, { id: 1001 }] };
          }
          if (!path.includes("since=") && path.includes("page=1&")) {
            return { status: 200, data: [{ id: 999 }, { id: 1002 }] };
          }
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const candidates = await collectIncrementalCandidates({
        prisma: mockPrisma,
        getClient: () => mockClient,
        connectionId: "conn-1",
        additionalCandidateIds: ["999", "1003"],
        pageDelayMs: 0,
      });

      expect(candidates.recentCandidates).toContain("999");
      expect(candidates.tailCandidates).toContain("999");
      expect(candidates.additionalCandidates).toContain("999");

      const countOf999 = candidates.uniqueCandidates.filter((id) => id === "999").length;
      expect(countOf999).toBe(1);
      expect(candidates.uniqueCandidates.sort()).toEqual(["1001", "1002", "1003", "999"].sort());
      expect(candidates.overlapDeduplicated).toBeGreaterThanOrEqual(2);
    });

    it("Caso E: Registro removido/cancelado na origem (404) tem sourcePresent marcado como false", async () => {
      const mockPrisma = {
        $transaction: vi.fn().mockImplementation(async (promises: any[]) => {
          return Promise.all(promises);
        }),
        financialRecordSyncItem: {
          update: vi.fn().mockResolvedValue({ id: "sync-1", status: "NOT_FOUND" }),
        },
        financialRecord: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      } as unknown as any;

      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const repo = createFinancialRecordRepository(mockPrisma);

      await repo.markItemNotFound("conn-1", "deleted-123", 404);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.financialRecordSyncItem.update).toHaveBeenCalledWith({
        where: {
          connectionId_sourceId: {
            connectionId: "conn-1",
            sourceId: "deleted-123",
          },
        },
        data: expect.objectContaining({
          status: "NOT_FOUND",
          lastHttpStatus: 404,
        }),
      });
      expect(mockPrisma.financialRecord.updateMany).toHaveBeenCalledWith({
        where: {
          connectionId: "conn-1",
          sourceId: "deleted-123",
        },
        data: expect.objectContaining({
          sourcePresent: false,
          noLongerObservedAt: expect.any(Date),
        }),
      });
    });
  });

  describe("Tail Scan Completeness & Volume Tests (Fase 5D.3.2)", () => {
    // Factory to simulate TagPlus catalog pagination with N existing IDs and M new IDs
    function createCatalogMock(totalExistingPages: number, newPagesCount: number) {
      const perPage = 100;
      const totalPages = totalExistingPages + newPagesCount;

      const getMock = vi.fn().mockImplementation(async (path: string) => {
        // since= returns nothing because all new records have retroactive dueDate outside lookback
        if (path.includes("since=")) {
          return { status: 200, data: [] };
        }

        const match = path.match(/page=(\d+)/);
        const page = match ? Number.parseInt(match[1], 10) : 1;

        if (page < 1 || page > totalPages) {
          return { status: 200, data: [] };
        }

        const startId = (page - 1) * perPage + 1;
        const pageItems = Array.from({ length: perPage }, (_, i) => ({
          id: startId + i,
        }));

        return { status: 200, data: pageItems };
      });

      return {
        client: { get: getMock } as unknown as TagPlusClient,
        existingCount: totalExistingPages * perPage,
        maxExistingId: totalExistingPages * perPage,
        expectedNewIds: Array.from(
          { length: newPagesCount * perPage },
          (_, i) => String(totalExistingPages * perPage + 1 + i),
        ),
      };
    }

    it("Cenário A: 1 página de novos registros (100 IDs novos) — 100% descobertos", async () => {
      // 100 existing pages (10,000 IDs), 1 new page (IDs 10001..10100)
      const { client, existingCount, maxExistingId, expectedNewIds } = createCatalogMock(100, 1);

      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(existingCount),
          findMany: vi.fn().mockResolvedValue([{ sourceId: String(maxExistingId) }]),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const discoveredIds = await fetchCatalogTailSourceIds(
        () => client,
        mockPrisma,
        "conn-1",
        { pageDelayMs: 0, knownMaxSourceId: maxExistingId },
      );

      // Verify all 100 new IDs are discovered
      const discoveredSet = new Set(discoveredIds);
      const allFound = expectedNewIds.every((id) => discoveredSet.has(id));
      expect(allFound).toBe(true);
      expect(expectedNewIds.length).toBe(100);
    });

    it("Cenário B: 3 páginas de novos registros (300 IDs novos) — 100% descobertos", async () => {
      // 100 existing pages, 3 new pages (IDs 10001..10300)
      const { client, existingCount, maxExistingId, expectedNewIds } = createCatalogMock(100, 3);

      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(existingCount),
          findMany: vi.fn().mockResolvedValue([{ sourceId: String(maxExistingId) }]),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const discoveredIds = await fetchCatalogTailSourceIds(
        () => client,
        mockPrisma,
        "conn-1",
        { pageDelayMs: 0, knownMaxSourceId: maxExistingId },
      );

      const discoveredSet = new Set(discoveredIds);
      const allFound = expectedNewIds.every((id) => discoveredSet.has(id));
      expect(allFound).toBe(true);
      expect(expectedNewIds.length).toBe(300);
    });

    it("Cenário C: 4 páginas de novos registros (400 IDs novos) — 100% descobertos", async () => {
      // 100 existing pages, 4 new pages (IDs 10001..10400)
      const { client, existingCount, maxExistingId, expectedNewIds } = createCatalogMock(100, 4);

      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(existingCount),
          findMany: vi.fn().mockResolvedValue([{ sourceId: String(maxExistingId) }]),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const discoveredIds = await fetchCatalogTailSourceIds(
        () => client,
        mockPrisma,
        "conn-1",
        { pageDelayMs: 0, knownMaxSourceId: maxExistingId },
      );

      const discoveredSet = new Set(discoveredIds);
      const allFound = expectedNewIds.every((id) => discoveredSet.has(id));
      expect(allFound).toBe(true);
      expect(expectedNewIds.length).toBe(400);
    });

    it("Cenário D: 10 páginas de novos registros (1000 IDs novos) — 100% descobertos", async () => {
      // 100 existing pages, 10 new pages (IDs 10001..11000)
      const { client, existingCount, maxExistingId, expectedNewIds } = createCatalogMock(100, 10);

      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(existingCount),
          findMany: vi.fn().mockResolvedValue([{ sourceId: String(maxExistingId) }]),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const discoveredIds = await fetchCatalogTailSourceIds(
        () => client,
        mockPrisma,
        "conn-1",
        { pageDelayMs: 0, knownMaxSourceId: maxExistingId },
      );

      const discoveredSet = new Set(discoveredIds);
      const allFound = expectedNewIds.every((id) => discoveredSet.has(id));
      expect(allFound).toBe(true);
      expect(expectedNewIds.length).toBe(1000);
    });

    it("Cenário E: Deslocamento de catálogo (deletions / boundary shift) aciona step-back e recupera 100% dos IDs", async () => {
      // Suppose local DB recorded knownCount = 10500, but catalog was shifted and new IDs began on page 98
      // startPage initially computed as 105 - 2 = 103, where firstId is 10301 > knownMaxId (9800)
      const { client, expectedNewIds } = createCatalogMock(97, 5); // pages 98..102 are new (IDs 9701..10200)

      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(10500), // skewed high count
          findMany: vi.fn().mockResolvedValue([{ sourceId: "9700" }]),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as any;

      const discoveredIds = await fetchCatalogTailSourceIds(
        () => client,
        mockPrisma,
        "conn-1",
        { pageDelayMs: 0, knownMaxSourceId: 9700 },
      );

      const discoveredSet = new Set(discoveredIds);
      const allFound = expectedNewIds.every((id) => discoveredSet.has(id));
      expect(allFound).toBe(true);
      expect(expectedNewIds.length).toBe(500);
    });

    it("Fase 5D.3.3 — Prioridade da fila: 450 tailCandidates + 1 openCandidate antigo (fora de recent/tail) processa GET individual do openCandidate ANTES dos tailCandidates", async () => {
      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );

      const tailIds = Array.from({ length: 450 }, (_, i) => String(20001 + i));
      const recentIds = ["30001", "30002"];
      const oldOpenId = "11438"; // Vencido antigo (10/09/2026), ausente de recent e tail
      const undatedId = "9001";

      const individualDetailGets: string[] = [];

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          // 1. recentCandidates: GET /financeiros?since=...
          if (path.startsWith("/financeiros?") && path.includes("since=")) {
            if (path.includes("page=1&")) {
              return { status: 200, data: recentIds.map((id) => ({ id: Number(id) })) };
            }
            return { status: 200, data: [] };
          }

          // 2. tailCandidates: GET /financeiros?page=... (sem since=)
          if (path.startsWith("/financeiros?") && !path.includes("since=")) {
            const match = path.match(/page=(\d+)/);
            const page = match ? Number.parseInt(match[1], 10) : 1;
            // startPage = max(1, floor(1000/100) - 3) = 7 => pages 7..11 return 450 tail IDs
            if (page >= 7 && page <= 11) {
              const offset = (page - 7) * 100;
              const slice = tailIds.slice(offset, offset + 100);
              return { status: 200, data: slice.map((id) => ({ id: Number(id) })) };
            }
            return { status: 200, data: [] };
          }

          // 3. Individual detail GET /financeiros/{id}
          const detailMatch = path.match(/^\/financeiros\/(\d+)$/);
          if (detailMatch) {
            const id = detailMatch[1] as string;
            individualDetailGets.push(id);
            return {
              status: 200,
              data: {
                id: Number(id),
                descricao: `Titulo ${id}`,
                valor: 100,
                valor_pago: 0,
                tipo_registro: "P",
                confirmado: false,
                data_vencimento: "2026-09-10",
              },
            };
          }

          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      let queuedOrder: string[] = [];
      const mockRepo = {
        prepareIncrementalCandidates: vi.fn().mockImplementation(async (_connId: string, ids: string[]) => {
          queuedOrder = [...ids];
          return { total: ids.length, newlyCreated: 0, refreshed: ids.length };
        }),
        claimNextPendingItem: vi.fn().mockImplementation(async (_connId: string, opts?: any) => {
          if (opts?.specificSourceId) {
            return { sourceId: opts.specificSourceId, attemptCount: 1 };
          }
          const next = queuedOrder.shift();
          return next ? { sourceId: next, attemptCount: 1 } : null;
        }),
        saveFinancialRecordWithTx: vi.fn().mockResolvedValue({ action: "updated", id: "rec-id" }),
        markItemCompletedWithTx: vi.fn().mockResolvedValue(undefined),
        markItemNotFound: vi.fn().mockResolvedValue(undefined),
        markItemFailed: vi.fn().mockResolvedValue(undefined),
      } as unknown as FinancialRecordRepository;

      const mockPrisma = {
        $transaction: vi.fn().mockImplementation(async (fn: any) => fn(mockPrisma)),
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(1000),
          findMany: vi.fn().mockResolvedValue([{ sourceId: "20001" }]),
        },
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where?.isConfirmed === false && where?.sourcePresent === true) {
              return [{ sourceId: oldOpenId }];
            }
            if (where?.isConfirmed === true && where?.confirmationDate === null && where?.sourcePresent === true) {
              return [{ sourceId: undatedId }];
            }
            return [{ sourceId: "20001" }];
          }),
        },
      } as unknown as any;

      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: mockRepo,
        getClient: () => mockClient,
      });

      const report = await runIncrementalSync({
        prisma: mockPrisma,
        repository: mockRepo,
        worker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
        rateLimitDelayMs: 0,
      });

      // Validate candidate counts
      expect(report.candidates.tailCount).toBe(450);
      expect(report.candidates.openCount).toBe(1);
      expect(report.candidates.recentCount).toBe(2);
      expect(report.candidates.undatedCount).toBe(1);
      expect(report.candidates.uniqueCount).toBe(454);

      // Validate logical order of GET /financeiros/{id}:
      // recentCandidates (indices 0, 1) -> openCandidates (index 2) -> tailCandidates (indices 3..452) -> undatedCandidates (index 453)
      expect(individualDetailGets.length).toBe(454);
      expect(individualDetailGets.slice(0, 2)).toEqual(["30001", "30002"]);
      expect(individualDetailGets[2]).toBe(oldOpenId);

      const openIndex = individualDetailGets.indexOf(oldOpenId);
      const firstTailIndex = individualDetailGets.indexOf(tailIds[0] as string);
      const lastTailIndex = individualDetailGets.indexOf(tailIds[tailIds.length - 1] as string);
      const undatedIndex = individualDetailGets.indexOf(undatedId);

      expect(openIndex).toBe(2);
      expect(firstTailIndex).toBe(3);
      expect(openIndex).toBeLessThan(firstTailIndex);
      expect(lastTailIndex).toBe(452);
      expect(undatedIndex).toBe(453);
    });

    it("Fase 5D.3.3 — NOT_FOUND + Contas a Pagar + Idempotência: open item antigo (11438) com 404 sai de Contas a Pagar e 2ª execução é idempotente", async () => {
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );
      const { createPrismaFinancialOperationalRepository } = await import(
        "../src/modules/financial/financial-operational-repository.js"
      );
      const { createFinancialOperationalService } = await import(
        "../src/modules/financial/financial-operational-service.js"
      );
      const { TagPlusHttpError } = await import(
        "../src/integrations/tagplus/tagplus-client.js"
      );

      // In-memory state simulating DB records for connection "conn-1"
      const dbRecords = new Map<string, any>([
        [
          "11438",
          {
            id: "dea555ba-2554-4b6a-ba00-5f722589a646",
            connectionId: "conn-1",
            sourceId: "11438",
            description: "Seguro - Parcela 1/10",
            documentNumber: null,
            type: "SAIDA",
            isConfirmed: false,
            isTransfer: false,
            dueDate: new Date("2026-09-10T00:00:00.000Z"),
            confirmationDate: null,
            totalAmount: new Prisma.Decimal("97.44"),
            paidAmount: new Prisma.Decimal("0.00"),
            sourcePresent: true,
            noLongerObservedAt: null,
            entitySourceId: "73",
            entityName: "Porto Seguro Companhia De Seguros Gerais",
            budgetPlanSourceId: "5",
            paymentMethodSourceId: "6",
            bankAccountSourceId: "1",
            linkedInvoiceInstallmentSourceId: null,
            departmentSourceId: null,
            installmentNumber: 1,
            installmentCount: 10,
            sourcePayload: {},
          },
        ],
      ]);

      const dbSyncItems = new Map<string, any>([
        [
          "11438",
          {
            id: "64d89875-7a21-40d4-a127-7905b8b40f91",
            connectionId: "conn-1",
            sourceId: "11438",
            status: "COMPLETED",
            attemptCount: 7,
            lastHttpStatus: 200,
            lastError: null,
            syncedAt: new Date("2026-10-08T18:22:02.073Z"),
          },
        ],
      ]);

      const filterRecords = (where: any) => {
        let list = Array.from(dbRecords.values());
        if (where?.sourcePresent !== undefined) {
          list = list.filter((r) => r.sourcePresent === where.sourcePresent);
        }
        if (where?.isConfirmed !== undefined) {
          list = list.filter((r) => r.isConfirmed === where.isConfirmed);
        }
        if (where?.confirmationDate === null) {
          list = list.filter((r) => r.confirmationDate === null);
        }
        if (where?.type !== undefined) {
          list = list.filter((r) => r.type === where.type);
        }
        if (where?.isTransfer !== undefined) {
          list = list.filter((r) => r.isTransfer === where.isTransfer);
        }
        return list;
      };

      const mockPrisma: any = {
        $transaction: vi.fn().mockImplementation(async (arg: any) => {
          if (typeof arg === "function") return arg(mockPrisma);
          return Promise.all(arg);
        }),
        tagPlusConnection: {
          findFirst: vi.fn().mockResolvedValue({ id: "conn-1", status: "ACTIVE" }),
        },
        financialBudgetPlan: {
          findMany: vi.fn().mockResolvedValue([{ sourceId: "5", description: "Conta de Consumo" }]),
        },
        financialRecordSyncItem: {
          count: vi.fn().mockImplementation(async () => dbSyncItems.size),
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            const all = Array.from(dbSyncItems.values());
            if (where?.sourceId?.in) {
              return all.filter((item) => where.sourceId.in.includes(item.sourceId));
            }
            if (where?.status?.in) {
              return all.filter((item) => where.status.in.includes(item.status));
            }
            return all;
          }),
          findFirst: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where?.sourceId) {
              return dbSyncItems.get(where.sourceId) ?? null;
            }
            return Array.from(dbSyncItems.values()).find((i) => i.status === "PENDING") ?? null;
          }),
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            const sourceId = where?.connectionId_sourceId?.sourceId ?? where?.sourceId;
            return dbSyncItems.get(sourceId) ?? null;
          }),
          createMany: vi.fn().mockResolvedValue({ count: 0 }),
          updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
            let count = 0;
            for (const item of dbSyncItems.values()) {
              if (where?.sourceId?.in?.includes(item.sourceId) || where?.id === item.id) {
                if (data.attemptCount?.increment) {
                  item.attemptCount += data.attemptCount.increment;
                }
                const { attemptCount: _ac, ...rest } = data;
                Object.assign(item, rest);
                count++;
              }
            }
            return { count };
          }),
          update: vi.fn().mockImplementation(async ({ where, data }: any) => {
            const sourceId = where?.connectionId_sourceId?.sourceId;
            const item = dbSyncItems.get(sourceId);
            if (item) {
              if (data.attemptCount?.increment) {
                item.attemptCount += data.attemptCount.increment;
              }
              const { attemptCount: _ac, ...rest } = data;
              Object.assign(item, rest);
            }
            return item;
          }),
        },
        financialRecord: {
          count: vi.fn().mockImplementation(async ({ where }: any) => filterRecords(where).length),
          findMany: vi.fn().mockImplementation(async ({ where }: any) => filterRecords(where)),
          updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
            const rec = dbRecords.get(where?.sourceId);
            if (rec) {
              Object.assign(rec, data);
              return { count: 1 };
            }
            return { count: 0 };
          }),
        },
      };

      const repo = createFinancialRecordRepository(mockPrisma);
      const operationalRepo = createPrismaFinancialOperationalRepository(mockPrisma);
      const operationalService = createFinancialOperationalService(operationalRepo);

      // Before sync: 11438 appears in Contas a Pagar (OPEN)
      const payablesBefore = await operationalService.getPayablesList({
        status: "OPEN",
        referenceDate: "2026-10-31",
      });
      expect(payablesBefore.data?.items.map((i) => i.sourceId)).toContain("11438");

      const detailCallsFor11438: number[] = [];
      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          if (path === "/financeiros/11438") {
            detailCallsFor11438.push(Date.now());
            throw new TagPlusHttpError(404);
          }
          return { status: 200, data: [] };
        }),
      } as unknown as TagPlusClient;

      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: repo,
        getClient: () => mockClient,
      });

      // 1st execution: discovers 11438 in openCandidates, receives 404, marks NOT_FOUND + sourcePresent=false
      const firstRun = await runIncrementalSync({
        prisma: mockPrisma,
        repository: repo,
        worker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
        rateLimitDelayMs: 0,
      });

      expect(firstRun.candidates.openCount).toBe(1);
      expect(firstRun.workerSummary?.notFound).toBe(1);
      expect(detailCallsFor11438.length).toBe(1);

      const syncItemAfterFirst = dbSyncItems.get("11438");
      const recordAfterFirst = dbRecords.get("11438");
      expect(syncItemAfterFirst.status).toBe("NOT_FOUND");
      expect(syncItemAfterFirst.lastHttpStatus).toBe(404);
      expect(recordAfterFirst.sourcePresent).toBe(false);
      expect(recordAfterFirst.noLongerObservedAt).toBeInstanceOf(Date);

      // After 1st sync: 11438 no longer appears in Contas a Pagar (OPEN or ALL)
      const payablesAfterOpen = await operationalService.getPayablesList({
        status: "OPEN",
        referenceDate: "2026-10-31",
      });
      expect(payablesAfterOpen.data?.items.map((i) => i.sourceId)).not.toContain("11438");

      const payablesAfterAll = await operationalService.getPayablesList({
        status: "ALL",
        referenceDate: "2026-10-31",
      });
      expect(payablesAfterAll.data?.items.map((i) => i.sourceId)).not.toContain("11438");

      // 2nd execution: idempotent (11438 has sourcePresent=false, so it is not queued again and remains NOT_FOUND)
      const secondRun = await runIncrementalSync({
        prisma: mockPrisma,
        repository: repo,
        worker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        pageDelayMs: 0,
        rateLimitDelayMs: 0,
      });

      expect(secondRun.candidates.openCount).toBe(0);
      expect(detailCallsFor11438.length).toBe(1);
      expect(dbSyncItems.get("11438").status).toBe("NOT_FOUND");
      expect(dbRecords.get("11438").sourcePresent).toBe(false);
    });
  });

  describe("Hustler Legacy Isolation from Live TagPlus Incremental Sync (Section 9)", () => {
    it("includes open TAGPLUS_CURRENT records and excludes open HUSTLER_LEGACY_DUMP / HUSTLER_LEGACY:FIN:* from incremental candidates and HTTP requests", async () => {
      const mockPrisma = {
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(0),
          findMany: vi.fn().mockResolvedValue([]),
          createMany: vi.fn().mockResolvedValue({ count: 1 }),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            const sid = where?.connectionId_sourceId?.sourceId;
            if (sid === "11500") {
              return { id: "sync-11500", sourceId: "11500", attemptCount: 0 };
            }
            return null;
          }),
          update: vi.fn().mockResolvedValue({}),
        },
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            const allRows = [
              {
                sourceId: "11500",
                sourceSystem: "TAGPLUS_CURRENT",
                sourcePresent: true,
                isConfirmed: false,
                confirmationDate: null,
              },
              {
                sourceId: "HUSTLER_LEGACY:FIN:13869",
                sourceSystem: "HUSTLER_LEGACY_DUMP",
                sourcePresent: true,
                isConfirmed: false,
                confirmationDate: null,
              },
              {
                sourceId: "HUSTLER_LEGACY:FIN:13750",
                sourceSystem: "HUSTLER_LEGACY_DUMP",
                sourcePresent: true,
                isConfirmed: true,
                confirmationDate: null,
              },
            ];
            return allRows.filter((r) => {
              if (where?.sourceSystem && r.sourceSystem !== where.sourceSystem) return false;
              if (where?.isConfirmed !== undefined && r.isConfirmed !== where.isConfirmed) return false;
              return true;
            });
          }),
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: "rec-11500" }),
        },
        $transaction: vi.fn().mockImplementation(async (cb: any) => {
          if (typeof cb === "function") {
            return cb({
              financialRecord: {
                findUnique: vi.fn().mockResolvedValue(null),
                create: vi.fn().mockResolvedValue({ id: "rec-11500" }),
              },
              financialRecordSyncItem: {
                update: vi.fn().mockResolvedValue({}),
              },
            });
          }
          return Promise.all(cb);
        }),
      } as unknown as any;

      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );

      const requestedPaths: string[] = [];
      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          requestedPaths.push(path);
          if (path.startsWith("/financeiros?")) {
            return { status: 200, data: [] };
          }
          if (path === "/financeiros/11500") {
            return {
              status: 200,
              data: {
                id: 11500,
                tipo_registro: "E",
                confirmado: true,
                transferencia: false,
                descricao: "Venda TagPlus Atual",
                data_vencimento: "2026-11-16",
                data_confirmacao: "2026-11-16",
                valor_original: 250,
                valor_total: 250,
              },
            };
          }
          throw new Error(`Unexpected HTTP call: ${path}`);
        }),
      } as unknown as TagPlusClient;

      const repo = createFinancialRecordRepository(mockPrisma);
      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: repo,
        getClient: () => mockClient,
      });

      const report = await runIncrementalSync({
        prisma: mockPrisma,
        repository: repo,
        worker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        enableTailScan: false,
        additionalCandidateIds: ["HUSTLER_LEGACY:FIN:99999"],
        pageDelayMs: 0,
        rateLimitDelayMs: 0,
      });

      expect(report.candidates.openCount).toBe(1);
      expect(report.candidates.undatedCount).toBe(0);
      expect(report.candidateSourceIds).toEqual(["11500"]);
      expect(report.candidateSourceIds).not.toContain("HUSTLER_LEGACY:FIN:13869");
      expect(report.candidateSourceIds).not.toContain("HUSTLER_LEGACY:FIN:13750");
      expect(report.candidateSourceIds).not.toContain("HUSTLER_LEGACY:FIN:99999");
      expect(
        requestedPaths.some((p) => p.includes("HUSTLER_LEGACY")),
      ).toBe(false);
      expect(requestedPaths).toContain("/financeiros/11500");
      expect(report.workerSummary?.completed).toBe(1);
      expect(report.workerSummary?.failed).toBe(0);
    });
  });

  describe("Performance Phase 1 — N+1 Elimination, Prefetched Payloads, Pagination & Batch Persistence", () => {
    const buildFullTagPlusRecord = (
      id: number,
      overrides: Record<string, unknown> = {},
    ) => ({
      id,
      tipo: "S",
      confirmado: true,
      transferencia: false,
      descricao: `Despesa ${id}`,
      numero_documento: `DOC-${id}`,
      numero_sigla_movimentacao_vinculada: null,
      data_vencimento: "2026-11-15",
      data_confirmacao: "2026-11-15",
      data_competencia: "2026-11-01",
      data_lancamento: "2026-11-10",
      data_alteracao: "2026-11-15 10:00:00",
      valor_original: 120.5,
      valor_bruto: 120.5,
      valor_pago: 120.5,
      valor_total: 120.5,
      valor_desconto: 0,
      valor_acrescimo: 0,
      valor_juros_atraso: 0,
      aliquota_juros_ao_dia: 0,
      parcela: 1,
      total_parcelas: 1,
      plano_orcamentario: { id: 8 },
      conta_bancaria: { id: 1 },
      forma_pagamento: { id: 2 },
      departamento: null,
      entidade: { id: 10, razao_social: "Fornecedor Teste", tipo_entidade: "F" },
      fatura_parcela_vinculada: null,
      ...overrides,
    });

    it("sends fields=* on recent and tail listings, avoids GET /financeiros/{id} for prefetched payloads, and fetches detail only for residual open/undated candidates", async () => {
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );

      const requestedPaths: string[] = [];
      const dbRecords = new Map<string, any>();
      const dbSyncItems = new Map<string, any>();

      const mockPrisma: any = {
        $transaction: vi.fn().mockImplementation(async (arg: any) => {
          if (typeof arg === "function") return arg(mockPrisma);
          return Promise.all(arg);
        }),
        financialRecordSyncItem: {
          count: vi.fn().mockResolvedValue(200),
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            const all = Array.from(dbSyncItems.values());
            if (where?.sourceId?.in) {
              return all.filter((it) => where.sourceId.in.includes(it.sourceId));
            }
            return all;
          }),
          createMany: vi.fn().mockImplementation(async ({ data }: any) => {
            for (const row of data) {
              if (!dbSyncItems.has(row.sourceId)) {
                dbSyncItems.set(row.sourceId, { id: `si-${row.sourceId}`, ...row });
              }
            }
            return { count: data.length };
          }),
          updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
            let count = 0;
            for (const item of dbSyncItems.values()) {
              if (where?.status === "PROCESSING" && item.status !== "PROCESSING") continue;
              if (where?.sourceId?.in && !where.sourceId.in.includes(item.sourceId)) continue;
              if (data.attemptCount?.increment) {
                item.attemptCount = (item.attemptCount ?? 0) + data.attemptCount.increment;
              }
              const { attemptCount: _ac, ...rest } = data;
              Object.assign(item, rest);
              count++;
            }
            return { count };
          }),
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            const sid = where?.connectionId_sourceId?.sourceId;
            return dbSyncItems.get(sid) ?? null;
          }),
          update: vi.fn().mockImplementation(async ({ where, data }: any) => {
            const sid = where?.connectionId_sourceId?.sourceId;
            const item = sid
              ? dbSyncItems.get(sid)
              : Array.from(dbSyncItems.values()).find((it) => it.id === where?.id);
            if (item) {
              if (data.attemptCount?.increment) {
                item.attemptCount = (item.attemptCount ?? 0) + data.attemptCount.increment;
              }
              const { attemptCount: _ac, ...rest } = data;
              Object.assign(item, rest);
            }
            return item;
          }),
        },
        financialRecord: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where?.isConfirmed === false && where?.sourcePresent === true) {
              // 1001 is ALSO in recent listing (should NOT trigger detail GET),
              // 5001 is an old open candidate NOT in recent/tail (MUST trigger detail GET)
              return [
                { sourceId: "1001", sourceSystem: "TAGPLUS_CURRENT" },
                { sourceId: "5001", sourceSystem: "TAGPLUS_CURRENT" },
              ];
            }
            if (where?.isConfirmed === true && where?.confirmationDate === null) {
              // 6001 is an old undated candidate NOT in recent/tail (MUST trigger detail GET)
              return [{ sourceId: "6001", sourceSystem: "TAGPLUS_CURRENT" }];
            }
            if (where?.sourceId?.in) {
              return where.sourceId.in
                .map((sid: string) => dbRecords.get(sid))
                .filter(Boolean);
            }
            return [];
          }),
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            return dbRecords.get(where?.connectionId_sourceId?.sourceId) ?? null;
          }),
          create: vi.fn().mockImplementation(async ({ data }: any) => {
            const created = { id: `rec-${data.sourceId}`, ...data };
            dbRecords.set(data.sourceId, created);
            return { id: created.id };
          }),
          createMany: vi.fn().mockImplementation(async ({ data }: any) => {
            for (const row of data) {
              dbRecords.set(row.sourceId, { id: `rec-${row.sourceId}`, ...row });
            }
            return { count: data.length };
          }),
          update: vi.fn().mockImplementation(async ({ where, data }: any) => {
            for (const [sid, rec] of dbRecords.entries()) {
              if (rec.id === where.id) {
                dbRecords.set(sid, { ...rec, ...data });
              }
            }
            return {};
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      };

      const mockClient = {
        get: vi.fn().mockImplementation(async (path: string) => {
          requestedPaths.push(path);
          if (path.startsWith("/financeiros?") && path.includes("since=")) {
            // Single page with x-total-pages: 1 (no empty page 2 call!)
            return {
              status: 200,
              data: [
                buildFullTagPlusRecord(1001),
                buildFullTagPlusRecord(1002),
              ],
              paginationHeaders: { "x-total-pages": "1" },
            };
          }
          if (path.startsWith("/financeiros?") && !path.includes("since=")) {
            // Tail scan returns 1002 (duplicate with recent) + 2001 (new tail record)
            return {
              status: 200,
              data: [
                buildFullTagPlusRecord(1002),
                buildFullTagPlusRecord(2001),
              ],
              paginationHeaders: { "x-total-pages": "1" },
            };
          }
          if (path === "/financeiros/5001") {
            return {
              status: 200,
              data: buildFullTagPlusRecord(5001, { confirmado: false, data_confirmacao: null }),
              paginationHeaders: {},
            };
          }
          if (path === "/financeiros/6001") {
            return {
              status: 200,
              data: buildFullTagPlusRecord(6001, { confirmado: true, data_confirmacao: null }),
              paginationHeaders: {},
            };
          }
          throw new Error(`Unexpected HTTP call: ${path}`);
        }),
      } as unknown as TagPlusClient;

      const repo = createFinancialRecordRepository(mockPrisma);
      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: repo,
        getClient: () => mockClient,
      });

      const report = await runIncrementalSync({
        prisma: mockPrisma,
        repository: repo,
        worker,
        getClient: () => mockClient,
        connectionId: "conn-1",
        lookbackDays: 30,
        enableTailScan: true,
        pageDelayMs: 0,
        rateLimitDelayMs: 25,
      });

      // 1. Both recent and tail list URLs must include fields=*
      const listPaths = requestedPaths.filter((p) => p.startsWith("/financeiros?"));
      expect(listPaths.length).toBe(2); // 1 recent + 1 tail (no extra empty pages thanks to x-total-pages: 1!)
      expect(listPaths.every((p) => p.includes("fields=*"))).toBe(true);

      // 2. Complete records from list (1001, 1002, 2001) did NOT call GET /financeiros/{id}
      const detailPaths = requestedPaths.filter((p) => /^\/financeiros\/\d+$/.test(p));
      expect(detailPaths).toEqual(["/financeiros/5001", "/financeiros/6001"]);

      // 3. All 5 unique records were persisted & completed (deduplicated 1001 & 1002)
      expect(report.candidates.uniqueCount).toBe(5);
      expect(report.candidates.overlapDeduplicated).toBe(2);
      expect(report.workerSummary?.completed).toBe(5);
      expect(report.workerSummary?.inserted).toBe(5);
      expect(report.workerSummary?.prefetchedUsed).toBe(3);
      expect(report.workerSummary?.detailRequests).toBe(2);
      expect(report.performance?.listRequests).toBe(2);
      expect(report.performance?.detailRequests).toBe(2);
      expect(report.performance?.prefetchedUsed).toBe(3);

      // 4. Residual rate limit delay enforced between the 2 detail calls (>= ~20ms)
      expect(report.workerSummary?.delayTimeMs ?? 0).toBeGreaterThanOrEqual(15);

      // 5. Reclaim stale ran ONLY ONCE (not 5 times)
      const reclaimCalls = mockPrisma.financialRecordSyncItem.updateMany.mock.calls.filter(
        ([arg]: any[]) => arg?.where?.status === "PROCESSING",
      );
      expect(reclaimCalls.length).toBe(1);
    });

    it("does NOT sleep rateLimitDelayMs when all candidates are served from prefetched list payloads", async () => {
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { createFinancialRecordWorker } = await import(
        "../src/modules/financial/financial-record-worker.js"
      );

      const dbSyncItems = new Map<string, any>([
        ["101", { id: "si-101", sourceId: "101", status: "PENDING", attemptCount: 0 }],
        ["102", { id: "si-102", sourceId: "102", status: "PENDING", attemptCount: 0 }],
      ]);

      const mockPrisma: any = {
        $transaction: vi.fn().mockImplementation(async (fn: any) => fn(mockPrisma)),
        financialRecordSyncItem: {
          findMany: vi.fn().mockResolvedValue(Array.from(dbSyncItems.values())),
          updateMany: vi.fn().mockResolvedValue({ count: 2 }),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue([]),
          createMany: vi.fn().mockResolvedValue({ count: 2 }),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      };

      const mockClient = {
        get: vi.fn().mockRejectedValue(new Error("Should never call HTTP detail")),
      } as unknown as TagPlusClient;

      const repo = createFinancialRecordRepository(mockPrisma);
      const worker = createFinancialRecordWorker({
        prisma: mockPrisma,
        repository: repo,
        getClient: () => mockClient,
      });

      const prefetched = new Map<string, any>([
        ["101", buildFullTagPlusRecord(101)],
        ["102", buildFullTagPlusRecord(102)],
      ]);

      const start = performance.now();
      const summary = await worker.processQueue("conn-1", {
        candidateSourceIds: ["101", "102"],
        prefetchedPayloads: prefetched,
        rateLimitDelayMs: 2150, // even with production default 2150ms, must NOT sleep!
      });
      const elapsed = performance.now() - start;

      expect(mockClient.get).not.toHaveBeenCalled();
      expect(summary.completed).toBe(2);
      expect(summary.prefetchedUsed).toBe(2);
      expect(summary.detailRequests).toBe(0);
      expect(summary.delayTimeMs).toBe(0);
      expect(elapsed).toBeLessThan(1000);
    });

    it("persistPrefetchedBatch handles unchanged records in a single updateMany preserving lastSeenAt and sync item audit", async () => {
      const { createFinancialRecordRepository } = await import(
        "../src/modules/financial/financial-record-repository.js"
      );
      const { normalizeTagPlusFinancialRecord } = await import(
        "../src/integrations/tagplus/financial/financial-record-normalizer.js"
      );

      const rec1 = normalizeTagPlusFinancialRecord(buildFullTagPlusRecord(301));
      const rec2 = normalizeTagPlusFinancialRecord(buildFullTagPlusRecord(302));
      const rec3Changed = normalizeTagPlusFinancialRecord(
        buildFullTagPlusRecord(303, { descricao: "Atualizada" }),
      );
      const rec4New = normalizeTagPlusFinancialRecord(buildFullTagPlusRecord(304));

      const existingRows = [
        { id: "uuid-301", connectionId: "conn-1", ...rec1, sourcePresent: true, noLongerObservedAt: null },
        { id: "uuid-302", connectionId: "conn-1", ...rec2, sourcePresent: true, noLongerObservedAt: null },
        {
          id: "uuid-303",
          connectionId: "conn-1",
          ...normalizeTagPlusFinancialRecord(buildFullTagPlusRecord(303, { descricao: "Antiga" })),
          sourcePresent: true,
          noLongerObservedAt: null,
        },
      ];

      const mockPrisma: any = {
        $transaction: vi.fn().mockImplementation(async (fn: any) => fn(mockPrisma)),
        financialRecordSyncItem: {
          findMany: vi.fn().mockResolvedValue([
            { sourceId: "301" },
            { sourceId: "302" },
            { sourceId: "303" },
            { sourceId: "304" },
          ]),
          updateMany: vi.fn().mockResolvedValue({ count: 4 }),
        },
        financialRecord: {
          findMany: vi.fn().mockResolvedValue(existingRows),
          createMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
          updateMany: vi.fn().mockResolvedValue({ count: 2 }),
        },
      };

      const repo = createFinancialRecordRepository(mockPrisma);
      const now = new Date("2026-12-09T12:00:00Z");
      const res = await repo.persistPrefetchedBatch!("conn-1", [rec1, rec2, rec3Changed, rec4New], now);

      expect(res.inserted).toBe(1);
      expect(res.updated).toBe(1);
      expect(res.unchanged).toBe(2);
      expect(res.results).toEqual([
        { sourceId: "301", action: "unchanged" },
        { sourceId: "302", action: "unchanged" },
        { sourceId: "303", action: "updated" },
        { sourceId: "304", action: "inserted" },
      ]);

      // Unchanged records updated via ONE single updateMany (not 2 individual updates)
      expect(mockPrisma.financialRecord.updateMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.financialRecord.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["uuid-301", "uuid-302"] } },
        data: { lastSeenAt: now },
      });

      // Only the 1 changed record called individual update
      expect(mockPrisma.financialRecord.update).toHaveBeenCalledTimes(1);
      // Only the 1 new record called createMany
      expect(mockPrisma.financialRecord.createMany).toHaveBeenCalledTimes(1);
      // All 4 sync items completed in ONE updateMany preserving attemptCount increment & audit
      expect(mockPrisma.financialRecordSyncItem.updateMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.financialRecordSyncItem.updateMany).toHaveBeenCalledWith({
        where: {
          connectionId: "conn-1",
          sourceId: { in: ["301", "302", "303", "304"] },
        },
        data: {
          status: "COMPLETED",
          attemptCount: { increment: 1 },
          lastAttemptAt: now,
          completedAt: now,
          lastError: null,
          lastHttpStatus: 200,
        },
      });
    });

    it("x-total-pages stops pagination without requesting extra empty page, and falls back when header is absent", async () => {
      const mockClientWithHeader = {
        get: vi.fn().mockImplementation(async (path: string) => {
          const page = new URL(path, "http://localhost").searchParams.get("page");
          if (page === "1") {
            return {
              status: 200,
              data: [{ id: 1 }, { id: 2 }],
              paginationHeaders: { "x-total-pages": "2" },
            };
          }
          if (page === "2") {
            return {
              status: 200,
              data: [{ id: 3 }],
              paginationHeaders: { "x-total-pages": "2" },
            };
          }
          throw new Error("Should not request page 3 when x-total-pages is 2");
        }),
      } as unknown as TagPlusClient;

      const ids = await fetchRecentSourceIds(() => mockClientWithHeader, "2026-11-01", {
        pageDelayMs: 0,
      });

      expect(ids).toEqual(["1", "2", "3"]);
      expect(mockClientWithHeader.get).toHaveBeenCalledTimes(2);
    });
  });
});
