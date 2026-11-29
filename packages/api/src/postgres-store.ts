/** Any pg-compatible pool: `pg` on Node, `@neondatabase/serverless` on Cloudflare Workers. */
export interface SqlPool {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type QueryResultRow = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

import type {
  AuditEvent,
  CliToken,
  Codebase,
  DeviceAuthorization,
  EnvironmentMapping,
  FlagsmithConnection,
  Invitation,
  Membership,
  NewAuditEvent,
  OAuthConnection,
  OAuthProvider,
  OAuthState,
  ScanRecord,
  ScanSummaryRecord,
  Project,
  Session,
  Store,
  User,
  Workspace,
} from './store-types.js';

function rows<T extends QueryResultRow>(result: { rows: T[] }): T[] {
  return result.rows;
}

/** Production Store. All queries are parameterised; no dynamic SQL from user input. */
const SCAN_SUMMARY_COLUMNS = `id, project_id AS "projectId", created_by AS "createdBy", kind, source,
  environment, status, repository, commit_sha AS "commit", flag_count AS "flagCount", errors,
  warnings, info, total, scanned_files AS "scannedFiles", skipped_files AS "skippedFiles",
  created_at AS "createdAt"`;

export class PostgresStore implements Store {
  constructor(private readonly pool: SqlPool) {}

  private async query<T extends QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return rows<T>((await this.pool.query(text, params)) as { rows: T[] });
  }

  private async insertUser(user: User): Promise<void> {
    await this.query(
      `INSERT INTO users (id, email, password_hash, display_name, created_at, disabled_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        user.id,
        user.email.toLowerCase(),
        user.passwordHash,
        user.displayName,
        user.createdAt,
        user.disabledAt,
      ],
    );
  }

  async createUser(user: User): Promise<User> {
    await this.insertUser(user);
    return user;
  }

  async createUserWithWorkspace(user: User, workspace: Workspace): Promise<void> {
    await this.query('BEGIN');
    try {
      await this.insertUser(user);
      await this.insertWorkspace(workspace, user.id);
      await this.query('COMMIT');
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const result = await this.query<User>(
      `SELECT id, email, password_hash AS "passwordHash", display_name AS "displayName",
              created_at AS "createdAt", disabled_at AS "disabledAt"
       FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    return result[0] ?? null;
  }

  async findUserById(id: string): Promise<User | null> {
    const result = await this.query<User>(
      `SELECT id, email, password_hash AS "passwordHash", display_name AS "displayName",
              created_at AS "createdAt", disabled_at AS "disabledAt"
       FROM users WHERE id = $1`,
      [id],
    );
    return result[0] ?? null;
  }

  async createSession(session: Session): Promise<void> {
    await this.query(
      `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        session.id,
        session.userId,
        session.tokenHash,
        session.createdAt,
        session.expiresAt,
        session.revokedAt,
      ],
    );
  }

  async findSessionByTokenHash(tokenHash: string): Promise<Session | null> {
    const result = await this.query<Session>(
      `SELECT id, user_id AS "userId", token_hash AS "tokenHash", created_at AS "createdAt",
              expires_at AS "expiresAt", revoked_at AS "revokedAt"
       FROM sessions WHERE token_hash = $1`,
      [tokenHash],
    );
    return result[0] ?? null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.query(`UPDATE sessions SET revoked_at = now() WHERE id = $1`, [sessionId]);
  }

  private async insertWorkspace(workspace: Workspace, ownerId: string): Promise<void> {
    await this.query(`INSERT INTO workspaces (id, name, created_at) VALUES ($1,$2,$3)`, [
      workspace.id,
      workspace.name,
      workspace.createdAt,
    ]);
    await this.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1,$2,'owner')`,
      [workspace.id, ownerId],
    );
  }

  async createWorkspace(workspace: Workspace, ownerId: string): Promise<void> {
    await this.query('BEGIN');
    try {
      await this.insertWorkspace(workspace, ownerId);
      await this.query('COMMIT');
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async findMembership(workspaceId: string, userId: string): Promise<Membership | null> {
    const result = await this.query<Membership>(
      `SELECT workspace_id AS "workspaceId", user_id AS "userId", role
       FROM workspace_members WHERE workspace_id = $1 AND user_id = $2`,
      [workspaceId, userId],
    );
    return result[0] ?? null;
  }

  async listWorkspaces(userId: string): Promise<Workspace[]> {
    return this.query<Workspace>(
      `SELECT w.id, w.name, w.created_at AS "createdAt"
       FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id
       WHERE m.user_id = $1 ORDER BY w.created_at ASC`,
      [userId],
    );
  }

  async createInvitation(invitation: Invitation): Promise<void> {
    await this.query(
      `INSERT INTO invitations (id, workspace_id, email, role, token_hash, invited_by, expires_at, accepted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        invitation.id,
        invitation.workspaceId,
        invitation.email.toLowerCase(),
        invitation.role,
        invitation.tokenHash,
        invitation.invitedBy,
        invitation.expiresAt,
        invitation.acceptedAt,
      ],
    );
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<Invitation | null> {
    const result = await this.query<Invitation>(
      `SELECT id, workspace_id AS "workspaceId", email, role, token_hash AS "tokenHash",
              invited_by AS "invitedBy", expires_at AS "expiresAt", accepted_at AS "acceptedAt"
       FROM invitations WHERE token_hash = $1`,
      [tokenHash],
    );
    return result[0] ?? null;
  }

  async acceptInvitation(invitationId: string, userId: string): Promise<void> {
    const invitation = await this.query<{ workspaceId: string; role: string }>(
      `SELECT workspace_id AS "workspaceId", role FROM invitations WHERE id = $1`,
      [invitationId],
    );
    const target = invitation[0];
    if (!target) return;
    await this.query('BEGIN');
    try {
      await this.query(`UPDATE invitations SET accepted_at = now() WHERE id = $1`, [invitationId]);
      await this.query(
        `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1,$2,$3)
         ON CONFLICT (workspace_id, user_id) DO NOTHING`,
        [target.workspaceId, userId, target.role],
      );
      await this.query('COMMIT');
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async createProject(project: Project): Promise<void> {
    await this.query(
      `INSERT INTO projects (id, workspace_id, name, created_by, created_at, archived_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        project.id,
        project.workspaceId,
        project.name,
        project.createdBy,
        project.createdAt,
        project.archivedAt,
      ],
    );
  }

  async findProject(workspaceId: string, projectId: string): Promise<Project | null> {
    const result = await this.query<Project>(
      `SELECT id, workspace_id AS "workspaceId", name, created_by AS "createdBy",
              created_at AS "createdAt", archived_at AS "archivedAt"
       FROM projects WHERE id = $1 AND workspace_id = $2`,
      [projectId, workspaceId],
    );
    return result[0] ?? null;
  }

  async findWorkspaceIdForProject(projectId: string): Promise<string> {
    const result = await this.query<{ workspaceId: string }>(
      `SELECT workspace_id AS "workspaceId" FROM projects WHERE id = $1`,
      [projectId],
    );
    const project = result[0];
    if (!project) throw new Error('Project not found');
    return project.workspaceId;
  }

  async listProjects(workspaceId: string): Promise<Project[]> {
    return this.query<Project>(
      `SELECT id, workspace_id AS "workspaceId", name, created_by AS "createdBy",
              created_at AS "createdAt", archived_at AS "archivedAt"
       FROM projects WHERE workspace_id = $1 ORDER BY created_at ASC`,
      [workspaceId],
    );
  }

  async upsertEnvironmentMappings(
    projectId: string,
    mappings: EnvironmentMapping[],
  ): Promise<void> {
    await this.query('BEGIN');
    try {
      await this.query(`DELETE FROM environment_mappings WHERE project_id = $1`, [projectId]);
      for (const mapping of mappings) {
        await this.query(
          `INSERT INTO environment_mappings (id, project_id, alias, flagsmith_environment)
           VALUES ($1,$2,$3,$4)`,
          [mapping.id, projectId, mapping.alias, mapping.flagsmithEnvironment],
        );
      }
      await this.query('COMMIT');
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async listEnvironmentMappings(projectId: string): Promise<EnvironmentMapping[]> {
    return this.query<EnvironmentMapping>(
      `SELECT id, project_id AS "projectId", alias, flagsmith_environment AS "flagsmithEnvironment"
       FROM environment_mappings WHERE project_id = $1 ORDER BY alias`,
      [projectId],
    );
  }

  async upsertFlagsmithConnection(connection: FlagsmithConnection): Promise<void> {
    await this.query(
      `INSERT INTO flagsmith_connections
        (id, project_id, base_url, project_ref, encrypted_token, token_fingerprint, status, created_by, created_at, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (project_id) DO UPDATE SET
        base_url = EXCLUDED.base_url, project_ref = EXCLUDED.project_ref,
        encrypted_token = EXCLUDED.encrypted_token, token_fingerprint = EXCLUDED.token_fingerprint,
        status = EXCLUDED.status, revoked_at = EXCLUDED.revoked_at`,
      [
        connection.id,
        connection.projectId,
        connection.baseUrl,
        connection.projectRef,
        Buffer.from(connection.encryptedToken, 'utf8'),
        connection.tokenFingerprint,
        connection.status,
        connection.createdBy,
        connection.createdAt,
        connection.revokedAt,
      ],
    );
  }

  async findFlagsmithConnection(projectId: string): Promise<FlagsmithConnection | null> {
    const result = await this.query<FlagsmithConnection & { encrypted_token: Buffer }>(
      `SELECT id, project_id AS "projectId", base_url AS "baseUrl", project_ref AS "projectRef",
              encrypted_token, token_fingerprint AS "tokenFingerprint", status,
              created_by AS "createdBy", created_at AS "createdAt", revoked_at AS "revokedAt"
       FROM flagsmith_connections WHERE project_id = $1`,
      [projectId],
    );
    const connection = result[0];
    if (!connection) return null;
    const { encrypted_token, ...safe } = connection;
    return { ...safe, encryptedToken: encrypted_token.toString('utf8') };
  }

  async revokeFlagsmithConnection(projectId: string): Promise<void> {
    await this.query(
      `UPDATE flagsmith_connections SET status = 'revoked', revoked_at = now() WHERE project_id = $1`,
      [projectId],
    );
  }

  async upsertOAuthConnection(connection: OAuthConnection): Promise<void> {
    await this.query(
      `INSERT INTO oauth_connections
        (id, project_id, provider, provider_account_id, encrypted_token, token_fingerprint, scopes, created_at, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (project_id, provider, provider_account_id) DO UPDATE SET
        encrypted_token = EXCLUDED.encrypted_token, token_fingerprint = EXCLUDED.token_fingerprint,
        scopes = EXCLUDED.scopes, revoked_at = EXCLUDED.revoked_at`,
      [
        connection.id,
        connection.projectId,
        connection.provider,
        connection.providerAccountId,
        Buffer.from(connection.encryptedToken, 'utf8'),
        connection.tokenFingerprint,
        connection.scopes,
        connection.createdAt,
        connection.revokedAt,
      ],
    );
  }

  async listOAuthConnections(projectId: string): Promise<OAuthConnection[]> {
    const result = await this.query<OAuthConnection & { encrypted_token: Buffer }>(
      `SELECT id, project_id AS "projectId", provider, provider_account_id AS "providerAccountId",
              encrypted_token, token_fingerprint AS "tokenFingerprint", scopes,
              created_at AS "createdAt", revoked_at AS "revokedAt"
       FROM oauth_connections WHERE project_id = $1 ORDER BY created_at`,
      [projectId],
    );
    return result.map(({ encrypted_token, ...safe }) => ({
      ...safe,
      encryptedToken: encrypted_token.toString('utf8'),
    }));
  }

  async findOAuthConnection(
    projectId: string,
    provider: OAuthProvider,
  ): Promise<OAuthConnection | null> {
    const result = await this.query<OAuthConnection & { encrypted_token: Buffer }>(
      `SELECT id, project_id AS "projectId", provider, provider_account_id AS "providerAccountId",
              encrypted_token, token_fingerprint AS "tokenFingerprint", scopes,
              created_at AS "createdAt", revoked_at AS "revokedAt"
       FROM oauth_connections WHERE project_id = $1 AND provider = $2 AND revoked_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [projectId, provider],
    );
    const connection = result[0];
    if (!connection) return null;
    const { encrypted_token, ...safe } = connection;
    return { ...safe, encryptedToken: encrypted_token.toString('utf8') };
  }

  async revokeOAuthConnection(projectId: string, provider: OAuthProvider): Promise<void> {
    await this.query(
      `UPDATE oauth_connections SET revoked_at = now()
       WHERE project_id = $1 AND provider = $2 AND revoked_at IS NULL`,
      [projectId, provider],
    );
  }

  async createOAuthState(state: OAuthState): Promise<void> {
    await this.query(
      `INSERT INTO oauth_states (id, project_id, user_id, provider, state_hash, redirect_uri, expires_at, consumed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        state.id,
        state.projectId,
        state.userId,
        state.provider,
        state.stateHash,
        state.redirectUri,
        state.expiresAt,
        state.consumedAt,
      ],
    );
  }

  async consumeOAuthState(stateHash: string): Promise<OAuthState | null> {
    const result = await this.query<OAuthState>(
      `UPDATE oauth_states SET consumed_at = now()
       WHERE state_hash = $1 AND consumed_at IS NULL AND expires_at > now()
       RETURNING id, project_id AS "projectId", user_id AS "userId", provider,
                 state_hash AS "stateHash", redirect_uri AS "redirectUri",
                 expires_at AS "expiresAt", consumed_at AS "consumedAt"`,
      [stateHash],
    );
    return result[0] ?? null;
  }

  async createDeviceAuthorization(device: DeviceAuthorization): Promise<void> {
    await this.query(
      `INSERT INTO device_authorizations
        (id, code_hash, user_id, workspace_id, project_id, expires_at, authorized_at, cli_token_hash, encrypted_cli_token, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        device.id,
        device.codeHash,
        device.userId,
        device.workspaceId,
        device.projectId,
        device.expiresAt,
        device.authorizedAt,
        device.cliTokenHash,
        device.encryptedCliToken ? Buffer.from(device.encryptedCliToken, 'utf8') : null,
        device.revokedAt,
      ],
    );
  }

  async findDeviceAuthorization(codeHash: string): Promise<DeviceAuthorization | null> {
    const result = await this.query<DeviceAuthorization>(
      `SELECT id, code_hash AS "codeHash", user_id AS "userId", workspace_id AS "workspaceId",
              project_id AS "projectId", expires_at AS "expiresAt",
              authorized_at AS "authorizedAt", cli_token_hash AS "cliTokenHash",
              encrypted_cli_token AS "encryptedCliToken", revoked_at AS "revokedAt"
       FROM device_authorizations WHERE code_hash = $1`,
      [codeHash],
    );
    const device = result[0];
    if (!device) return null;
    const encrypted = device.encryptedCliToken as unknown;
    return {
      ...device,
      encryptedCliToken:
        encrypted === null || encrypted === undefined
          ? null
          : Buffer.isBuffer(encrypted)
            ? encrypted.toString('utf8')
            : String(encrypted),
    };
  }

  async authorizeDevice(
    id: string,
    userId: string,
    workspaceId: string,
    projectId: string,
    cliTokenHash: string,
    encryptedCliToken: string,
  ): Promise<void> {
    await this.query(
      `UPDATE device_authorizations
       SET user_id = $2, workspace_id = $3, project_id = $4, cli_token_hash = $5,
           encrypted_cli_token = $6, authorized_at = now()
       WHERE id = $1 AND revoked_at IS NULL AND expires_at > now()`,
      [id, userId, workspaceId, projectId, cliTokenHash, Buffer.from(encryptedCliToken, 'utf8')],
    );
  }

  async revokeDeviceAuthorization(id: string): Promise<void> {
    await this.query(`UPDATE device_authorizations SET revoked_at = now() WHERE id = $1`, [id]);
  }

  async createCliToken(token: CliToken): Promise<void> {
    await this.query(
      `INSERT INTO cli_tokens (id, token_hash, user_id, workspace_id, project_id, created_at, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        token.id,
        token.tokenHash,
        token.userId,
        token.workspaceId,
        token.projectId,
        token.createdAt,
        token.revokedAt,
      ],
    );
  }

  async findCliToken(tokenHash: string): Promise<CliToken | null> {
    const result = await this.query<CliToken>(
      `SELECT id, token_hash AS "tokenHash", user_id AS "userId", workspace_id AS "workspaceId",
              project_id AS "projectId", created_at AS "createdAt", revoked_at AS "revokedAt"
       FROM cli_tokens WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash],
    );
    return result[0] ?? null;
  }

  async revokeCliToken(id: string): Promise<void> {
    await this.query(`UPDATE cli_tokens SET revoked_at = now() WHERE id = $1`, [id]);
  }

  async createCodebase(codebase: Codebase): Promise<void> {
    await this.query(
      `INSERT INTO codebases (id, project_id, provider, external_repo_id, display_name, created_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (project_id, provider, external_repo_id) DO NOTHING`,
      [
        codebase.id,
        codebase.projectId,
        codebase.provider,
        codebase.externalRepoId,
        codebase.displayName,
        codebase.createdAt,
        codebase.createdBy,
      ],
    );
  }

  async listCodebases(projectId: string): Promise<Codebase[]> {
    return this.query<Codebase>(
      `SELECT id, project_id AS "projectId", provider, external_repo_id AS "externalRepoId",
              display_name AS "displayName", created_at AS "createdAt", created_by AS "createdBy"
       FROM codebases WHERE project_id = $1 ORDER BY created_at`,
      [projectId],
    );
  }

  async deleteCodebase(projectId: string, codebaseId: string): Promise<boolean> {
    const rows = await this.query<{ id: string }>(
      `DELETE FROM codebases WHERE project_id = $1 AND id = $2 RETURNING id`,
      [projectId, codebaseId],
    );
    return rows.length > 0;
  }

  async createScan(scan: ScanRecord): Promise<void> {
    await this.query(
      `INSERT INTO scans (id, project_id, created_by, kind, source, environment, status, repository,
                          commit_sha, flag_count, errors, warnings, info, total, scanned_files,
                          skipped_files, report, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18)`,
      [
        scan.id,
        scan.projectId,
        scan.createdBy,
        scan.kind,
        scan.source,
        scan.environment,
        scan.status,
        scan.repository,
        scan.commit,
        scan.flagCount,
        scan.errors,
        scan.warnings,
        scan.info,
        scan.total,
        scan.scannedFiles,
        scan.skippedFiles,
        JSON.stringify(scan.report),
        scan.createdAt,
      ],
    );
  }

  async listScans(projectId: string, limit = 100): Promise<ScanSummaryRecord[]> {
    return this.query<ScanSummaryRecord>(
      `SELECT ${SCAN_SUMMARY_COLUMNS} FROM scans WHERE project_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [projectId, limit],
    );
  }

  async findScan(projectId: string, scanId: string): Promise<ScanRecord | null> {
    const rows = await this.query<ScanRecord>(
      `SELECT ${SCAN_SUMMARY_COLUMNS}, report FROM scans WHERE project_id = $1 AND id = $2`,
      [projectId, scanId],
    );
    return rows[0] ?? null;
  }

  async deleteScan(projectId: string, scanId: string): Promise<boolean> {
    const rows = await this.query<{ id: string }>(
      `DELETE FROM scans WHERE project_id = $1 AND id = $2 RETURNING id`,
      [projectId, scanId],
    );
    return rows.length > 0;
  }

  async createAuditEvent(event: NewAuditEvent): Promise<void> {
    await this.query(
      `INSERT INTO audit_events (workspace_id, actor_id, event_type, target_type, target_id, metadata)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        event.workspaceId,
        event.actorId,
        event.eventType,
        event.targetType,
        event.targetId,
        JSON.stringify(event.metadata ?? {}),
      ],
    );
  }

  async listAuditEvents(workspaceId: string): Promise<AuditEvent[]> {
    const result = await this.query<AuditEvent & { metadata: unknown }>(
      `SELECT id::text, workspace_id AS "workspaceId", actor_id AS "actorId", event_type AS "eventType",
              target_type AS "targetType", target_id AS "targetId", metadata, created_at AS "createdAt"
       FROM audit_events WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [workspaceId],
    );
    return result.map((event) => ({
      ...event,
      metadata:
        typeof event.metadata === 'object' && event.metadata !== null
          ? (event.metadata as Record<string, unknown>)
          : {},
    }));
  }
}
