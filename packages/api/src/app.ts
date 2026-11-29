import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { z, ZodError } from 'zod';
import { DEFAULT_GROQ_MODEL, FlagsmithDiscovery, type FetchLike } from '@flagdoctor/core/server';
import type { ApiConfig } from './config.js';
import { isOAuthEnabled } from './config.js';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  hashToken,
  newId,
  randomToken,
  verifyPassword,
} from './crypto.js';
import {
  buildAuthorizeUrl,
  exchangeAuthorizationCode,
  fetchProviderIdentity,
  fetchProviderRepositories,
  ProviderAuthError,
} from './oauth.js';
import { createHttpApp, type HttpApp, type HttpReply, type HttpRequest } from './http.js';
import { registerScanRoutes, type ServerScanContext } from './scan-routes.js';
import type { Store, User, Workspace, Role, OAuthProvider } from './store-types.js';

const SESSION_COOKIE = 'fd_session';
const CSRF_COOKIE = 'fd_csrf';
const SESSION_MAX_MS = 12 * 60 * 60 * 1000;
const DEVICE_MAX_MS = 10 * 60 * 1000;

class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    /** Stable machine-readable reason the web app can branch on. */
    readonly code: string = 'request_failed',
  ) {
    super(message);
  }
}

function fail(statusCode: number, message: string, code?: string): never {
  throw new HttpError(statusCode, message, code);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (!name) continue;
    result[name] = decodeURIComponent(rest.join('=') ?? '');
  }
  return result;
}

function cookieValue(request: HttpRequest, name: string): string | undefined {
  return parseCookies(request.headers.cookie)[name];
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function roleRank(role: Role): number {
  return { owner: 3, admin: 2, member: 1, viewer: 0 }[role];
}

function bodyOf<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  return schema.parse(body);
}

function paramsOf(request: HttpRequest): Record<string, string> {
  return request.params as Record<string, string>;
}

function queryOf(request: HttpRequest): Record<string, string | undefined> {
  return request.query as Record<string, string | undefined>;
}

function param(request: HttpRequest, name: string): string {
  const value = paramsOf(request)[name];
  if (!value) fail(400, `Missing ${name}`);
  return value;
}

export interface AppOptions {
  readonly config: ApiConfig;
  readonly store: Store;
  readonly fetchImpl?: FetchLike;
  /** Node-only server-side scans (local folders, git clones); omitted on Cloudflare Workers. */
  readonly registerServerScans?: (context: ServerScanContext) => void;
}

export function buildApp(options: AppOptions): HttpApp {
  const { config, store } = options;
  // Cookie-based auth needs credentialed requests from the configured web origin.
  const app = createHttpApp({ corsOrigin: config.webOrigin });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      reply
        .code(400)
        .send({ error: { code: 'invalid_payload', message: 'Invalid request payload' } });
      return;
    }
    if (error instanceof HttpError) {
      reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } });
      return;
    }
    const candidate =
      typeof error === 'object' && error !== null && 'statusCode' in error
        ? (error as { statusCode?: unknown }).statusCode
        : undefined;
    const status = typeof candidate === 'number' && candidate < 500 ? candidate : 500;
    reply
      .code(status)
      .send({ error: { code: 'internal_error', message: 'Request could not be completed' } });
  });

  async function requireAuth(request: HttpRequest): Promise<User> {
    const token = cookieValue(request, SESSION_COOKIE);
    if (!token) fail(401, 'Sign in required');
    const session = await store.findSessionByTokenHash(hashToken(token));
    if (!session || session.revokedAt !== null || Date.parse(session.expiresAt) <= Date.now()) {
      fail(401, 'Session expired or revoked');
    }
    const user = await store.findUserById(session.userId);
    if (!user || user.disabledAt !== null) fail(401, 'Account unavailable');
    return user;
  }

  function requireCsrf(request: HttpRequest): void {
    const header = request.headers['x-csrf-token'];
    const cookie = cookieValue(request, CSRF_COOKIE);
    const provided = Array.isArray(header) ? header[0] : header;
    if (!provided || !cookie || !constantTimeEqual(provided, cookie))
      fail(403, 'Invalid CSRF token');
  }

  async function requireMembership(
    workspaceId: string,
    user: User,
    minimumRole: Role = 'member',
  ): Promise<void> {
    const membership = await store.findMembership(workspaceId, user.id);
    if (!membership || roleRank(membership.role) < roleRank(minimumRole)) {
      fail(403, 'Workspace access denied');
    }
  }

  async function projectContext(
    request: HttpRequest,
    minimumRole: Role = 'member',
  ): Promise<{ workspaceId: string; projectId: string; user: User }> {
    const user = await requireAuth(request);
    const workspaceId = param(request, 'workspaceId');
    const projectId = param(request, 'projectId');
    if (!workspaceId || !projectId) fail(400, 'Missing workspace or project id');
    await requireMembership(workspaceId, user, minimumRole);
    const project = await store.findProject(workspaceId, projectId);
    if (!project || project.archivedAt !== null) fail(404, 'Project not found');
    return { workspaceId, projectId, user };
  }

  async function issueSession(reply: HttpReply, userId: string): Promise<string> {
    const sessionToken = randomToken();
    const csrfToken = randomToken();
    const now = Date.now();
    await store.createSession({
      id: newId(),
      userId,
      tokenHash: hashToken(sessionToken),
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_MAX_MS).toISOString(),
      revokedAt: null,
    });
    reply.header('Set-Cookie', [
      `${SESSION_COOKIE}=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Secure=${config.webOrigin.startsWith('https://')}`,
      `${CSRF_COOKIE}=${csrfToken}; Path=/; SameSite=Lax; Secure=${config.webOrigin.startsWith('https://')}`,
    ]);
    return csrfToken;
  }

  function clearSession(reply: HttpReply): void {
    reply.header('Set-Cookie', [
      `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax`,
      `${CSRF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`,
    ]);
  }

  app.get('/api/v1/health', async () => ({ status: 'ok' }));

  app.post('/api/v1/auth/invitations/accept', async (request, reply) => {
    const input = bodyOf(
      z.object({ token: z.string().min(1), name: z.string().min(1), password: z.string().min(8) }),
      request.body,
    );
    const invitation = await store.findInvitationByTokenHash(hashToken(input.token));
    if (
      !invitation ||
      invitation.acceptedAt !== null ||
      Date.parse(invitation.expiresAt) <= Date.now()
    ) {
      fail(400, 'Invitation is invalid or expired');
    }
    const email = invitation.email.toLowerCase();
    let user = await store.findUserByEmail(email);
    if (!user) {
      user = await store.createUser({
        id: newId(),
        email,
        passwordHash: await hashPassword(input.password),
        displayName: input.name,
        createdAt: new Date().toISOString(),
        disabledAt: null,
      });
    } else if (!(await verifyPassword(user.passwordHash, input.password))) {
      fail(401, 'An account with this email already exists');
    }
    await store.acceptInvitation(invitation.id, user.id);
    const csrfToken = await issueSession(reply, user.id);
    await store.createAuditEvent({
      workspaceId: invitation.workspaceId,
      actorId: user.id,
      eventType: 'invitation.accepted',
      targetType: 'user',
      targetId: user.id,
    });
    return { user: { id: user.id, email: user.email, displayName: user.displayName }, csrfToken };
  });

  app.post('/api/v1/auth/signup', async (request, reply) => {
    const input = bodyOf(
      z.object({
        name: z.string().trim().min(1),
        email: z.string().email(),
        password: z.string().min(8),
      }),
      request.body,
    );
    const email = input.email.toLowerCase();
    if (await store.findUserByEmail(email)) {
      fail(409, 'An account with this email already exists');
    }
    const now = new Date().toISOString();
    const user: User = {
      id: newId(),
      email,
      passwordHash: await hashPassword(input.password),
      displayName: input.name,
      createdAt: now,
      disabledAt: null,
    };
    const workspace: Workspace = {
      id: newId(),
      name: `${input.name}'s workspace`,
      createdAt: now,
    };
    // User and first workspace (with owner membership) are created atomically.
    await store.createUserWithWorkspace(user, workspace);
    await store.createAuditEvent({
      workspaceId: workspace.id,
      actorId: user.id,
      eventType: 'workspace.created',
      targetType: 'workspace',
      targetId: workspace.id,
    });
    const csrfToken = await issueSession(reply, user.id);
    return {
      user: { id: user.id, email: user.email, displayName: user.displayName },
      workspace: { id: workspace.id, name: workspace.name, createdAt: workspace.createdAt },
      csrfToken,
    };
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const input = bodyOf(
      z.object({ email: z.string().email(), password: z.string().min(1) }),
      request.body,
    );
    const user = await store.findUserByEmail(input.email);
    if (
      !user ||
      user.disabledAt !== null ||
      !(await verifyPassword(user.passwordHash, input.password))
    ) {
      fail(401, 'Invalid email or password');
    }
    const csrfToken = await issueSession(reply, user.id);
    return { user: { id: user.id, email: user.email, displayName: user.displayName }, csrfToken };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const token = cookieValue(request, SESSION_COOKIE);
    if (token) {
      const session = await store.findSessionByTokenHash(hashToken(token));
      if (session && session.revokedAt === null) await store.revokeSession(session.id);
    }
    clearSession(reply);
    return { ok: true };
  });

  app.get('/api/v1/auth/me', async (request) => {
    const user = await requireAuth(request);
    return {
      user: { id: user.id, email: user.email, displayName: user.displayName },
      workspaces: await store.listWorkspaces(user.id),
    };
  });

  app.post('/api/v1/workspaces', async (request) => {
    const user = await requireAuth(request);
    requireCsrf(request);
    const input = bodyOf(z.object({ name: z.string().min(1) }), request.body);
    const workspace = {
      id: newId(),
      name: input.name,
      createdAt: new Date().toISOString(),
    };
    await store.createWorkspace(workspace, user.id);
    await store.createAuditEvent({
      workspaceId: workspace.id,
      actorId: user.id,
      eventType: 'workspace.created',
      targetType: 'workspace',
      targetId: workspace.id,
    });
    return workspace;
  });

  app.get('/api/v1/workspaces', async (request) => {
    const user = await requireAuth(request);
    return { workspaces: await store.listWorkspaces(user.id) };
  });

  app.post('/api/v1/workspaces/:workspaceId/invitations', async (request) => {
    const user = await requireAuth(request);
    requireCsrf(request);
    const workspaceId = param(request, 'workspaceId');
    await requireMembership(workspaceId, user, 'admin');
    const input = bodyOf(
      z.object({ email: z.string().email(), role: z.enum(['admin', 'member', 'viewer']) }),
      request.body,
    );
    const token = randomToken();
    await store.createInvitation({
      id: newId(),
      workspaceId,
      email: input.email.toLowerCase(),
      role: input.role,
      tokenHash: hashToken(token),
      invitedBy: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      acceptedAt: null,
    });
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'invitation.created',
      targetType: 'invitation',
      targetId: input.email.toLowerCase(),
    });
    return { invitationToken: token };
  });

  app.get('/api/v1/workspaces/:workspaceId/projects', async (request) => {
    const user = await requireAuth(request);
    const workspaceId = param(request, 'workspaceId');
    await requireMembership(workspaceId, user);
    return { projects: await store.listProjects(workspaceId) };
  });

  app.post('/api/v1/workspaces/:workspaceId/projects', async (request) => {
    const user = await requireAuth(request);
    requireCsrf(request);
    const workspaceId = param(request, 'workspaceId');
    await requireMembership(workspaceId, user);
    const input = bodyOf(z.object({ name: z.string().min(1) }), request.body);
    const project = {
      id: newId(),
      workspaceId,
      name: input.name,
      createdBy: user.id,
      createdAt: new Date().toISOString(),
      archivedAt: null,
    };
    await store.createProject(project);
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'project.created',
      targetType: 'project',
      targetId: project.id,
    });
    return project;
  });

  app.post(
    '/api/v1/workspaces/:workspaceId/projects/:projectId/flagsmith/discover',
    async (request) => {
      const { user } = await projectContext(request);
      requireCsrf(request);
      const input = bodyOf(
        z.object({
          baseUrl: z.string().url(),
          token: z.string().min(1),
        }),
        request.body,
      );
      void user;
      const discovery = new FlagsmithDiscovery({
        baseUrl: input.baseUrl,
        token: input.token,
        fetchImpl: options.fetchImpl,
      });
      const projects = await discovery.listProjects();
      const environmentsByProject: Record<
        string,
        Array<{ id: number; name: string; apiKey: string }>
      > = {};
      for (const candidate of projects.slice(0, 20)) {
        environmentsByProject[String(candidate.id)] = await discovery.listEnvironments(
          candidate.id,
        );
      }
      return { projects, environmentsByProject };
    },
  );

  app.post('/api/v1/workspaces/:workspaceId/projects/:projectId/flagsmith', async (request) => {
    const { workspaceId, projectId, user } = await projectContext(request, 'admin');
    requireCsrf(request);
    const input = bodyOf(
      z.object({
        baseUrl: z.string().url(),
        token: z.string().min(1),
        projectRef: z.string().min(1),
        environments: z
          .array(z.object({ alias: z.string().min(1), environment: z.string().min(1) }))
          .min(1),
      }),
      request.body,
    );
    const discovery = new FlagsmithDiscovery({
      baseUrl: input.baseUrl,
      token: input.token,
      fetchImpl: options.fetchImpl,
    });
    const projects = await discovery.listProjects();
    const selected = projects.find(
      (candidate) =>
        String(candidate.id) === input.projectRef || candidate.name === input.projectRef,
    );
    if (!selected) fail(400, 'Flagsmith project was not found');
    const environments = await discovery.listEnvironments(selected.id);
    const known = new Set(
      environments.flatMap((environment) => [environment.name, environment.apiKey]),
    );
    if (input.environments.some((mapping) => !known.has(mapping.environment))) {
      fail(400, 'An environment alias refers to an unknown Flagsmith environment');
    }
    const now = new Date().toISOString();
    await store.upsertFlagsmithConnection({
      id: newId(),
      projectId,
      baseUrl: input.baseUrl,
      projectRef: String(selected.id),
      encryptedToken: encryptSecret(input.token, config.credentialEncryptionKey),
      tokenFingerprint: hashToken(input.token),
      status: 'active',
      createdBy: user.id,
      createdAt: now,
      revokedAt: null,
    });
    await store.upsertEnvironmentMappings(
      projectId,
      input.environments.map((mapping) => ({
        id: newId(),
        projectId,
        alias: mapping.alias,
        flagsmithEnvironment: mapping.environment,
      })),
    );
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'flagsmith.connected',
      targetType: 'project',
      targetId: projectId,
      metadata: { project: selected.name },
    });
    return { ok: true, project: { id: selected.id, name: selected.name } };
  });

  app.delete('/api/v1/workspaces/:workspaceId/projects/:projectId/flagsmith', async (request) => {
    const { workspaceId, projectId, user } = await projectContext(request, 'admin');
    requireCsrf(request);
    await store.revokeFlagsmithConnection(projectId);
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'flagsmith.revoked',
      targetType: 'project',
      targetId: projectId,
    });
    return { ok: true };
  });

  app.post(
    '/api/v1/workspaces/:workspaceId/projects/:projectId/oauth/:provider/start',
    async (request) => {
      const { projectId, user } = await projectContext(request);
      requireCsrf(request);
      const provider = param(request, 'provider');
      if (provider !== 'github' && provider !== 'gitlab') fail(400, 'Unsupported OAuth provider');
      if (!isOAuthEnabled(config, provider)) fail(503, `${provider} OAuth is not configured`);
      const state = randomToken();
      await store.createOAuthState({
        id: newId(),
        projectId,
        userId: user.id,
        provider,
        stateHash: hashToken(state),
        redirectUri: `${config.apiPublicUrl.replace(/\/+$/, '')}/api/v1/oauth/${provider}/callback`,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        consumedAt: null,
      });
      return { authorizeUrl: buildAuthorizeUrl(config, provider, state) };
    },
  );

  app.get('/api/v1/oauth/:provider/callback', async (request, reply) => {
    const provider = param(request, 'provider');
    if (provider !== 'github' && provider !== 'gitlab') fail(400, 'Unsupported OAuth provider');
    const query = queryOf(request);
    if (!query.code || !query.state) fail(400, 'OAuth callback is missing code or state');
    const state = await store.consumeOAuthState(hashToken(query.state));
    if (!state || state.provider !== provider) fail(400, 'OAuth state is invalid or expired');
    if (!isOAuthEnabled(config, provider)) fail(503, `${provider} OAuth is not configured`);
    const token = await exchangeAuthorizationCode(config, provider, query.code, options.fetchImpl);
    const identity = await fetchProviderIdentity(config, provider, token, options.fetchImpl);
    await store.upsertOAuthConnection({
      id: newId(),
      projectId: state.projectId,
      provider,
      providerAccountId: identity.id,
      encryptedToken: encryptSecret(token, config.credentialEncryptionKey),
      tokenFingerprint: hashToken(token),
      scopes: config[provider].scopes,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    });
    const workspaceId = await store.findWorkspaceIdForProject(state.projectId);
    await store.createAuditEvent({
      workspaceId,
      actorId: state.userId,
      eventType: 'oauth.connected',
      targetType: 'project',
      targetId: state.projectId,
      metadata: { provider },
    });
    reply.redirect(
      `${config.webOrigin.replace(/\/+$/, '')}/onboarding/project?connected=${provider}&projectId=${encodeURIComponent(state.projectId)}`,
    );
  });

  app.get('/api/v1/workspaces/:workspaceId/projects/:projectId/oauth', async (request) => {
    const { projectId } = await projectContext(request);
    const connections = await store.listOAuthConnections(projectId);
    return {
      connections: connections.map((connection) => ({
        id: connection.id,
        provider: connection.provider,
        providerAccountId: connection.providerAccountId,
        scopes: connection.scopes,
        revoked: connection.revokedAt !== null,
      })),
    };
  });

  app.delete(
    '/api/v1/workspaces/:workspaceId/projects/:projectId/oauth/:provider',
    async (request) => {
      const { workspaceId, projectId, user } = await projectContext(request, 'admin');
      requireCsrf(request);
      const provider = param(request, 'provider');
      if (provider !== 'github' && provider !== 'gitlab') fail(400, 'Unsupported OAuth provider');
      await store.revokeOAuthConnection(projectId, provider);
      await store.createAuditEvent({
        workspaceId,
        actorId: user.id,
        eventType: 'oauth.revoked',
        targetType: 'project',
        targetId: projectId,
        metadata: { provider },
      });
      return { ok: true };
    },
  );

  app.get('/api/v1/workspaces/:workspaceId/projects/:projectId/repositories', async (request) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    const { provider } = queryOf(request);
    if (provider !== 'github' && provider !== 'gitlab') fail(400, 'Unsupported provider');
    const connection = await store.findOAuthConnection(projectId, provider);
    if (!connection) fail(409, 'Connect the provider first');
    const label = provider === 'github' ? 'GitHub' : 'GitLab';
    const reconnect = async (reason: string): Promise<never> => {
      // The saved token is unusable: retire it so the UI offers "Connect" instead of failing again.
      await store.revokeOAuthConnection(projectId, provider);
      await store.createAuditEvent({
        workspaceId,
        actorId: user.id,
        eventType: 'oauth.expired',
        targetType: 'project',
        targetId: projectId,
        metadata: { provider, reason },
      });
      return fail(
        409,
        `${label} no longer accepts the saved connection (it was revoked or expired). Reconnect ${label} to continue.`,
        'oauth_reauth_required',
      );
    };

    let token: string;
    try {
      token = decryptSecret(connection.encryptedToken, config.credentialEncryptionKey);
    } catch {
      return reconnect('undecryptable');
    }
    try {
      return {
        repositories: await fetchProviderRepositories(config, provider, token, options.fetchImpl),
      };
    } catch (error) {
      if (error instanceof ProviderAuthError) return reconnect('rejected');
      return fail(
        502,
        `Could not list ${label} repositories right now. Try again in a moment.`,
        'provider_unavailable',
      );
    }
  });

  app.post('/api/v1/workspaces/:workspaceId/projects/:projectId/codebases', async (request) => {
    const { workspaceId, projectId, user } = await projectContext(request);
    requireCsrf(request);
    const input = bodyOf(
      z.object({
        repositories: z.array(
          z.object({
            id: z.string().min(1),
            fullName: z.string().min(1),
            provider: z.enum(['github', 'gitlab']).optional(),
          }),
        ),
        localPaths: z.array(z.string().min(1)).default([]),
      }),
      request.body,
    );
    for (const repository of input.repositories) {
      const provider: OAuthProvider =
        repository.provider ?? (repository.fullName.includes('/') ? 'github' : 'gitlab');
      await store.createCodebase({
        id: newId(),
        projectId,
        provider,
        externalRepoId: repository.id,
        displayName: repository.fullName,
        createdAt: new Date().toISOString(),
        createdBy: user.id,
      });
    }
    for (const localPath of input.localPaths) {
      if (pathEscapes(localPath))
        fail(400, 'Local path must be relative and stay inside the project');
      await store.createCodebase({
        id: newId(),
        projectId,
        provider: 'local',
        externalRepoId: localPath,
        displayName: localPath,
        createdAt: new Date().toISOString(),
        createdBy: user.id,
      });
    }
    await store.createAuditEvent({
      workspaceId,
      actorId: user.id,
      eventType: 'codebases.selected',
      targetType: 'project',
      targetId: projectId,
      metadata: { count: input.repositories.length + input.localPaths.length },
    });
    return { ok: true };
  });

  app.get('/api/v1/workspaces/:workspaceId/projects/:projectId/summary', async (request) => {
    const { projectId } = await projectContext(request);
    const flagsmith = await store.findFlagsmithConnection(projectId);
    const oauth = await store.listOAuthConnections(projectId);
    return {
      flagsmith: flagsmith
        ? {
            baseUrl: flagsmith.baseUrl,
            projectRef: flagsmith.projectRef,
            status: flagsmith.status,
            environments: await store.listEnvironmentMappings(projectId),
          }
        : null,
      oauth: oauth.map((connection) => ({
        provider: connection.provider,
        providerAccountId: connection.providerAccountId,
        revoked: connection.revokedAt !== null,
      })),
      codebases: await store.listCodebases(projectId),
      flagsmithSignupUrl: config.flagsmithSignupUrl,
      oauthConfigured: {
        github: isOAuthEnabled(config, 'github'),
        gitlab: isOAuthEnabled(config, 'gitlab'),
      },
      // Whether AI analysis is available. The key itself never leaves the server.
      ai: { configured: config.groqApiKey !== '', model: config.groqModel || DEFAULT_GROQ_MODEL },
      // Server-side scans of local/git codebases need Node; the Worker build reports false.
      serverScans: options.registerServerScans !== undefined,
    };
  });

  app.get('/api/v1/workspaces/:workspaceId/projects/:projectId/audit', async (request) => {
    const { workspaceId } = await projectContext(request);
    return { events: await store.listAuditEvents(workspaceId) };
  });

  // CLI device flow -------------------------------------------------------
  app.post('/api/v1/cli/device/authorize', async () => {
    const code = randomToken(18);
    await store.createDeviceAuthorization({
      id: newId(),
      codeHash: hashToken(code),
      userId: null,
      workspaceId: null,
      projectId: null,
      expiresAt: new Date(Date.now() + DEVICE_MAX_MS).toISOString(),
      authorizedAt: null,
      cliTokenHash: null,
      encryptedCliToken: null,
      revokedAt: null,
    });
    return {
      code,
      verificationUri: `${config.webOrigin.replace(/\/+$/, '')}/device`,
      // Opens the approval page with the code already filled in.
      verificationUriComplete: `${config.webOrigin.replace(/\/+$/, '')}/device?code=${encodeURIComponent(code)}`,
      interval: 5,
      expiresIn: DEVICE_MAX_MS / 1000,
    };
  });

  app.post('/api/v1/cli/device/confirm', async (request) => {
    const user = await requireAuth(request);
    requireCsrf(request);
    const input = bodyOf(
      z.object({
        code: z.string().min(1),
        workspaceId: z.string().min(1),
        projectId: z.string().min(1),
      }),
      request.body,
    );
    await requireMembership(input.workspaceId, user);
    const project = await store.findProject(input.workspaceId, input.projectId);
    if (!project) fail(404, 'Project not found');
    const device = await store.findDeviceAuthorization(hashToken(input.code));
    if (!device || device.revokedAt !== null || Date.parse(device.expiresAt) <= Date.now()) {
      fail(400, 'Device code is invalid or expired');
    }
    const cliToken = randomToken();
    await store.authorizeDevice(
      device.id,
      user.id,
      input.workspaceId,
      input.projectId,
      hashToken(cliToken),
      encryptSecret(cliToken, config.credentialEncryptionKey),
    );
    await store.createCliToken({
      id: newId(),
      tokenHash: hashToken(cliToken),
      userId: user.id,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    });
    await store.createAuditEvent({
      workspaceId: input.workspaceId,
      actorId: user.id,
      eventType: 'cli.authorized',
      targetType: 'project',
      targetId: input.projectId,
    });
    return { ok: true };
  });

  app.post('/api/v1/cli/device/token', async (request) => {
    const input = bodyOf(z.object({ code: z.string().min(1) }), request.body);
    const device = await store.findDeviceAuthorization(hashToken(input.code));
    if (!device || device.revokedAt !== null || Date.parse(device.expiresAt) <= Date.now()) {
      fail(400, 'Device code is invalid or expired');
    }
    if (!device.authorizedAt || !device.encryptedCliToken) {
      return { status: 'pending' as const };
    }
    const cliToken = decryptSecret(device.encryptedCliToken, config.credentialEncryptionKey);
    // Returning the opaque credential consumes the one-time device code.
    await store.revokeDeviceAuthorization(device.id);
    return {
      status: 'complete' as const,
      token: cliToken,
      workspaceId: device.workspaceId,
      projectId: device.projectId,
    };
  });

  app.get('/api/v1/cli/me', async (request) => {
    const authorization = request.headers.authorization ?? '';
    const match = /^Bearer\s+(.+)$/.exec(authorization);
    if (!match?.[1]) fail(401, 'CLI credential required');
    const credential = await store.findCliToken(hashToken(match[1]));
    if (!credential) fail(401, 'CLI credential is invalid or revoked');
    const user = await store.findUserById(credential.userId);
    const project = await store.findProject(credential.workspaceId, credential.projectId);
    return {
      user: user ? { id: user.id, email: user.email, displayName: user.displayName } : null,
      workspaceId: credential.workspaceId,
      projectId: credential.projectId,
      projectName: project?.name ?? null,
      oauth: (await store.listOAuthConnections(credential.projectId)).map((connection) => ({
        provider: connection.provider,
        revoked: connection.revokedAt !== null,
      })),
      codebases: await store.listCodebases(credential.projectId),
      flagsmith: (await store.findFlagsmithConnection(credential.projectId))
        ? { connected: true }
        : { connected: false },
    };
  });

  registerScanRoutes({
    app,
    config,
    store,
    fetchImpl: options.fetchImpl,
    registerServerScans: options.registerServerScans,
    fail,
    bodyOf,
    param,
    query: queryOf,
    requireCsrf,
    projectContext,
    pathEscapes,
  });

  return app;
}

function pathEscapes(value: string): boolean {
  return value.includes('..') || path.isAbsolute(value);
}
