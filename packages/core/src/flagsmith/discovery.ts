import { z } from 'zod';
import { FlagsmithHttpClient, type FetchLike } from './client.js';
import { environmentDtoSchema, projectDtoSchema } from './dto.js';
import { FlagsmithAdapterError } from './errors.js';

export interface FlagsmithDiscoveryOptions {
  readonly baseUrl: string;
  readonly token: string;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly retryDelayMs?: number;
  readonly fetchImpl?: FetchLike;
}

export interface FlagsmithProjectOption {
  readonly id: number;
  readonly name: string;
  readonly uuid: string | null;
}

export interface FlagsmithEnvironmentOption {
  readonly id: number;
  readonly name: string;
  readonly apiKey: string;
  readonly project: number;
}

/**
 * Read-only discovery of projects and environments for interactive setup.
 * Raw API DTOs stay private and the secret token is never returned to callers.
 */
export class FlagsmithDiscovery {
  private readonly client: FlagsmithHttpClient;

  constructor(options: FlagsmithDiscoveryOptions) {
    if (options.token.trim() === '') {
      throw new FlagsmithAdapterError('configuration', 'Flagsmith token must not be empty');
    }
    this.client = new FlagsmithHttpClient({
      baseUrl: options.baseUrl,
      token: options.token,
      timeoutMs: options.timeoutMs ?? 10_000,
      maxRetries: options.maxRetries ?? 2,
      retryDelayMs: options.retryDelayMs ?? 250,
      fetchImpl: options.fetchImpl,
    });
  }

  async listProjects(): Promise<FlagsmithProjectOption[]> {
    const projects = await this.client.getJson('/projects/', (raw) =>
      z.array(projectDtoSchema).parse(raw),
    );
    return projects.map((project) => ({
      id: project.id,
      name: project.name,
      uuid: project.uuid ?? null,
    }));
  }

  async listEnvironments(projectId: number): Promise<FlagsmithEnvironmentOption[]> {
    // The Management API requires `project` on /environments/ when using an
    // Organisation API token; omitting it returns HTTP 400.
    const environments = await this.client.getAllPages(
      '/environments/',
      { project: projectId },
      (raw) => environmentDtoSchema.parse(raw),
    );
    return environments
      .filter((environment) => environment.project === projectId)
      .map((environment) => ({
        id: environment.id,
        name: environment.name,
        apiKey: environment.api_key,
        project: environment.project,
      }));
  }
}
