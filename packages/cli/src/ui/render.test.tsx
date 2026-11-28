import { PassThrough } from 'node:stream';
import { Text } from 'ink';
import { describe, expect, it } from 'vitest';
import { liveScreen, present, withSpinner, type UiOutput } from './render.js';

const strip = (text: string): string => text.replace(/\u001B\[[0-9;?]*[A-Za-z]/g, '');

/** A writable that looks like a terminal to Ink. */
function fakeTty(): NodeJS.WriteStream & { frames: () => string } {
  const stream = new PassThrough() as unknown as NodeJS.WriteStream & { frames: () => string };
  const chunks: string[] = [];
  (stream as unknown as PassThrough).on('data', (chunk: Buffer) => chunks.push(chunk.toString()));
  Object.assign(stream, { isTTY: true, columns: 80, rows: 24 });
  stream.frames = () => strip(chunks.join(''));
  return stream;
}

describe('live Ink output', () => {
  it('shows a spinner while the task runs and returns its result', async () => {
    const stream = fakeTty();
    const output: UiOutput = { stdout: () => undefined, interactive: true, stream };
    const result = await withSpinner(
      'Scanning sources…',
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return 42;
      },
      output,
    );
    expect(result).toBe(42);
    expect(stream.frames()).toContain('Scanning sources…');
  });

  it('still unmounts the spinner when the task fails', async () => {
    const stream = fakeTty();
    const output: UiOutput = { stdout: () => undefined, interactive: true, stream };
    await expect(
      withSpinner('Working…', async () => Promise.reject(new Error('boom')), output),
    ).rejects.toThrow('boom');
  });

  it('does not draw anything when output is not interactive', async () => {
    const stream = fakeTty();
    const output: UiOutput = { stdout: () => undefined, interactive: false, stream };
    expect(await withSpinner('Hidden', async () => 'ok', output)).toBe('ok');
    expect(stream.frames()).toBe('');
  });

  it('swaps the content of a live screen and leaves the final frame', async () => {
    const stream = fakeTty();
    const output: UiOutput = { stdout: () => undefined, interactive: true, stream };
    const screen = liveScreen(<Text>starting</Text>, output);
    screen.update(<Text>waiting for approval</Text>);
    await new Promise((resolve) => setTimeout(resolve, 100));
    screen.close(<Text>all done</Text>);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const frames = stream.frames();
    expect(frames).toContain('waiting for approval');
    expect(frames).toContain('all done');
  });

  it('prints a finished screen as plain static text', () => {
    const lines: string[] = [];
    present(<Text>done</Text>, { stdout: (text) => lines.push(text), interactive: true });
    expect(strip(lines.join(''))).toContain('done');
  });
});
