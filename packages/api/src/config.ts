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
});

export type ApiConfig = z.infer<typeof apiConfigSchema>;
export type OAuthProviderName = 'github' | 'gitlab';

export function parseApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  return apiConfigSchema.parse({
    port: Number(env.API_PORT ?? 3001),
    host: env.API_HOST ?? '127.0.0.1',
    databaseUrl: env.DATABASE_URL ?? '',
    sessionSecret: env.SESSION_SECRET ?? '',
    credentialEncryptionKey: env.CREDENTIAL_ENCRYPTION_KEY ?? '',
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:5173',
    apiPublicUrl: env.API_PUBLIC_URL ?? 'http://localhost:3001',
    flagsmithBaseUrl: env.FLAGSMITH_BASE_URL ?? 'https://api.flagsmith.com/api/v1',
    flagsmithSignupUrl: env.FLAGSMITH_SIGNUP_URL ?? 'https://flagsmith.com/signup',
    github: {
      clientId: env.GITHUB_CLIENT_ID ?? '',
      clientSecret: env.GITHUB_CLIENT_SECRET ?? '',
      authorizeUrl: env.GITHUB_AUTHORIZE_URL ?? 'https://github.com/login/oauth/authorize',
      tokenUrl: env.GITHUB_TOKEN_URL ?? 'https://github.com/login/oauth/access_token',
      apiUrl: env.GITHUB_API_URL ?? 'https://api.github.com',
      scopes: env.GITHUB_OAUTH_SCOPES ?? 'read:user repo',
    },
    gitlab: {
      clientId: env.GITLAB_CLIENT_ID ?? '',
      clientSecret: env.GITLAB_CLIENT_SECRET ?? '',
      authorizeUrl: env.GITLAB_AUTHORIZE_URL ?? 'https://gitlab.com/oauth/authorize',
      tokenUrl: env.GITLAB_TOKEN_URL ?? 'https://gitlab.com/oauth/token',
      apiUrl: env.GITLAB_API_URL ?? 'https://gitlab.com/api/v4',
      scopes: env.GITLAB_OAUTH_SCOPES ?? 'read_user read_repository',
    },
    bootstrapToken: env.FLAGDOCTOR_BOOTSTRAP_TOKEN ?? '',
  });
}

export function isOAuthEnabled(config: ApiConfig, provider: OAuthProviderName): boolean {
  const settings = config[provider];
  return settings.clientId !== '' && settings.clientSecret !== '';
}
