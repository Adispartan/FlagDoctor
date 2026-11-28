import { useEffect, useState } from 'react';
import { Box, Text } from 'ink';

export interface SplashInfo {
  readonly version: string;
  readonly cwd: string;
  readonly apiUrl: string;
  readonly loggedIn: boolean;
  /** Show the full command list (bare `flagdoctor`) instead of short next-step tips. */
  readonly commands?: boolean;
}

const TITLE = 'FlagDoctor';
const TAGLINE = 'Does your code agree with your Flagsmith configuration?';
const PALETTE = ['green', 'greenBright', 'cyan', 'cyanBright', 'greenBright'];

/** Ticks: one per title letter, then the tagline, then the panel. */
const TAGLINE_AT = TITLE.length;
const PANEL_AT = TITLE.length + 3;
export const SPLASH_FINAL_TICK = PANEL_AT + 4;
export const SPLASH_TICK_MS = 70;

const COMMANDS: ReadonlyArray<[string, string]> = [
  ['login', 'sign in through your browser'],
  ['init', 'create flagdoctor.yaml for this repository'],
  ['scan --env <name>', 'compare code with Flagsmith'],
  ['graph --env <name>', 'which code each flag affects'],
  ['analyze --env <name>', 'AI review for misconfigurations'],
  ['whoami', 'show the connected project'],
];

/** The flag waves by shifting which row of the cloth is the lit edge. */
function flagRows(tick: number): [string, string, string] {
  const wave = tick % 4;
  const top = ['▛▀▀▀▜', '▛▀▀▀▀', '▜▀▀▀▛', '▀▀▀▀▜'][wave]!;
  const bottom = ['▙▄▄▄▟', '▙▄▄▄▄', '▟▄▄▄▙', '▄▄▄▄▟'][wave]!;
  return [`┃${top}`, `┃${bottom}`, '┃'];
}

export function Splash({
  info,
  animated = true,
  onDone,
}: {
  readonly info: SplashInfo;
  readonly animated?: boolean;
  readonly onDone?: () => void;
}) {
  const [tick, setTick] = useState(animated ? 0 : SPLASH_FINAL_TICK);

  useEffect(() => {
    if (!animated) return;
    const timer = setInterval(() => {
      setTick((current) => Math.min(current + 1, SPLASH_FINAL_TICK));
    }, SPLASH_TICK_MS);
    return () => clearInterval(timer);
  }, [animated]);

  useEffect(() => {
    if (tick >= SPLASH_FINAL_TICK) onDone?.();
  }, [tick, onDone]);

  const settled = tick >= SPLASH_FINAL_TICK;
  const color = settled ? 'green' : PALETTE[tick % PALETTE.length]!;
  const [rowOne, rowTwo, rowThree] = flagRows(settled ? 0 : tick);
  const typed = TITLE.slice(0, Math.min(tick, TITLE.length));

  return (
    <Box flexDirection="column" marginBottom={1}>
      <Box>
        <Box flexDirection="column" marginRight={2}>
          <Text color={color} bold>
            {rowOne}
          </Text>
          <Text color={color} bold>
            {rowTwo}
          </Text>
          <Text color={color}>{rowThree}</Text>
          <Text color={color}>{rowThree}</Text>
        </Box>
        <Box flexDirection="column" justifyContent="center">
          <Text bold>
            {typed}
            {!settled && typed.length < TITLE.length ? <Text color="green">▌</Text> : null}
          </Text>
          {tick >= TAGLINE_AT ? <Text dimColor>{TAGLINE}</Text> : null}
          {tick >= TAGLINE_AT ? <Text dimColor>v{info.version}</Text> : null}
        </Box>
      </Box>

      {tick >= PANEL_AT ? (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor="green"
          paddingX={1}
          marginTop={1}
        >
          <Text>
            <Text dimColor>folder </Text>
            {info.cwd}
          </Text>
          <Text>
            <Text dimColor>api    </Text>
            {info.apiUrl} ·{' '}
            {info.loggedIn ? (
              <Text color="green">logged in</Text>
            ) : (
              <Text color="yellow">not logged in</Text>
            )}
          </Text>
          <Box flexDirection="column" marginTop={1}>
            <Text bold>{info.commands ? 'Commands' : 'Next steps'}</Text>
            {(info.commands ? COMMANDS : COMMANDS.slice(0, 4)).map(([command, summary]) => (
              <Text key={command}>
                <Text color="cyan">flagdoctor {command}</Text>
                <Text dimColor> — {summary}</Text>
              </Text>
            ))}
            {!info.loggedIn ? (
              <Text color="yellow">
                Tip: run flagdoctor login so scans sync to your dashboard.
              </Text>
            ) : null}
          </Box>
        </Box>
      ) : null}
    </Box>
  );
}
