import { describe, expect, it } from 'vitest';
import { parseSource } from '../scan/parser.js';
import { extractJavaSymbols } from './javaCallGraph.js';

async function parse(source: string) {
  const tree = await parseSource('java', source);
  return tree.rootNode;
}

describe('extractJavaSymbols', () => {
  it('extracts class annotations, fields, methods and same-class calls', async () => {
    const root = await parse(`
      @RestController
      public class FooController {
          private final FooService fooService;

          public FooController(FooService fooService) {
              this.fooService = fooService;
          }

          @GetMapping("/foo")
          public String handle() {
              return fooService.doThing();
          }

          private String helper() {
              return handle();
          }
      }
    `);
    const result = extractJavaSymbols(root, 'FooController.java');

    expect(result.classes).toHaveLength(1);
    expect(result.classes[0]).toMatchObject({
      className: 'FooController',
      annotations: ['RestController'],
    });
    expect(result.classes[0]?.fields.get('fooService')).toBe('FooService');
    expect(result.classes[0]?.methods).toContain('handle');

    const handleCall = result.callSites.find(
      (site) => site.caller.functionName === 'handle' && site.calleeName === 'doThing',
    );
    expect(handleCall).toMatchObject({ receiverType: 'FooService', sameClass: false });

    const sameClassCall = result.callSites.find(
      (site) => site.caller.functionName === 'helper' && site.calleeName === 'handle',
    );
    expect(sameClassCall).toMatchObject({ sameClass: true, receiverType: null });
  });

  it('registers methods declared on an interface (e.g. a Spring Data repository)', async () => {
    const root = await parse(`
      public interface QuestionRepository {
          List<Question> findByTopic(String topic);
      }
    `);
    const result = extractJavaSymbols(root, 'QuestionRepository.java');
    expect(result.classes[0]).toMatchObject({ className: 'QuestionRepository' });
    expect(result.classes[0]?.methods).toContain('findByTopic');
  });

  it('does not attribute a nested class method call to the enclosing method', async () => {
    const root = await parse(`
      public class Outer {
          public void run() {
              Runnable r = new Runnable() {
                  public void run() {
                      inner();
                  }
              };
          }
          private void inner() {}
      }
    `);
    const result = extractJavaSymbols(root, 'Outer.java');
    const outerRunCalls = result.callSites.filter(
      (site) => site.caller.className === 'Outer' && site.caller.functionName === 'run',
    );
    expect(outerRunCalls.some((site) => site.calleeName === 'inner')).toBe(false);
  });
});
