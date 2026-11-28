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
import { toScanSummary } from './store-types.js';

/** In-memory Store used only by unit tests. Production uses PostgresStore. */
export class MemoryStore implements Store {
  readonly users: User[] = [];
  readonly sessions: Session[] = [];
  readonly workspaces: Workspace[] = [];
  readonly memberships: Membership[] = [];
  readonly invitations: Invitation[] = [];
  readonly projects: Project[] = [];
  readonly environmentMappings: EnvironmentMapping[] = [];
  readonly flagsmithConnections: FlagsmithConnection[] = [];
  readonly oauthConnections: OAuthConnection[] = [];
  readonly oauthStates: OAuthState[] = [];
  readonly scans: ScanRecord[] = [];
  readonly deviceAuthorizations: DeviceAuthorization[] = [];
  readonly cliTokens: CliToken[] = [];
  readonly codebases: Codebase[] = [];
  readonly auditEvents: AuditEvent[] = [];

  async createUser(user: User): Promise<User> {
    this.users.push(user);
    return user;
  }

  async createUserWithWorkspace(user: User, workspace: Workspace): Promise<void> {
    await this.createUser(user);
    await this.createWorkspace(workspace, user.id);
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return this.users.find((user) => user.email === email.toLowerCase()) ?? null;
  }

  async findUserById(id: string): Promise<User | null> {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async createSession(session: Session): Promise<void> {
    this.sessions.push(session);
  }

  async findSessionByTokenHash(tokenHash: string): Promise<Session | null> {
    return this.sessions.find((session) => session.tokenHash === tokenHash) ?? null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const session = this.sessions.find((item) => item.id === sessionId);
    if (session)
      this.sessions[this.sessions.indexOf(session)] = {
        ...session,
        revokedAt: new Date().toISOString(),
      };
  }

  async createWorkspace(workspace: Workspace, ownerId: string): Promise<void> {
    this.workspaces.push(workspace);
    this.memberships.push({ workspaceId: workspace.id, userId: ownerId, role: 'owner' });
  }

  async findMembership(workspaceId: string, userId: string): Promise<Membership | null> {
    return (
      this.memberships.find(
        (membership) => membership.workspaceId === workspaceId && membership.userId === userId,
      ) ?? null
    );
  }

  async listWorkspaces(userId: string): Promise<Workspace[]> {
    const ids = new Set(
      this.memberships
        .filter((membership) => membership.userId === userId)
        .map((m) => m.workspaceId),
    );
    return this.workspaces.filter((workspace) => ids.has(workspace.id));
  }

  async createInvitation(invitation: Invitation): Promise<void> {
    this.invitations.push(invitation);
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<Invitation | null> {
    return this.invitations.find((item) => item.tokenHash === tokenHash) ?? null;
  }

  async acceptInvitation(invitationId: string, userId: string): Promise<void> {
    const index = this.invitations.findIndex((item) => item.id === invitationId);
    if (index < 0) return;
    const invitation = this.invitations[index]!;
    this.invitations[index] = { ...invitation, acceptedAt: new Date().toISOString() };
    this.memberships.push({
      workspaceId: invitation.workspaceId,
      userId,
      role: invitation.role,
    });
  }

  async createProject(project: Project): Promise<void> {
    this.projects.push(project);
  }

  async findProject(workspaceId: string, projectId: string): Promise<Project | null> {
    return (
      this.projects.find(
        (project) => project.id === projectId && project.workspaceId === workspaceId,
      ) ?? null
    );
  }

  async findWorkspaceIdForProject(projectId: string): Promise<string> {
    const project = this.projects.find((item) => item.id === projectId);
    if (!project) throw new Error('Project not found');
    return project.workspaceId;
  }

  async listProjects(workspaceId: string): Promise<Project[]> {
    return this.projects.filter((project) => project.workspaceId === workspaceId);
  }

  async upsertEnvironmentMappings(
    projectId: string,
    mappings: EnvironmentMapping[],
  ): Promise<void> {
    for (let i = this.environmentMappings.length - 1; i >= 0; i -= 1) {
      if (this.environmentMappings[i]!.projectId === projectId)
        this.environmentMappings.splice(i, 1);
    }
    this.environmentMappings.push(...mappings);
  }

  async listEnvironmentMappings(projectId: string): Promise<EnvironmentMapping[]> {
    return this.environmentMappings.filter((mapping) => mapping.projectId === projectId);
  }

  async upsertFlagsmithConnection(connection: FlagsmithConnection): Promise<void> {
    const index = this.flagsmithConnections.findIndex(
      (item) => item.projectId === connection.projectId,
    );
    if (index >= 0) this.flagsmithConnections[index] = connection;
    else this.flagsmithConnections.push(connection);
  }

  async findFlagsmithConnection(projectId: string): Promise<FlagsmithConnection | null> {
    return this.flagsmithConnections.find((item) => item.projectId === projectId) ?? null;
  }

  async revokeFlagsmithConnection(projectId: string): Promise<void> {
    const connection = await this.findFlagsmithConnection(projectId);
    if (!connection) return;
    await this.upsertFlagsmithConnection({
      ...connection,
      status: 'revoked',
      revokedAt: new Date().toISOString(),
    });
  }

  async upsertOAuthConnection(connection: OAuthConnection): Promise<void> {
    const index = this.oauthConnections.findIndex(
      (item) => item.projectId === connection.projectId && item.provider === connection.provider,
    );
    if (index >= 0) this.oauthConnections[index] = connection;
    else this.oauthConnections.push(connection);
  }

  async listOAuthConnections(projectId: string): Promise<OAuthConnection[]> {
    return this.oauthConnections.filter((item) => item.projectId === projectId);
  }

  async findOAuthConnection(
    projectId: string,
    provider: OAuthProvider,
  ): Promise<OAuthConnection | null> {
    return (
      this.oauthConnections.find(
        (item) =>
          item.projectId === projectId && item.provider === provider && item.revokedAt === null,
      ) ?? null
    );
  }

  async revokeOAuthConnection(projectId: string, provider: OAuthProvider): Promise<void> {
    const connection = await this.findOAuthConnection(projectId, provider);
    if (!connection) return;
    await this.upsertOAuthConnection({
      ...connection,
      revokedAt: new Date().toISOString(),
    });
  }

  async createOAuthState(state: OAuthState): Promise<void> {
    this.oauthStates.push(state);
  }

  async consumeOAuthState(stateHash: string): Promise<OAuthState | null> {
    const state = this.oauthStates.find(
      (item) =>
        item.stateHash === stateHash &&
        item.consumedAt === null &&
        Date.parse(item.expiresAt) > Date.now(),
    );
    if (!state) return null;
    this.oauthStates[this.oauthStates.indexOf(state)] = {
      ...state,
      consumedAt: new Date().toISOString(),
    };
    return state;
  }

  async createDeviceAuthorization(device: DeviceAuthorization): Promise<void> {
    this.deviceAuthorizations.push(device);
  }

  async findDeviceAuthorization(codeHash: string): Promise<DeviceAuthorization | null> {
    return this.deviceAuthorizations.find((item) => item.codeHash === codeHash) ?? null;
  }

  async authorizeDevice(
    id: string,
    userId: string,
    workspaceId: string,
    projectId: string,
    cliTokenHash: string,
    encryptedCliToken: string,
  ): Promise<void> {
    const index = this.deviceAuthorizations.findIndex((item) => item.id === id);
    if (index < 0) return;
    this.deviceAuthorizations[index] = {
      ...this.deviceAuthorizations[index]!,
      userId,
      workspaceId,
      projectId,
      cliTokenHash,
      encryptedCliToken,
      authorizedAt: new Date().toISOString(),
    };
  }

  async revokeDeviceAuthorization(id: string): Promise<void> {
    const index = this.deviceAuthorizations.findIndex((item) => item.id === id);
    if (index >= 0) {
      this.deviceAuthorizations[index] = {
        ...this.deviceAuthorizations[index]!,
        revokedAt: new Date().toISOString(),
      };
    }
  }

  async createCliToken(token: CliToken): Promise<void> {
    this.cliTokens.push(token);
  }

  async findCliToken(tokenHash: string): Promise<CliToken | null> {
    return (
      this.cliTokens.find((item) => item.tokenHash === tokenHash && item.revokedAt === null) ?? null
    );
  }

  async revokeCliToken(id: string): Promise<void> {
    const index = this.cliTokens.findIndex((item) => item.id === id);
    if (index >= 0) {
      this.cliTokens[index] = { ...this.cliTokens[index]!, revokedAt: new Date().toISOString() };
    }
  }

  async createCodebase(codebase: Codebase): Promise<void> {
    this.codebases.push(codebase);
  }

  async listCodebases(projectId: string): Promise<Codebase[]> {
    return this.codebases.filter((item) => item.projectId === projectId);
  }

  async deleteCodebase(projectId: string, codebaseId: string): Promise<boolean> {
    const index = this.codebases.findIndex(
      (item) => item.projectId === projectId && item.id === codebaseId,
    );
    if (index < 0) return false;
    this.codebases.splice(index, 1);
    return true;
  }

  async createScan(scan: ScanRecord): Promise<void> {
    this.scans.push(scan);
  }

  async listScans(projectId: string, limit = 100): Promise<ScanSummaryRecord[]> {
    return this.scans
      .filter((scan) => scan.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(toScanSummary);
  }

  async findScan(projectId: string, scanId: string): Promise<ScanRecord | null> {
    return this.scans.find((scan) => scan.projectId === projectId && scan.id === scanId) ?? null;
  }

  async deleteScan(projectId: string, scanId: string): Promise<boolean> {
    const index = this.scans.findIndex(
      (scan) => scan.projectId === projectId && scan.id === scanId,
    );
    if (index < 0) return false;
    this.scans.splice(index, 1);
    return true;
  }

  async createAuditEvent(event: NewAuditEvent): Promise<void> {
    this.auditEvents.push({
      ...event,
      id: String(this.auditEvents.length + 1),
      metadata: event.metadata ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  async listAuditEvents(workspaceId: string): Promise<AuditEvent[]> {
    return this.auditEvents.filter((event) => event.workspaceId === workspaceId);
  }
}
