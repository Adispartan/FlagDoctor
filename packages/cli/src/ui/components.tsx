import { useEffect, useState, type ReactNode } from 'react';
import { Box, Text } from 'ink';

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export function Spinner({ label }: { readonly label: string }) {
  const [frame, setFrame] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      setFrame((current) => (current + 1) % FRAMES.length);
      setSeconds(Math.floor((Date.now() - started) / 1000));
    }, 80);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text>
      <Text color="cyan">{FRAMES[frame]}</Text> {label}
      {seconds >= 2 ? <Text dimColor> ({seconds}s)</Text> : null}
    </Text>
  );
}

export function Banner({ title, subtitle }: { readonly title: string; readonly subtitle?: string }) {
  return (
    <Box marginBottom={1}>
      <Text bold color="green">
        ◉ FlagDoctor
      </Text>
      <Text bold> {title}</Text>
      {subtitle ? <Text dimColor> · {subtitle}</Text> : null}
    </Box>
  );
}

export function Badge({ color, children }: { readonly color: string; readonly children: ReactNode }) {
  return (
    <Text color={color} bold>
      {children}
    </Text>
  );
}

export function Panel({
  title,
  color = 'gray',
  children,
}: {
  readonly title?: string;
  readonly color?: string;
  readonly children: ReactNode;
}) {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={color} paddingX={1} marginBottom={1}>
      {title ? (
        <Text bold color={color === 'gray' ? undefined : color}>
          {title}
        </Text>
      ) : null}
      {children}
    </Box>
  );
}

export function KeyValue({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <Box>
      <Box width={13}>
        <Text dimColor>{label}</Text>
      </Box>
      <Text>{children}</Text>
    </Box>
  );
}

export function Stat({
  label,
  value,
  color,
}: {
  readonly label: string;
  readonly value: number | string;
  readonly color: string;
}) {
  return (
    <Box marginRight={3}>
      <Text color={color} bold>
        {value}
      </Text>
      <Text dimColor> {label}</Text>
    </Box>
  );
}

export type SyncState =
  | { readonly kind: 'synced'; readonly scanId: string; readonly url: string }
  | { readonly kind: 'skipped'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string };

export function SyncNote({ state }: { readonly state: SyncState }) {
  if (state.kind === 'synced') {
    return (
      <Text>
        <Text color="green">✔</Text> Synced to FlagDoctor <Text dimColor>({state.scanId.slice(0, 8)})</Text>
        {'\n'}
        <Text dimColor>  View it in the dashboard: {state.url}</Text>
      </Text>
    );
  }
  if (state.kind === 'failed') {
    return (
      <Text>
        <Text color="yellow">▲</Text> Not synced: {state.reason}
      </Text>
    );
  }
  return (
    <Text dimColor>
      ○ Not synced: {state.reason}
    </Text>
  );
}
