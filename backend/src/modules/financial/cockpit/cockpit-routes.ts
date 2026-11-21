import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import type { CockpitService } from "./cockpit-service.js";
import type {
  CreateAccountBalanceInput,
  CreateManualPayableInput,
  CreateManualReceivableInput,
  SimulationInput,
  UpdateCockpitSettingsInput,
  UpdateManualPayableInput,
  UpdateManualReceivableInput,
} from "./cockpit-types.js";

export function registerCockpitRoutes(
  app: FastifyInstance,
  service: CockpitService,
): void {
  // 1. Visão Geral / Overview
  app.get(
    "/financial/cockpit/overview",
    async (
      request: FastifyRequest<{
        Querystring: { horizonMonths?: string };
      }>,
      reply: FastifyReply,
    ) => {
      try {
        const horizon = request.query.horizonMonths
          ? parseInt(request.query.horizonMonths, 10)
          : undefined;
        const overview = await service.getOverview(horizon);
        return reply.code(200).send(overview);
      } catch (err: unknown) {
        request.log.error(err, "Failed to load financial cockpit overview");
        return reply.code(500).send({
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Erro ao consultar cockpit financeiro",
        });
      }
    },
  );

  // 2. Simulador de Investimento
  app.post(
    "/financial/cockpit/simulate",
    async (
      request: FastifyRequest<{
        Body: SimulationInput & { horizonMonths?: number };
      }>,
      reply: FastifyReply,
    ) => {
      try {
        const { amount, date, type, horizonMonths } = request.body || {};
        if (typeof amount !== "number" || !date || !type) {
          return reply.code(400).send({
            status: "error",
            message: "Parâmetros amount, date e type são obrigatórios",
          });
        }

        const result = await service.simulate(
          { amount, date, type },
          horizonMonths,
        );
        return reply.code(200).send(result);
      } catch (err: unknown) {
        request.log.error(err, "Failed to run investment simulation");
        return reply.code(500).send({
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Erro ao simular investimento",
        });
      }
    },
  );

  // 3. Saldos de Contas — Ativos
  app.get("/financial/cockpit/balances", async (_request, reply) => {
    try {
      const balances = await service.getAccountBalances();
      return reply.code(200).send(balances);
    } catch (err: unknown) {
      return reply.code(500).send({
        status: "error",
        message: "Erro ao consultar saldos de contas",
      });
    }
  });

  // 3b. Saldos de Contas — Histórico Completo
  app.get("/financial/cockpit/balances/history", async (_request, reply) => {
    try {
      const history = await service.getAccountBalancesHistory();
      return reply.code(200).send(history);
    } catch (err: unknown) {
      return reply.code(500).send({
        status: "error",
        message: "Erro ao consultar histórico de saldos",
      });
    }
  });

  // 3c. Registrar Novo Saldo (Preserva Histórico)
  app.post(
    "/financial/cockpit/balances",
    async (
      request: FastifyRequest<{ Body: CreateAccountBalanceInput }>,
      reply: FastifyReply,
    ) => {
      try {
        const { name, balance, accountType, referenceDate, notes } =
          request.body || {};
        if (!name || typeof balance !== "number") {
          return reply.code(400).send({
            status: "error",
            message: "name e balance numérico são obrigatórios",
          });
        }

        const created = await service.createAccountBalance({
          name,
          balance,
          ...(accountType !== undefined ? { accountType } : {}),
          ...(referenceDate !== undefined ? { referenceDate } : {}),
          ...(notes !== undefined ? { notes } : {}),
        });
        return reply.code(201).send(created);
      } catch (err: unknown) {
        request.log.error(err, "Failed to create account balance");
        return reply.code(500).send({
          status: "error",
          message: "Erro ao registrar saldo de conta",
        });
      }
    },
  );

  // 4. Recebíveis Manuais — Listagem (suporta /receivables e /manual-receivables)
  const receivablePaths = [
    "/financial/cockpit/receivables",
    "/financial/cockpit/manual-receivables",
  ];

  for (const path of receivablePaths) {
    app.get(
      path,
      async (
        request: FastifyRequest<{ Querystring: { status?: string } }>,
        reply: FastifyReply,
      ) => {
        try {
          const items = await service.getManualReceivables(request.query.status);
          return reply.code(200).send(items);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao consultar recebíveis manuais",
          });
        }
      },
    );

    app.post(
      path,
      async (
        request: FastifyRequest<{ Body: CreateManualReceivableInput }>,
        reply: FastifyReply,
      ) => {
        try {
          const { description, amount, dueDate, source, status, confidence, notes } =
            request.body || {};
          if (!description || typeof amount !== "number" || !dueDate) {
            return reply.code(400).send({
              status: "error",
              message: "description, amount e dueDate são obrigatórios",
            });
          }

          const created = await service.createManualReceivable({
            description,
            amount,
            dueDate,
            ...(source !== undefined ? { source } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(confidence !== undefined ? { confidence } : {}),
            ...(notes !== undefined ? { notes } : {}),
          });
          return reply.code(201).send(created);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao criar recebível manual",
          });
        }
      },
    );

    app.put(
      `${path}/:id`,
      async (
        request: FastifyRequest<{
          Params: { id: string };
          Body: UpdateManualReceivableInput;
        }>,
        reply: FastifyReply,
      ) => {
        try {
          const updated = await service.updateManualReceivable(
            request.params.id,
            request.body || {},
          );
          return reply.code(200).send(updated);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao atualizar recebível manual",
          });
        }
      },
    );

    app.delete(
      `${path}/:id`,
      async (
        request: FastifyRequest<{ Params: { id: string } }>,
        reply: FastifyReply,
      ) => {
        try {
          await service.deleteManualReceivable(request.params.id);
          return reply.code(204).send();
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao excluir recebível manual",
          });
        }
      },
    );
  }

  // 5. Contas a Pagar Manuais — Listagem (suporta /payables e /manual-payables)
  const payablePaths = [
    "/financial/cockpit/payables",
    "/financial/cockpit/manual-payables",
  ];

  for (const path of payablePaths) {
    app.get(
      path,
      async (
        request: FastifyRequest<{ Querystring: { status?: string } }>,
        reply: FastifyReply,
      ) => {
        try {
          const items = await service.getManualPayables(request.query.status);
          return reply.code(200).send(items);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao consultar pagamentos manuais",
          });
        }
      },
    );

    app.post(
      path,
      async (
        request: FastifyRequest<{ Body: CreateManualPayableInput }>,
        reply: FastifyReply,
      ) => {
        try {
          const { description, amount, dueDate, category, status, confidence, notes } =
            request.body || {};
          if (!description || typeof amount !== "number" || !dueDate) {
            return reply.code(400).send({
              status: "error",
              message: "description, amount e dueDate são obrigatórios",
            });
          }

          const created = await service.createManualPayable({
            description,
            amount,
            dueDate,
            ...(category !== undefined ? { category } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(confidence !== undefined ? { confidence } : {}),
            ...(notes !== undefined ? { notes } : {}),
          });
          return reply.code(201).send(created);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao criar conta a pagar manual",
          });
        }
      },
    );

    app.put(
      `${path}/:id`,
      async (
        request: FastifyRequest<{
          Params: { id: string };
          Body: UpdateManualPayableInput;
        }>,
        reply: FastifyReply,
      ) => {
        try {
          const updated = await service.updateManualPayable(
            request.params.id,
            request.body || {},
          );
          return reply.code(200).send(updated);
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao atualizar conta a pagar manual",
          });
        }
      },
    );

    app.delete(
      `${path}/:id`,
      async (
        request: FastifyRequest<{ Params: { id: string } }>,
        reply: FastifyReply,
      ) => {
        try {
          await service.deleteManualPayable(request.params.id);
          return reply.code(204).send();
        } catch (err: unknown) {
          return reply.code(500).send({
            status: "error",
            message: "Erro ao excluir conta a pagar manual",
          });
        }
      },
    );
  }

  // 6. Configurações do Cockpit
  app.get("/financial/cockpit/settings", async (_request, reply) => {
    try {
      const settings = await service.getSettings();
      return reply.code(200).send(settings);
    } catch (err: unknown) {
      return reply.code(500).send({
        status: "error",
        message: "Erro ao consultar configurações do cockpit",
      });
    }
  });

  app.put(
    "/financial/cockpit/settings",
    async (
      request: FastifyRequest<{ Body: UpdateCockpitSettingsInput }>,
      reply: FastifyReply,
    ) => {
      try {
        const updated = await service.updateSettings(request.body || {});
        return reply.code(200).send(updated);
      } catch (err: unknown) {
        return reply.code(500).send({
          status: "error",
          message: "Erro ao atualizar configurações do cockpit",
        });
      }
    },
  );
}
