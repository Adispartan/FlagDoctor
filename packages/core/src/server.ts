/**
 * Light entry point for server runtimes (including Cloudflare Workers): everything the API needs
 * except the tree-sitter scanner and filesystem provider, which are Node-only.
 */
export { FlagsmithDiscovery } from './flagsmith/discovery.js';
export type { FetchLike } from './flagsmith/client.js';
export { errorMessage, redact } from './flagsmith/errors.js';
export { scanReportSchema } from '@flagdoctor/shared-types';
export type { FlagdoctorConfig, ScanReport } from '@flagdoctor/shared-types';
export { DEFAULT_GROQ_MODEL, GroqClient } from './llm/groqClient.js';
export { GroqAdapterError } from './llm/errors.js';
export { analyzeReport } from './llm/analyzeReport.js';
