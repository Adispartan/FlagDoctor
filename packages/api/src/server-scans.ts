import path from 'node:path';
import { z } from 'zod';
import {
  errorMessage,
  LocalProvider,
  redact,
  runDiagnosticScan,
  type FlagdoctorConfig,
} from '@flagdoctor/core';
import { decryptSecret } from './crypto.js';
import { isHttpError, publicScan, type ServerScanContext } from './scan-routes.js';
import { cloneRepository as defaultClone, type CloneRepository } from './remote-source.js';

/**
 * Server-side scans of saved codebases. Node only: needs the filesystem, git and tree-sitter,
 * none of which exist on Cloudflare Workers.
 */
export function createServerScanRegistrar(
  cloneRepository: CloneRepository = defaultClone,
): (context: ServerScanContext) => void {
  return (context) => {
    const { app, config, store, bodyOf, requireCsrf, projectContext, saveScan, scansBase } =
      context;
    const fail: (statusCode: number, message: string) => never = context.fail;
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
          const clone = await cloneRepository({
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
  };
}
