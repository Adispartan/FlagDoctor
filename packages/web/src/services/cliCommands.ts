/**
 * How the dashboard tells people to run the CLI: the published `flagdoctor` npm package.
 * `login` points at the API this page talks to, so the CLI signs in to the right server; in local
 * development the API is on its default (http://localhost:3001) and no flag is needed.
 */
export const CLI_BIN = 'flagdoctor';
export const CLI_INSTALL_COMMAND = 'npm install -g flagdoctor';

const DEFAULT_LOCAL_API = 'http://localhost:3001';

export function cliLoginCommand(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  // An empty value means "same origin": the hosted build serves web and API on one hostname.
  const api = configured === undefined ? DEFAULT_LOCAL_API : configured || window.location.origin;
  return api.replace(/\/+$/, '') === DEFAULT_LOCAL_API
    ? `${CLI_BIN} login`
    : `${CLI_BIN} login --api-url ${api.replace(/\/+$/, '')}`;
}
