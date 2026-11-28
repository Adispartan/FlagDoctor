import { render } from 'ink';
import { Splash, SPLASH_FINAL_TICK, SPLASH_TICK_MS, type SplashInfo } from './Splash.js';
import type { UiOutput } from './render.js';

/**
 * Plays the animated welcome screen and leaves its final frame on the terminal.
 * Does nothing unless a person is at an interactive terminal (and has not opted out),
 * so scripts, CI and piped output never see it.
 */
export async function showSplash(
  info: SplashInfo,
  output: UiOutput,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!output.interactive || env.FLAGDOCTOR_NO_SPLASH) return false;

  let finished: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    finished = resolve;
  });
  const instance = render(<Splash info={info} onDone={finished} />, {
    patchConsole: false,
    ...(output.stream ? { stdout: output.stream } : {}),
  });
  // Never hang if a terminal swallows timers: the animation is purely cosmetic.
  const guard = setTimeout(finished, (SPLASH_FINAL_TICK + 10) * SPLASH_TICK_MS);
  await done;
  clearTimeout(guard);
  await new Promise((resolve) => setTimeout(resolve, SPLASH_TICK_MS));
  instance.unmount();
  await instance.waitUntilExit().catch(() => undefined);
  return true;
}
