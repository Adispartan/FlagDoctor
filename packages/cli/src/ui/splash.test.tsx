import { PassThrough } from 'node:stream';
import { renderToString } from 'ink';
import { describe, expect, it } from 'vitest';
import { Splash, type SplashInfo } from './Splash.js';
import { showSplash } from './showSplash.js';

const strip = (text: string): string => text.replace(/\u001B\[[0-9;?]*[A-Za-z]/g, '');
const info: SplashInfo = {
  version: '1.2.3',
  cwd: 'D:/repos/shop',
  apiUrl: 'http://localhost:3001',
  loggedIn: false,
};

function fakeTty(): NodeJS.WriteStream & { frames: () => string } {
  const stream = new PassThrough() as unknown as NodeJS.WriteStream & { frames: () => string };
  const chunks: string[] = [];
  (stream as unknown as PassThrough).on('data', (chunk: Buffer) => chunks.push(chunk.toString()));
  Object.assign(stream, { isTTY: true, columns: 100, rows: 30 });
  stream.frames = () => strip(chunks.join(''));
  return stream;
}

describe('Splash screen', () => {
  const settled = (value: SplashInfo): string =>
    strip(renderToString(<Splash info={value} animated={false} />, { columns: 100 }));

  it('shows the title, version, folder and next steps when settled', () => {
    const text = settled(info);
    expect(text).toContain('FlagDoctor');
    expect(text).toContain('v1.2.3');
    expect(text).toContain('D:/repos/shop');
    expect(text).toContain('flagdoctor login');
    expect(text).toContain('flagdoctor scan --env <name>');
  });

  it('nudges a logged-out user to log in, and not a logged-in one', () => {
    expect(settled(info)).toContain('not logged in');
    expect(settled(info)).toContain('Tip: run flagdoctor login');
    const loggedIn = settled({ ...info, loggedIn: true });
    expect(loggedIn).toContain('logged in');
    expect(loggedIn).not.toContain('not logged in');
    expect(loggedIn).not.toContain('Tip: run flagdoctor login');
  });

  it('lists every command on the landing screen', () => {
    const text = settled({ ...info, commands: true });
    for (const command of ['login', 'init', 'scan', 'graph', 'analyze', 'whoami']) {
      expect(text).toContain(`flagdoctor ${command}`);
    }
  });
});

describe('showSplash', () => {
  it('plays the animation on an interactive terminal and ends on the final screen', async () => {
    const stream = fakeTty();
    const played = await showSplash(info, { stdout: () => undefined, interactive: true, stream }, {});
    expect(played).toBe(true);
    const frames = stream.frames();
    expect(frames).toContain('FlagDoctor');
    expect(frames).toContain('Next steps');
  }, 15000);

  it('draws nothing when output is not interactive', async () => {
    const stream = fakeTty();
    const played = await showSplash(info, { stdout: () => undefined, interactive: false, stream }, {});
    expect(played).toBe(false);
    expect(stream.frames()).toBe('');
  });

  it('can be switched off with FLAGDOCTOR_NO_SPLASH', async () => {
    const stream = fakeTty();
    const played = await showSplash(
      info,
      { stdout: () => undefined, interactive: true, stream },
      { FLAGDOCTOR_NO_SPLASH: '1' },
    );
    expect(played).toBe(false);
    expect(stream.frames()).toBe('');
  });
});
