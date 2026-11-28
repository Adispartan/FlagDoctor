import path from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  analyzeReport,
  errorMessage,
  GroqAdapterError,
  GroqClient,
  LocalProvider,
  redact,
  runDiagnosticScan,
  scanReportSchema,
  type FetchLike,
  type FlagdoctorConfig,
  type ScanReport,
} from '@flagdoctor/core';
import type { ApiConfig } from './config.js';
import { decryptSecret, hashToken, newId } from './crypto.js';
import type { CloneRepository } from './remote-source.js';
import type {
  Role,
  ScanKind,
  ScanRecord,
  ScanSource,
  ScanSummaryRecord,
  Store,
  User,
} from './store-types.js';
import { toScanSummary } from './store-types.js';

/** Helpers owned by buildApp that the scan routes reuse, so auth rules stay in one place. */
export interface ScanRouteContext {
  readonly app: FastifyInstance;
  readonly config: ApiConfig;
  readonly store: Store;
  readonly fetchImpl?: FetchLike;
  readonly cloneRepository: CloneRepository;
  fail(statusCode: number, message: string): never;
  bodyOf<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T>;
  param(request: FastifyRequest, name: string): string;
  query(request: FastifyRequest): Record<string, string | undefined>;
  requireCsrf(request: FastifyRequest): void;
  projectContext(
    request: FastifyRequest,
    minimumRole?: Role,
  ): Promise<{ workspaceId: string; projectId: string; user: User }>;
  pathEscapes(value: string): boolean;
}

const environmentsSchema = z.record(z.string().min(1), z.string().min(1));

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function publicScan(scan: ScanSummaryRecord): ScanSummaryRecord {
  return { ...scan, createdAt: toIso(scan.createdAt) };
}

function isHttpError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'statusCode' in error;
}

/** Scans, dependency maps and project config shared by the CLI, API and web app. */
export function registerScanRoutes(context: ScanRouteContext): void {
  const { app, config, store, bodyOf, param, query, requireCsrf, projectContext } = context;
  // Explicit annotation lets TypeScript narrow after calls that never return.
  const fail: (statusCode: number, message: string) => never = context.fail;

  async function requireCliCredential(
    request: FastifyRequest,
  ): Promise<{ userId: string; workspaceId: string; projectId: string }> {
    const match = /^Bearer\s+(.+)$/.exec(request.headers.authorization ?? '');
    if (!match?.[1]) fail(401, 'CLI credential required');
    const credential = await store.findCliToken(hashToken(match[1]));
    if (!credential) fail(401, 'CLI credential is invalid or revoked');
    return {
      userId: credential.userId,
      workspaceId: credential.workspaceId,
      projectId: credential.projectId,
    };
  }

  async function saveScan(input: {
    projectId: string;
    userId: string;
    kind: ScanKind;
    source: ScanSource;
    report: ScanReport;
  }): Promise<ScanSummaryRecord> {
    const { report } = input;
    const record: ScanRecord = {
      id: newId(),
      projectId: input.projectId,
      createdBy: input.userId,
      kind: input.kind,
      source: input.source,
      environment: report.environment,
      status: report.status,
      repository: report.repository,
      commit: report.commit,
      flagCount: report.dependencies.length,
      errors: report.summary.errors,
      warnings: report.summary.warnings,
      info: report.summary.info,
      total: report.summary.total,
      scannedFiles: report.summary.scannedFiles,
      skippedFiles: report.summary.skippedFiles,
      createdAt: new Date().toISOString(),
      report,
    };
    await store.createScan(record);
    return toScanSummary(record);
  }

  // CLI (bearer credential) ------------------------------------------------

  app.post('/api/v1/cli/scans', { bodyLimit: 25 * 1024 * 1024 }, async (request, reply) => {
    const credential = await requireCliCredential(request);
    const input = bodyOf(
      z.object({
        kind: z.enum(['scan', 'graph', 'analyze']).default('scan'),
        report: scanReportSchema,
      }),
      request.body,
    );
    const summary = await saveScan({
      projectId: credential.projectId,
      userId: credential.userId,
      kind: input.kind,
      source: 'cli',
      report: input.report,
    });
    await store.createAuditEvent({
      workspaceId: credential.workspaceId,
      actorId: credential.userId,
      eventType: `cli.${input.kind}`,
      targetType: 'project',
      targetId: credential.projectId,
      metadata: {
        scanId: summary.id,
        environment: summary.environment,
        status: summary.status,
        total: summary.total,
      },
    });
    reply.code(201);
    return { scan: publicScan(summary) };
  });

  app.get('/api/v1/cli/project-config', async (request) => {
    const credential = await requireCliCredential(request);
    const flagsmith = await store.findFlagsmithConnection(credential.projectId);
    const mappings = await store.listEnvironmentMappings(credential.projectId);
    const project = await store.findProject(credential.workspaceId, credential.projectId);
    return {
      projectName: project?.name ?? null,
      flagsmith: flagsmith
        ? { baseUrl: flagsmith.baseUrl, projectRef: flagsmith.projectRef }
        : null,
      environments: Object.fromEntries(
        mappings.map((mapping) => [mapping.alias, mapping.flagsmithEnvironment]),
      ),
      codebases: await store.listCodebases(credential.projectId),
    };
  });

  app.put('/api/v1/cli/project-config', async (request) => {
    const credential = await requireCliCredential(request);
    const input = bodyOf(
      z.object({
        environments: environmentsSchema.default({}),
        repositoryRoot: z.string().min(1).optional(),
      }),
      request.body,
    );
    const aliases = Object.entries(input.environments);
    if (aliases.length > 0) {
      // The store replaces the whole set, so merge with what the web app already saved.
      const merged = new Map(
        (await store.listEnvironmentMappings(credential.projectId)).map((mapping) => [
          mapping.alias,
          mapping.flagsmithEnvironment,
        ]),
      );
      for (const [alias, flagsmithEnvironment] of aliases) merged.set(alias, flagsmithEnvironment);
      await store.upsertEnvironmentMappings(
        credential.projectId,
        Array.from(merged, ([alias, flagsmithEnvironment]) => ({
          id: newId(),
          projectId: credential.projectId,
          alias,
          flagsmithEnvironment,
        })),
      );
    }
    if (input.repositoryRoot !== undefined) {
      if (context.pathEscapes(input.repositoryRoot)) {
        fail(400, 'Repository root must be relative and stay inside the workspace');
      }
      await store.createCodebase({
        id: newId(),
        projectId: credential.projectId,
        provider: 'local',
        externalRepoId: input.repositoryRoot,
        displayName: input.repositoryRoot,
        createdAt: new Date().toISOString(),
        createdBy: credential.userId,
      });
    }
    await store.createAuditEvent({
      workspaceId: credential.workspaceId,
      actorId: credential.userId,
      eventType: 'cli.init',
      targetType: 'project',
      targetId: credential.projectId,
      metadata: { environments: aliases.length, repositoryRoot: input.repositoryRoot ?? null },
    });
    return { ok: true };
  });

  // Web (session cookie) ---------------------------------------------------

  const scansBase = '/api/v1/workspaces/:workspaceId/projects/:projectId/scans';

  app.get(scansBase, async (request) => {
    const { projectId } = await projectContext(request);
    const limit = Math.min(Number(query(request).limit ?? 100) || 100, 200);
    return { scans: (await store.listScans(projectId, limit)).map(publicScan) };
  });

  app.get(`${scansBase}/:scanId`, async (request) => {
    const { projectId } = await projectContext(request);
    const scan = await store.findScan(projectId, param(request, 'scanId'));
    if (!scan) fail(404, 'Scan not found');
    const { report, ...summary } = scan;
    return { scan: publicScan(summary), report };
  });

  app.delete(`${scansBase}/:scanId`, async (request) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    requireCsrf(request);
    const scanId = param(request, 'scanId');
    if (!(await store.deleteScan(projectId, scanId))) fail(404, 'Scan not found');
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'scan.deleted',
      targetType: 'scan',
      targetId: scanId,
    });
    return { ok: true };
  });

  /**
   * Sends a stored scan (findings + flag dependency map) to the LLM and stores the result as a
   * new scan, so the original stays untouched. The Groq key is read from server config only.
   */
  app.post(`${scansBase}/:scanId/analyze`, async (request, reply) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    requireCsrf(request);
    if (config.groqApiKey === '') {
      fail(
        503,
        'AI analysis is not configured on this server (set GROQ_API_KEY and restart the API).',
      );
    }
    const stored = await store.findScan(projectId, param(request, 'scanId'));
    if (!stored) fail(404, 'Scan not found');
    const parsed = scanReportSchema.safeParse(stored.report);
    if (!parsed.success)
      fail(422, 'This scan cannot be analyzed: its report is not in a supported format.');
    if (parsed.data.status === 'failed') {
      fail(409, 'This scan failed, so there is no data to analyze. Run a new scan first.');
    }

    const client = new GroqClient({
      apiKey: config.groqApiKey,
      model: config.groqModel || undefined,
      fetchImpl: context.fetchImpl,
    });
    let analyzed;
    try {
      analyzed = await analyzeReport(parsed.data, client);
    } catch (error) {
      if (!(error instanceof GroqAdapterError)) throw error;
      // Messages are already redacted by the client; map the cause to a useful status.
      if (error.kind === 'rate_limited')
        fail(429, 'The AI provider is rate limiting requests. Try again shortly.');
      if (error.kind === 'timeout')
        fail(504, 'The AI provider took too long to answer. Try again.');
      if (error.kind === 'authentication')
        fail(502, 'The AI provider rejected the server credentials (check GROQ_API_KEY).');
      fail(502, `AI analysis failed: ${error.message}`);
    }

    const summary = await saveScan({
      projectId,
      userId: user.id,
      kind: 'analyze',
      source: 'web',
      report: analyzed.report,
    });
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'scan.analyzed',
      targetType: 'scan',
      targetId: summary.id,
      metadata: { basedOn: stored.id, model: analyzed.model, findings: analyzed.aiFindings.length },
    });
    reply.code(201);
    return {
      scan: publicScan(summary),
      analysis: {
        model: analyzed.model,
        summary: analyzed.summary,
        findings: analyzed.aiFindings.length,
      },
    };
  });

  /** Imports a report produced elsewhere (for example a CLI `--format json` file). */
  app.post(`${scansBase}/import`, { bodyLimit: 25 * 1024 * 1024 }, async (request, reply) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    requireCsrf(request);
    const input = bodyOf(z.object({ report: scanReportSchema }), request.body);
    const summary = await saveScan({
      projectId,
      userId: user.id,
      kind: 'scan',
      source: 'web',
      report: input.report,
    });
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'scan.imported',
      targetType: 'scan',
      targetId: summary.id,
    });
    reply.code(201);
    return { scan: publicScan(summary) };
  });

  app.delete(
    '/api/v1/workspaces/:workspaceId/projects/:projectId/codebases/:codebaseId',
    async (request) => {
      const { workspaceId, projectId, user } = await projectContext(request);
      requireCsrf(request);
      const codebaseId = param(request, 'codebaseId');
      if (!(await store.deleteCodebase(projectId, codebaseId))) fail(404, 'Codebase not found');
      await store.createAuditEvent({
        workspaceId,
        actorId: user.id,
        eventType: 'codebase.removed',
        targetType: 'codebase',
        targetId: codebaseId,
      });
      return { ok: true };
    },
  );

  /**
   * Server-side scan of a saved codebase. Local codebases are scanned in place;
   * GitHub/GitLab codebases are cloned into a temporary directory with the
   * project's encrypted OAuth token and removed after the scan.
   */
  app.post(`${scansBase}/run`, async (request, reply) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    requireCsrf(request);
    const input = bodyOf(
      z.object({ environment: z.string().min(1), codebaseId: z.string().min(1).optional() }),
      request.body,
    );
    const connection = await store.findFlagsmithConnection(projectId);
    if (!connection || connection.status === 'revoked') fail(409, 'Connect Flagsmith first');
    const mappings = await store.listEnvironmentMappings(projectId);
    const mapping = mappings.find((candidate) => candidate.alias === input.environment);
    if (!mapping) fail(400, `No Flagsmith environment is mapped to '${input.environment}'`);
    const codebases = await store.listCodebases(projectId);
    const codebase = input.codebaseId
      ? codebases.find((candidate) => candidate.id === input.codebaseId)
      : codebases[0];
    if (!codebase) fail(409, 'Add a codebase to scan from the server');
    if (
      codebase.provider !== 'local' &&
      codebase.provider !== 'github' &&
      codebase.provider !== 'gitlab'
    ) {
      fail(400, 'Unsupported codebase provider');
    }

    let root: string;
    let repository: string;
    let commit: string | null = null;
    let cleanup: (() => Promise<void>) | null = null;
    let remoteSecret: string | null = null;
    try {
      if (codebase.provider === 'local') {
        if (context.pathEscapes(codebase.externalRepoId)) fail(400, 'Local path is not allowed');
        const base = path.resolve(config.scanRoot);
        root = path.resolve(base, codebase.externalRepoId);
        if (root !== base && !root.startsWith(`${base}${path.sep}`)) {
          fail(400, 'Local path is outside the server scan root');
        }
        repository = codebase.displayName;
      } else {
        const oauth = await store.findOAuthConnection(projectId, codebase.provider);
        if (!oauth || oauth.revokedAt !== null) {
          fail(409, `Connect ${codebase.provider} to scan this codebase`);
        }
        remoteSecret = decryptSecret(oauth.encryptedToken, config.credentialEncryptionKey);
        const clone = await context.cloneRepository({
          provider: codebase.provider,
          fullName: codebase.displayName,
          token: remoteSecret,
          apiUrl: config[codebase.provider].apiUrl,
        });
        root = clone.root;
        cleanup = clone.cleanup;
        commit = clone.commit;
        repository = codebase.displayName;
      }

      const flagdoctorConfig: FlagdoctorConfig = {
        version: 1,
        repository: { root, include: [], exclude: [] },
        flagsmith: {
          baseUrl: connection.baseUrl,
          project: /^\d+$/.test(connection.projectRef)
            ? Number(connection.projectRef)
            : connection.projectRef,
          environments: Object.fromEntries(
            mappings.map((item) => [item.alias, item.flagsmithEnvironment]),
          ),
        },
      };
      const report = await runDiagnosticScan({
        provider: new LocalProvider({ root }),
        config: flagdoctorConfig,
        token: decryptSecret(connection.encryptedToken, config.credentialEncryptionKey),
        environment: input.environment,
        environmentKey: mapping.flagsmithEnvironment,
        repository,
        commit,
        fetchImpl: context.fetchImpl,
      });
      const summary = await saveScan({
        projectId,
        userId: user.id,
        kind: 'scan',
        source: 'web',
        report,
      });
      await store.createAuditEvent({
        workspaceId,
        actorId: user.id,
        eventType: 'scan.run',
        targetType: 'project',
        targetId: projectId,
        metadata: {
          scanId: summary.id,
          environment: input.environment,
          status: summary.status,
          provider: codebase.provider,
          repository,
        },
      });
      reply.code(201);
      return { scan: publicScan(summary) };
    } catch (error) {
      if (isHttpError(error)) throw error;
      if (codebase.provider !== 'local') {
        const detail = redact(errorMessage(error), remoteSecret ? [remoteSecret] : []);
        fail(502, `Remote scan failed: ${detail}`);
      }
      throw error;
    } finally {
      if (cleanup) await cleanup();
    }
  });

  /** Latest flag dependency map per environment, for the Flag Dependencies page. */
  app.get('/api/v1/workspaces/:workspaceId/projects/:projectId/dependencies', async (request) => {
    const { projectId } = await projectContext(request);
    const wanted = query(request).environment;
    const latest = new Map<string, ScanSummaryRecord>();
    for (const scan of await store.listScans(projectId, 200)) {
      if (scan.status === 'failed') continue;
      if (!latest.has(scan.environment)) latest.set(scan.environment, scan);
    }
    const environments = await Promise.all(
      Array.from(latest.values())
        .filter((scan) => !wanted || scan.environment === wanted)
        .map(async (scan) => {
          const full = await store.findScan(projectId, scan.id);
          const report = full?.report as ScanReport | undefined;
          return {
            environment: scan.environment,
            scanId: scan.id,
            createdAt: toIso(scan.createdAt),
            status: scan.status,
            dependencies: report?.dependencies ?? [],
          };
        }),
    );
    return { environments };
  });
}
