export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type OAuthProvider = 'github' | 'gitlab';
export type ConnectionStatus = 'unverified' | 'active' | 'revoked';

export interface User {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly displayName: string;
  readonly createdAt: string;
  readonly disabledAt: string | null;
}

export interface Session {
  readonly id: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
}

export interface Workspace {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

export interface Membership {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: Role;
}

export interface Invitation {
  readonly id: string;
  readonly workspaceId: string;
  readonly email: string;
  readonly role: Role;
  readonly tokenHash: string;
  readonly invitedBy: string;
  readonly expiresAt: string;
  readonly acceptedAt: string | null;
}

export interface Project {
  readonly id: string;
  readonly workspaceId: string;
  readonly name: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly archivedAt: string | null;
}

export interface EnvironmentMapping {
  readonly id: string;
  readonly projectId: string;
  readonly alias: string;
  readonly flagsmithEnvironment: string;
}

export interface FlagsmithConnection {
  readonly id: string;
  readonly projectId: string;
  readonly baseUrl: string;
  readonly projectRef: string;
  readonly encryptedToken: string;
  readonly tokenFingerprint: string;
  readonly status: ConnectionStatus;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export interface OAuthConnection {
  readonly id: string;
  readonly projectId: string;
  readonly provider: OAuthProvider;
  readonly providerAccountId: string;
  readonly encryptedToken: string;
  readonly tokenFingerprint: string;
  readonly scopes: string;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export interface OAuthState {
  readonly id: string;
  readonly projectId: string;
  readonly userId: string;
  readonly provider: OAuthProvider;
  readonly stateHash: string;
  readonly redirectUri: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

export interface DeviceAuthorization {
  readonly id: string;
  readonly codeHash: string;
  readonly userId: string | null;
  readonly workspaceId: string | null;
  readonly projectId: string | null;
  readonly expiresAt: string;
  readonly authorizedAt: string | null;
  readonly cliTokenHash: string | null;
  readonly encryptedCliToken: string | null;
  readonly revokedAt: string | null;
}

export interface Codebase {
  readonly id: string;
  readonly projectId: string;
  readonly provider: OAuthProvider | 'local';
  readonly externalRepoId: string;
  readonly displayName: string;
  readonly createdAt: string;
  readonly createdBy: string;
}

export interface CliToken {
  readonly id: string;
  readonly tokenHash: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly createdAt: string;
  readonly revokedAt: string | null;
}

export interface AuditEvent {
  readonly id: string;
  readonly workspaceId: string;
  readonly actorId: string | null;
  readonly eventType: string;
  readonly targetType: string;
  readonly targetId: string;
  readonly metadata: Record<string, unknown>;
  readonly createdAt: string;
}

export interface NewAuditEvent {
  readonly workspaceId: string;
  readonly actorId: string | null;
  readonly eventType: string;
  readonly targetType: string;
  readonly targetId: string;
  readonly metadata?: Record<string, unknown>;
}

export interface Store {
  createUser(user: User): Promise<User>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;

  createSession(session: Session): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<Session | null>;
  revokeSession(sessionId: string): Promise<void>;

  createWorkspace(workspace: Workspace, ownerId: string): Promise<void>;
  findMembership(workspaceId: string, userId: string): Promise<Membership | null>;
  listWorkspaces(userId: string): Promise<Workspace[]>;

  createInvitation(invitation: Invitation): Promise<void>;
  findInvitationByTokenHash(tokenHash: string): Promise<Invitation | null>;
  acceptInvitation(invitationId: string, userId: string): Promise<void>;

  createProject(project: Project): Promise<void>;
  findProject(workspaceId: string, projectId: string): Promise<Project | null>;
  findWorkspaceIdForProject(projectId: string): Promise<string>;
  listProjects(workspaceId: string): Promise<Project[]>;

  upsertEnvironmentMappings(projectId: string, mappings: EnvironmentMapping[]): Promise<void>;
  listEnvironmentMappings(projectId: string): Promise<EnvironmentMapping[]>;

  upsertFlagsmithConnection(connection: FlagsmithConnection): Promise<void>;
  findFlagsmithConnection(projectId: string): Promise<FlagsmithConnection | null>;
  revokeFlagsmithConnection(projectId: string): Promise<void>;

  upsertOAuthConnection(connection: OAuthConnection): Promise<void>;
  listOAuthConnections(projectId: string): Promise<OAuthConnection[]>;
  findOAuthConnection(projectId: string, provider: OAuthProvider): Promise<OAuthConnection | null>;
  revokeOAuthConnection(projectId: string, provider: OAuthProvider): Promise<void>;

  createOAuthState(state: OAuthState): Promise<void>;
  consumeOAuthState(stateHash: string): Promise<OAuthState | null>;

  createDeviceAuthorization(device: DeviceAuthorization): Promise<void>;
  findDeviceAuthorization(codeHash: string): Promise<DeviceAuthorization | null>;
  authorizeDevice(
    id: string,
    userId: string,
    workspaceId: string,
    projectId: string,
    cliTokenHash: string,
    encryptedCliToken: string,
  ): Promise<void>;
  revokeDeviceAuthorization(id: string): Promise<void>;

  createCliToken(token: CliToken): Promise<void>;
  findCliToken(tokenHash: string): Promise<CliToken | null>;
  revokeCliToken(id: string): Promise<void>;

  createCodebase(codebase: Codebase): Promise<void>;
  listCodebases(projectId: string): Promise<Codebase[]>;

  createAuditEvent(event: NewAuditEvent): Promise<void>;
  listAuditEvents(workspaceId: string): Promise<AuditEvent[]>;
}
