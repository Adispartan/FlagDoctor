import { describe, expect, it } from 'vitest';
import { parseSource } from '../scan/parser.js';
import { extractJsTsSymbols } from './jsTsCallGraph.js';

async function parse(source: string) {
  const tree = await parseSource('typescript', source);
  return tree.rootNode;
}

describe('extractJsTsSymbols', () => {
  it('resolves this.field.method() via constructor parameter-property types', async () => {
    const root = await parse(`
      @Controller('foo')
      export class FooController {
        constructor(private fooService: FooService) {}

        handle() {
          helper();
          this.fooService.doThing();
        }
      }

      function helper() {
        return 1;
      }
    `);
    const result = extractJsTsSymbols(root, 'foo.controller.ts');

    expect(result.classes[0]).toMatchObject({
      className: 'FooController',
      decorators: ['Controller'],
    });
    expect(result.classes[0]?.fields.get('fooService')).toBe('FooService');
    expect(result.topLevelFunctions).toContain('helper');

    const doThingCall = result.callSites.find((site) => site.calleeName === 'doThing');
    expect(doThingCall).toMatchObject({ receiverType: 'FooService', sameClass: false });

    const helperCall = result.callSites.find((site) => site.calleeName === 'helper');
    expect(helperCall).toMatchObject({ bareIdentifier: true });
  });

  it('resolves this.method() as a same-class call', async () => {
    const root = await parse(`
      class Service {
        process() {
          return this.step();
        }
        step() {
          return 1;
        }
      }
    `);
    const result = extractJsTsSymbols(root, 'service.ts');
    const call = result.callSites.find((site) => site.calleeName === 'step');
    expect(call).toMatchObject({ sameClass: true, receiverType: null });
  });

  it('collects named and default import bindings', async () => {
    const root = await parse(`
      import { FooService } from './foo.service';
      import helper from '../utils/helper';
    `);
    const result = extractJsTsSymbols(root, 'index.ts');
    expect(result.imports).toContainEqual({
      localName: 'FooService',
      importedName: 'FooService',
      source: './foo.service',
    });
    expect(result.imports).toContainEqual({
      localName: 'helper',
      importedName: 'default',
      source: '../utils/helper',
    });
  });

  it('does not attribute a nested function call to the outer function', async () => {
    const root = await parse(`
      function outer() {
        const inner = () => {
          leaked();
        };
        inner();
      }
    `);
    const result = extractJsTsSymbols(root, 'file.ts');
    const outerCalls = result.callSites.filter((site) => site.caller.functionName === 'outer');
    expect(outerCalls.some((site) => site.calleeName === 'leaked')).toBe(false);
    expect(outerCalls.some((site) => site.calleeName === 'inner')).toBe(true);
  });
});
