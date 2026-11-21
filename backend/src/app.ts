import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import type { DatabaseHealthChecker } from "./database/health.js";
import {
  registerTagPlusOAuthRoutes,
  type RegisterTagPlusOAuthOptions,
} from "./integrations/tagplus/oauth-routes.js";
import {
  registerBiRoutes,
  type BiRepository,
} from "./modules/bi/index.js";
import {
  registerTagPlusSyncRoutes,
  type TagPlusSyncOrchestrator,
} from "./modules/sync/index.js";
import {
  registerFinancialOperationalRoutes,
  registerFinancialSyncRoutes,
  createFinancialOperationalService,
  createPrismaFinancialOperationalRepository,
  registerFinancialDreRoutes,
  createFinancialDreService,
  createPrismaFinancialDreRepository,
  registerCockpitRoutes,
  createCockpitService,
  createPrismaCockpitRepository,
  type FinancialOperationalService,
  type FinancialOperationalRepository,
  type FinancialSyncOrchestrator,
  type FinancialDreService,
  type FinancialDreRepository,
  type CockpitService,
  type CockpitRepository,
} from "./modules/financial/index.js";
import type { PrismaClient } from "@prisma/client";

export interface BuildAppOptions {
  databaseHealth: DatabaseHealthChecker;
  frontendUrl: string;
  logger?: boolean;
  tagPlusOAuth?: RegisterTagPlusOAuthOptions;
  biRepository?: BiRepository;
  tagPlusSyncOrchestrator?: TagPlusSyncOrchestrator;
  financialSyncOrchestrator?: FinancialSyncOrchestrator;
  financialService?: FinancialOperationalService;
  financialRepository?: FinancialOperationalRepository;
  financialDreService?: FinancialDreService;
  financialDreRepository?: FinancialDreRepository;
  cockpitService?: CockpitService;
  cockpitRepository?: CockpitRepository;
  prisma?: PrismaClient;
}

export async function buildApp(
  options: BuildAppOptions,
): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      options.logger === false
        ? false
        : {
            redact: {
              paths: ["req.url"],
              censor: "[redacted: query may contain OAuth credentials]",
            },
          },
  });

  await app.register(cors, { origin: options.frontendUrl });

  app.get("/health", async () => ({ status: "ok" }));

  if (options.tagPlusOAuth) {
    registerTagPlusOAuthRoutes(app, options.tagPlusOAuth);
  }

  if (options.biRepository) {
    registerBiRoutes(app, options.biRepository);
  }

  if (options.tagPlusSyncOrchestrator) {
    registerTagPlusSyncRoutes(app, options.tagPlusSyncOrchestrator);
  }

  if (options.financialSyncOrchestrator) {
    registerFinancialSyncRoutes(app, options.financialSyncOrchestrator);
  }

  if (options.financialService) {
    registerFinancialOperationalRoutes(app, options.financialService);
  } else if (options.financialRepository) {
    registerFinancialOperationalRoutes(
      app,
      createFinancialOperationalService(options.financialRepository),
    );
  } else if (options.prisma) {
    const repo = createPrismaFinancialOperationalRepository(options.prisma);
    registerFinancialOperationalRoutes(
      app,
      createFinancialOperationalService(repo),
    );
  }

  if (options.financialDreService) {
    registerFinancialDreRoutes(app, options.financialDreService, options.prisma);
  } else if (options.financialDreRepository) {
    registerFinancialDreRoutes(
      app,
      createFinancialDreService(options.financialDreRepository),
      options.prisma,
    );
  } else if (options.prisma && options.biRepository) {
    const dreRepo = createPrismaFinancialDreRepository(
      options.prisma,
      options.biRepository,
    );
    registerFinancialDreRoutes(app, createFinancialDreService(dreRepo), options.prisma);
  }

  if (options.cockpitService) {
    registerCockpitRoutes(app, options.cockpitService);
  } else if (options.cockpitRepository) {
    registerCockpitRoutes(app, createCockpitService(options.cockpitRepository));
  } else if (options.prisma) {
    const cockpitRepo = createPrismaCockpitRepository(options.prisma);
    registerCockpitRoutes(app, createCockpitService(cockpitRepo));
  }

  app.get("/health/database", async (_request, reply) => {
    try {
      await options.databaseHealth.check();
      return { status: "ok", database: "connected" };
    } catch (error: unknown) {
      app.log.error({ err: error }, "Database health check failed");
      return reply.code(503).send({ status: "error", database: "unavailable" });
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error({ err: error }, "Request failed");
    const fastifyErr = error as { statusCode?: number; message?: string } | undefined;
    const statusCode =
      typeof fastifyErr?.statusCode === "number" &&
      fastifyErr.statusCode >= 400 &&
      fastifyErr.statusCode < 500
        ? fastifyErr.statusCode
        : 500;
    void reply
      .code(statusCode)
      .send({
        status: "error",
        message: fastifyErr?.message || "Internal server error",
      });
  });

  return app;
}
