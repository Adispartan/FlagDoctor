import type { FlagDependency } from '@flagdoctor/shared-types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001').replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface UserDto {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
}

export interface WorkspaceDto {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

export interface ProjectDto {
  readonly id: string;
  readonly workspaceId: string;
  readonly name: string;
  readonly createdAt: string;
}

export interface EnvironmentMappingDto {
  readonly alias: string;
  readonly flagsmithEnvironment: string;
}

export interface SummaryDto {
  readonly flagsmith: {
    readonly baseUrl: string;
    readonly projectRef: string;
    readonly status: string;
    readonly environments: EnvironmentMappingDto[];
  } | null;
  readonly oauth: Array<{ provider: string; providerAccountId: string; revoked: boolean }>;
  readonly codebases: Array<{
    id: string;
    provider: string;
    displayName: string;
    createdAt?: string;
  }>;
  readonly flagsmithSignupUrl: string;
  readonly oauthConfigured: { github: boolean; gitlab: boolean };
  /** Whether the server can run AI analysis (the key itself is never sent). */
  readonly ai?: { configured: boolean; model: string };
  /** False on the hosted (Cloudflare) API, where the CLI does the scanning. */
  readonly serverScans?: boolean;
}

export interface ScanSummaryDto {
  readonly id: string;
  readonly projectId: string;
  readonly kind: 'scan' | 'graph' | 'analyze';
  readonly source: 'cli' | 'web';
  readonly environment: string;
  readonly status: 'completed' | 'partial' | 'failed';
  readonly repository: string | null;
  readonly commit: string | null;
  readonly flagCount: number;
  readonly errors: number;
  readonly warnings: number;
  readonly info: number;
  readonly total: number;
  readonly scannedFiles: number;
  readonly skippedFiles: number;
  readonly createdAt: string;
}

export interface EnvironmentDependenciesDto {
  readonly environment: string;
  readonly scanId: string;
  readonly createdAt: string;
  readonly status: 'completed' | 'partial' | 'failed';
  readonly dependencies: FlagDependency[];
}

function csrfToken(): string {
  const match = /(?:^|;\s*)fd_csrf=([^;]+)/.exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const token = csrfToken();
    if (token) headers.set('x-csrf-token', token);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    method,
    headers,
    credentials: 'include',
  });
  const text = await response.text();
  const payload = text === '' ? {} : JSON.parse(text);
  if (!response.ok) {
    const error = payload?.error as { code?: string; message?: string } | undefined;
    throw new ApiError(
      response.status,
      error?.code ?? 'request_failed',
      error?.message ?? 'Request failed',
    );
  }
  return payload as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

function projectPath(workspaceId: string, projectId: string): string {
  return `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`;
}

export const api = {
  login(email: string, password: string): Promise<{ user: UserDto; csrfToken: string }> {
    return apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: jsonBody({ email, password }),
    });
  },

  signup(
    name: string,
    email: string,
    password: string,
  ): Promise<{ user: UserDto; workspace: WorkspaceDto; csrfToken: string }> {
    return apiRequest('/api/v1/auth/signup', {
      method: 'POST',
      body: jsonBody({ name, email, password }),
    });
  },

  acceptInvitation(token: string, name: string, password: string): Promise<{ user: UserDto }> {
    return apiRequest('/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: jsonBody({ token, name, password }),
    });
  },

  me(): Promise<{ user: UserDto; workspaces: WorkspaceDto[] }> {
    return apiRequest('/api/v1/auth/me');
  },

  logout(): Promise<{ ok: true }> {
    return apiRequest('/api/v1/auth/logout', { method: 'POST' });
  },

  createWorkspace(name: string): Promise<WorkspaceDto> {
    return apiRequest('/api/v1/workspaces', { method: 'POST', body: jsonBody({ name }) });
  },

  listProjects(workspaceId: string): Promise<{ projects: ProjectDto[] }> {
    return apiRequest(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects`);
  },

  createProject(workspaceId: string, name: string): Promise<ProjectDto> {
    return apiRequest(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects`, {
      method: 'POST',
      body: jsonBody({ name }),
    });
  },

  summary(workspaceId: string, projectId: string): Promise<SummaryDto> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/summary`,
    );
  },

  oauthStart(
    workspaceId: string,
    projectId: string,
    provider: 'github' | 'gitlab',
  ): Promise<{ authorizeUrl: string }> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/oauth/${provider}/start`,
      { method: 'POST', body: '{}' },
    );
  },

  repositories(
    workspaceId: string,
    projectId: string,
    provider: 'github' | 'gitlab',
  ): Promise<{ repositories: Array<{ id: string; fullName: string }> }> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/repositories?provider=${provider}`,
    );
  },

  selectCodebases(
    workspaceId: string,
    projectId: string,
    repositories: Array<{ id: string; fullName: string; provider?: 'github' | 'gitlab' }>,
    localPaths: string[],
  ): Promise<{ ok: true }> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/codebases`,
      { method: 'POST', body: jsonBody({ repositories, localPaths }) },
    );
  },

  flagsmithDiscover(
    workspaceId: string,
    projectId: string,
    baseUrl: string,
    token: string,
  ): Promise<{
    projects: Array<{ id: number; name: string }>;
    environmentsByProject: Record<string, Array<{ id: number; name: string; apiKey: string }>>;
  }> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/flagsmith/discover`,
      { method: 'POST', body: jsonBody({ baseUrl, token }) },
    );
  },

  flagsmithConnect(
    workspaceId: string,
    projectId: string,
    input: {
      baseUrl: string;
      token: string;
      projectRef: string;
      environments: Array<{ alias: string; environment: string }>;
    },
  ): Promise<{ ok: true }> {
    return apiRequest(
      `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/flagsmith`,
      { method: 'POST', body: jsonBody(input) },
    );
  },

  deleteCodebase(
    workspaceId: string,
    projectId: string,
    codebaseId: string,
  ): Promise<{ ok: true }> {
    return apiRequest(
      `${projectPath(workspaceId, projectId)}/codebases/${encodeURIComponent(codebaseId)}`,
      {
        method: 'DELETE',
      },
    );
  },

  listScans(workspaceId: string, projectId: string): Promise<{ scans: ScanSummaryDto[] }> {
    return apiRequest(`${projectPath(workspaceId, projectId)}/scans`);
  },

  getScan(
    workspaceId: string,
    projectId: string,
    scanId: string,
  ): Promise<{ scan: ScanSummaryDto; report: unknown }> {
    return apiRequest(`${projectPath(workspaceId, projectId)}/scans/${encodeURIComponent(scanId)}`);
  },

  deleteScan(workspaceId: string, projectId: string, scanId: string): Promise<{ ok: true }> {
    return apiRequest(
      `${projectPath(workspaceId, projectId)}/scans/${encodeURIComponent(scanId)}`,
      {
        method: 'DELETE',
      },
    );
  },

  analyzeScan(
    workspaceId: string,
    projectId: string,
    scanId: string,
  ): Promise<{
    scan: ScanSummaryDto;
    analysis: { model: string; summary: string; findings: number };
  }> {
    return apiRequest(
      `${projectPath(workspaceId, projectId)}/scans/${encodeURIComponent(scanId)}/analyze`,
      {
        method: 'POST',
        body: '{}',
      },
    );
  },

  importScan(
    workspaceId: string,
    projectId: string,
    report: unknown,
  ): Promise<{ scan: ScanSummaryDto }> {
    return apiRequest(`${projectPath(workspaceId, projectId)}/scans/import`, {
      method: 'POST',
      body: jsonBody({ report }),
    });
  },

  runScan(
    workspaceId: string,
    projectId: string,
    input: { environment: string; codebaseId?: string },
  ): Promise<{ scan: ScanSummaryDto }> {
    return apiRequest(`${projectPath(workspaceId, projectId)}/scans/run`, {
      method: 'POST',
      body: jsonBody(input),
    });
  },

  dependencies(
    workspaceId: string,
    projectId: string,
    environment?: string,
  ): Promise<{ environments: EnvironmentDependenciesDto[] }> {
    const query = environment ? `?environment=${encodeURIComponent(environment)}` : '';
    return apiRequest(`${projectPath(workspaceId, projectId)}/dependencies${query}`);
  },

  confirmDevice(code: string, workspaceId: string, projectId: string): Promise<{ ok: true }> {
    return apiRequest('/api/v1/cli/device/confirm', {
      method: 'POST',
      body: jsonBody({ code, workspaceId, projectId }),
    });
  },
};
