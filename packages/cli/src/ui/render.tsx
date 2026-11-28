import { render, renderToString } from 'ink';
import type { ReactElement } from 'react';
import { Spinner } from './components.js';
import { terminalColumns } from './theme.js';

export interface UiOutput {
  readonly stdout: (text: string) => void;
  /** Ink is used only when a person is looking at a terminal; scripts get plain text. */
  readonly interactive: boolean;
  /** Stream live screens draw on. Defaults to process.stdout; tests inject a fake TTY. */
  readonly stream?: NodeJS.WriteStream;
}

function liveOptions(output: UiOutput) {
  return { patchConsole: false, ...(output.stream ? { stdout: output.stream } : {}) };
}

/** Writes a finished Ink screen as static text (colours included, no live redraw). */
export function present(element: ReactElement, output: UiOutput): void {
  const text = renderToString(element, { columns: terminalColumns(output.stream) });
  output.stdout(`${text}\n`);
}

/** Shows a spinner while `task` runs. A no-op wrapper when output is not interactive. */
export async function withSpinner<T>(
  label: string,
  task: () => Promise<T>,
  output: UiOutput,
): Promise<T> {
  if (!output.interactive) return task();
  const instance = render(<Spinner label={label} />, liveOptions(output));
  try {
    return await task();
  } finally {
    instance.unmount();
    await instance.waitUntilExit().catch(() => undefined);
  }
}

/** A live screen whose content can be swapped as work progresses. */
export function liveScreen(initial: ReactElement, output: UiOutput) {
  if (!output.interactive) {
    return {
      update(): void {},
      close(final: ReactElement): void {
        present(final, output);
      },
    };
  }
  const instance = render(initial, liveOptions(output));
  return {
    update(next: ReactElement): void {
      instance.rerender(next);
    },
    close(final: ReactElement): void {
      instance.rerender(final);
      instance.unmount();
    },
  };
}
