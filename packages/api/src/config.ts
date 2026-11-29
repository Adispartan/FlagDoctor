import { z } from 'zod';

const oauthProviderSchema = z.object({
  clientId: z.string(),
  clientSecret: z.string(),
  authorizeUrl: z.string().url(),
  tokenUrl: z.string().url(),
  apiUrl: z.string().url(),
  scopes: z.string(),
});

const apiConfigSchema = z.object({
  port: z.number().int().positive(),
  host: z.string().min(1),
  databaseUrl: z.string().min(1),
  sessionSecret: z.string().min(16),
  credentialEncryptionKey: z.string().regex(/^[0-9a-fA-F]{64}$/),
  webOrigin: z.string().url(),
  apiPublicUrl: z.string().url(),
  flagsmithBaseUrl: z.string().url(),
  flagsmithSignupUrl: z.string().url(),
  github: oauthProviderSchema,
  gitlab: oauthProviderSchema,
  bootstrapToken: z.string(),
  /** Directory that server-side scans of local codebases are confined to. */
  scanRoot: z.string().min(1),
  /** Groq API key for AI analysis; empty disables it. Never sent to clients. */
  groqApiKey: z.string(),
  /** Groq model override; empty uses the core default (Qwen3). */
  groqModel: z.string(),
});

export type ApiConfig = z.infer<typeof apiConfigSchema>;
export type OAuthProviderName = 'github' | 'gitlab';

const databaseConfigSchema = z.object({
  databaseUrl: z.string().url(),
  databaseUrlUnpooled: z.string(),
});

export type DatabaseConfig = z.infer<typeof databaseConfigSchema>;

/** Database-only config so migrations do not require API session secrets. */
export function parseDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  return databaseConfigSchema.parse({
    databaseUrl: blank(env.DATABASE_URL) ?? '',
    databaseUrlUnpooled: env.DATABASE_URL_UNPOOLED ?? '',
  });
}

/** Blank values (e.g. copied from .env.example) count as unset so defaults apply. */
function blank(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function parseApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  return apiConfigSchema.parse({
    port: Number(blank(env.API_PORT) ?? blank(env.PORT) ?? 3001),
    // Hosts such as Render set PORT and need the server to listen on all interfaces.
    host: blank(env.API_HOST) ?? (blank(env.PORT) ? '0.0.0.0' : '127.0.0.1'),
    databaseUrl: blank(env.DATABASE_URL) ?? '',
    sessionSecret: blank(env.SESSION_SECRET) ?? '',
    credentialEncryptionKey: blank(env.CREDENTIAL_ENCRYPTION_KEY) ?? '',
    webOrigin: blank(env.WEB_ORIGIN) ?? 'http://localhost:5173',
    apiPublicUrl: blank(env.API_PUBLIC_URL) ?? 'http://localhost:3001',
    flagsmithBaseUrl: blank(env.FLAGSMITH_BASE_URL) ?? 'https://api.flagsmith.com/api/v1',
    flagsmithSignupUrl: blank(env.FLAGSMITH_SIGNUP_URL) ?? 'https://flagsmith.com/signup',
    github: {
      clientId: blank(env.GITHUB_CLIENT_ID) ?? '',
      clientSecret: blank(env.GITHUB_CLIENT_SECRET) ?? '',
      authorizeUrl: blank(env.GITHUB_AUTHORIZE_URL) ?? 'https://github.com/login/oauth/authorize',
      tokenUrl: blank(env.GITHUB_TOKEN_URL) ?? 'https://github.com/login/oauth/access_token',
      apiUrl: blank(env.GITHUB_API_URL) ?? 'https://api.github.com',
      scopes: blank(env.GITHUB_OAUTH_SCOPES) ?? 'read:user repo',
    },
    gitlab: {
      clientId: blank(env.GITLAB_CLIENT_ID) ?? '',
      clientSecret: blank(env.GITLAB_CLIENT_SECRET) ?? '',
      authorizeUrl: blank(env.GITLAB_AUTHORIZE_URL) ?? 'https://gitlab.com/oauth/authorize',
      tokenUrl: blank(env.GITLAB_TOKEN_URL) ?? 'https://gitlab.com/oauth/token',
      apiUrl: blank(env.GITLAB_API_URL) ?? 'https://gitlab.com/api/v4',
      scopes: blank(env.GITLAB_OAUTH_SCOPES) ?? 'read_user read_repository',
    },
    bootstrapToken: blank(env.FLAGDOCTOR_BOOTSTRAP_TOKEN) ?? '',
    scanRoot: blank(env.FLAGDOCTOR_SCAN_ROOT) ?? '.',
    groqApiKey: blank(env.GROQ_API_KEY) ?? '',
    groqModel: blank(env.GROQ_MODEL) ?? '',
  });
}

export function isOAuthEnabled(config: ApiConfig, provider: OAuthProviderName): boolean {
  const settings = config[provider];
  return settings.clientId !== '' && settings.clientSecret !== '';
}
