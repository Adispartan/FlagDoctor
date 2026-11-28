import { Box, Text } from 'ink';
import { Banner, KeyValue, Panel, Spinner, SyncNote, type SyncState } from './components.js';

export type LoginPhase =
  | { readonly kind: 'starting' }
  | { readonly kind: 'waiting'; readonly code: string; readonly url: string }
  | { readonly kind: 'done'; readonly apiUrl: string }
  | { readonly kind: 'error'; readonly message: string };

/** Device-login screen: shows the code to approve, then the outcome. */
export function LoginView({ phase }: { readonly phase: LoginPhase }) {
  return (
    <Box flexDirection="column">
      <Banner title="login" />
      {phase.kind === 'starting' ? <Spinner label="Requesting a device code…" /> : null}
      {phase.kind === 'waiting' ? (
        <>
          <Panel title="Approve this device" color="cyan">
            <Text>
              1. Open <Text color="cyan" underline>{phase.url}</Text>
            </Text>
            <Text>
              2. Choose the project and enter this code:
            </Text>
            <Box marginY={1} marginLeft={3}>
              <Text bold color="green">
                {phase.code}
              </Text>
            </Box>
          </Panel>
          <Spinner label="Waiting for browser approval…" />
        </>
      ) : null}
      {phase.kind === 'done' ? (
        <Text color="green">
          ✔ Logged in. Credential saved outside the repository.
          {'\n'}
          <Text dimColor>  API: {phase.apiUrl} — reports from scan, graph and analyze now sync automatically.</Text>
        </Text>
      ) : null}
      {phase.kind === 'error' ? <Text color="red">✖ Login failed: {phase.message}</Text> : null}
    </Box>
  );
}

export function WhoamiView({
  email,
  project,
  apiUrl,
  flagsmith,
  codebases,
}: {
  readonly email: string;
  readonly project: string;
  readonly apiUrl: string;
  readonly flagsmith: boolean;
  readonly codebases: number;
}) {
  return (
    <Box flexDirection="column">
      <Banner title="whoami" />
      <Panel color="green">
        <KeyValue label="User">{email}</KeyValue>
        <KeyValue label="Project">{project}</KeyValue>
        <KeyValue label="API">{apiUrl}</KeyValue>
        <KeyValue label="Flagsmith">
          <Text color={flagsmith ? 'green' : 'yellow'}>{flagsmith ? 'connected' : 'not connected'}</Text>
        </KeyValue>
        <KeyValue label="Codebases">{codebases}</KeyValue>
      </Panel>
    </Box>
  );
}

export function InitView({
  configPath,
  fromProject,
  environments,
  sync,
}: {
  readonly configPath: string;
  readonly fromProject: string | null;
  readonly environments: readonly string[];
  readonly sync: SyncState;
}) {
  return (
    <Box flexDirection="column">
      <Banner title="init" />
      <Panel color="green">
        <KeyValue label="Created">{configPath}</KeyValue>
        <KeyValue label="Source">
          {fromProject ? `project “${fromProject}” (from your FlagDoctor account)` : 'starter template'}
        </KeyValue>
        <KeyValue label="Environments">{environments.length > 0 ? environments.join(', ') : 'none'}</KeyValue>
      </Panel>
      <SyncNote state={sync} />
      <Box flexDirection="column" marginTop={1}>
        <Text bold>Next steps</Text>
        <Text>
          <Text dimColor>1.</Text> Set <Text color="cyan">FLAGSMITH_TOKEN</Text> in your environment (never in flagdoctor.yaml)
        </Text>
        <Text>
          <Text dimColor>2.</Text> <Text color="cyan">flagdoctor scan --env {environments[0] ?? 'production'}</Text>
        </Text>
        <Text>
          <Text dimColor>3.</Text> <Text color="cyan">flagdoctor graph --env {environments[0] ?? 'production'}</Text>
        </Text>
      </Box>
    </Box>
  );
}
