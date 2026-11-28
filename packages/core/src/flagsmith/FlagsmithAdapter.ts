import { z } from 'zod';
import {
  flagsmithConfigSchema,
  type FlagsmithConfig,
  type FlagsmithConfigInput,
  type FlagSnapshot,
} from '@flagdoctor/shared-types';
import { FlagsmithHttpClient, type FetchLike } from './client.js';
import {
  environmentDtoSchema,
  featureDtoSchema,
  featureStateDtoSchema,
  projectDtoSchema,
  type ProjectDto,
} from './dto.js';
import { FlagsmithAdapterError } from './errors.js';
import { buildFlagSnapshot } from './normalize.js';

export interface FlagsmithAdapterOptions extends FlagsmithConfigInput {
  /** Organisation API token, supplied from FLAGSMITH_TOKEN; never from config files. */
  token: string;
  /** Injectable for tests; production uses global fetch. */
  fetchImpl?: FetchLike;
}

function matchesProject(project: ProjectDto, identifier: string | number): boolean {
  if (typeof identifier === 'number') return project.id === identifier;
  if (/^\d+$/.test(identifier)) return project.id === Number(identifier);
  return project.name === identifier;
}

/**
 * Read-only adapter for the Flagsmith Management API. Raw response DTOs stay
 * private; callers receive a normalized FlagSnapshot.
 */
export class FlagsmithAdapter {
  private readonly config: FlagsmithConfig;
  private readonly client: FlagsmithHttpClient;

  constructor(options: FlagsmithAdapterOptions) {
    const { token, fetchImpl, ...configInput } = options;
    this.config = flagsmithConfigSchema.parse(configInput);
    if (token.trim() === '') {
      throw new FlagsmithAdapterError(
        'configuration',
        'Flagsmith Organisation API token must not be empty',
      );
    }
    this.client = new FlagsmithHttpClient({
      baseUrl: this.config.baseUrl,
      token,
      timeoutMs: this.config.timeoutMs,
      maxRetries: this.config.maxRetries,
      retryDelayMs: this.config.retryDelayMs,
      fetchImpl,
    });
  }

  async fetchSnapshot(): Promise<FlagSnapshot> {
    const projects = await this.client.getJson('/projects/', (raw) =>
      z.array(projectDtoSchema).parse(raw),
    );
    const project = projects.find((candidate) => matchesProject(candidate, this.config.project));
    if (!project) {
      throw new FlagsmithAdapterError('not_found', 'Flagsmith project was not found');
    }

    // /environments/ requires the project filter for Organisation API tokens.
    const environments = await this.client.getAllPages(
      '/environments/',
      { project: project.id },
      (raw) => environmentDtoSchema.parse(raw),
    );
    const environment = environments.find(
      (candidate) =>
        candidate.project === project.id &&
        (candidate.name === this.config.environment ||
          candidate.api_key === this.config.environment),
    );
    if (!environment) {
      throw new FlagsmithAdapterError('not_found', 'Flagsmith environment was not found');
    }

    const features = await this.client.getAllPages(
      `/projects/${project.id}/features/`,
      { page_size: 100 },
      (raw) => featureDtoSchema.parse(raw),
    );
    const states = await this.client.getAllPages(
      `/environments/${encodeURIComponent(environment.api_key)}/featurestates/`,
      {},
      (raw) => featureStateDtoSchema.parse(raw),
    );

    return buildFlagSnapshot({ project, environment, features, states });
  }
}
