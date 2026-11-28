import { describe, expect, it } from 'vitest';
import type { SourceProvider } from '../source/SourceProvider.js';
import { buildCallGraph, findCallees, findCallers } from './buildCallGraph.js';

function providerWith(files: Record<string, string>): SourceProvider {
  return {
    rootPath: '/virtual',
    listFiles: async () =>
      Object.keys(files).map((path) => ({
        relativePath: path,
        sizeBytes: files[path]!.length,
        extension: path.slice(path.lastIndexOf('.')),
        modifiedAt: null,
      })),
    readFile: async (relativePath: string) => {
      const content = files[relativePath];
      if (content === undefined) throw new Error('missing file');
      return content;
    },
  };
}

describe('buildCallGraph — Java', () => {
  const files = {
    'src/main/java/com/example/FeatureFlags.java': `
      package com.example;
      import com.flagsmith.models.Flags;
      public class FeatureFlags {
          public boolean isNewUserOnboardingEnabled(Flags flags) {
              return flags.isFeatureEnabled("new_user_onboarding");
          }
      }
    `,
    'src/main/java/com/example/SignupController.java': `
      package com.example;
      @RestController
      public class SignupController {
          private final SignupService signupService;
          public SignupController(SignupService signupService) {
              this.signupService = signupService;
          }
          public void signup() {
              signupService.register();
          }
      }
    `,
    'src/main/java/com/example/SignupService.java': `
      package com.example;
      @Service
      public class SignupService {
          private final FeatureFlags featureFlags;
          public SignupService(FeatureFlags featureFlags) {
              this.featureFlags = featureFlags;
          }
          public void register() {
              if (featureFlags.isNewUserOnboardingEnabled(null)) {
                  doOnboarding();
              }
          }
          private void doOnboarding() {}
      }
    `,
  };

  it('traces callers from a flag check up through the service to the controller', async () => {
    const graph = await buildCallGraph({ provider: providerWith(files) });
    const callers = findCallers(graph, {
      filePath: 'src/main/java/com/example/FeatureFlags.java',
      className: 'FeatureFlags',
      functionName: 'isNewUserOnboardingEnabled',
    });

    expect(callers).toContainEqual(
      expect.objectContaining({ className: 'SignupService', functionName: 'register', layer: 'service' }),
    );
    expect(callers).toContainEqual(
      expect.objectContaining({ className: 'SignupController', functionName: 'signup', layer: 'controller' }),
    );
  });

  it('records which node each caller was reached from, so chains can be drawn exactly', async () => {
    const graph = await buildCallGraph({ provider: providerWith(files) });
    const callers = findCallers(graph, {
      filePath: 'src/main/java/com/example/FeatureFlags.java',
      className: 'FeatureFlags',
      functionName: 'isNewUserOnboardingEnabled',
    });
    const service = callers.find((node) => node.className === 'SignupService');
    const controller = callers.find((node) => node.className === 'SignupController');
    expect(service?.via).toBe(
      'src/main/java/com/example/FeatureFlags.java#FeatureFlags#isNewUserOnboardingEnabled',
    );
    expect(controller?.via).toBe(
      'src/main/java/com/example/SignupService.java#SignupService#register',
    );
  });

  it('traces callees from the service down to the flag check and its own helper', async () => {
    const graph = await buildCallGraph({ provider: providerWith(files) });
    const callees = findCallees(graph, {
      filePath: 'src/main/java/com/example/SignupService.java',
      className: 'SignupService',
      functionName: 'register',
    });

    expect(callees).toContainEqual(
      expect.objectContaining({
        className: 'FeatureFlags',
        functionName: 'isNewUserOnboardingEnabled',
        layer: 'other',
      }),
    );
    expect(callees).toContainEqual(
      expect.objectContaining({ className: 'SignupService', functionName: 'doOnboarding' }),
    );
  });
});

describe('buildDependencyGraph flow through the call graph', () => {
  it('lists what the flag caller also uses — the service in the gated flow', async () => {
    const { buildDependencyGraph } = await import('../dependency/buildDependencyGraph.js');
    const graph = await buildCallGraph({
      provider: providerWith({
        'src/flags/FeatureFlags.java': `
          public class FeatureFlags {
              public boolean isAiAnswerEnabled() { return flags.isFeatureEnabled("ai_answer_enabled"); }
          }`,
        'src/questions/QuestionService.java': `
          @Service
          public class QuestionService {
              public String getAIAnswer(String q) { return q; }
          }`,
        'src/questions/QuestionController.java': `
          @RestController
          public class QuestionController {
              private FeatureFlags featureFlags;
              private QuestionService questionService;
              public String getAiAnswer(String q) {
                  if (!featureFlags.isAiAnswerEnabled()) return null;
                  return questionService.getAIAnswer(q);
              }
          }`,
      }),
    });
    const [dependency] = buildDependencyGraph({
      references: [
        {
          flagName: 'ai_answer_enabled',
          resolution: 'literal',
          expectedType: 'boolean',
          repository: null,
          filePath: 'src/flags/FeatureFlags.java',
          line: 3,
          column: 1,
          sdk: 'flagsmith-java-client',
          method: 'isFeatureEnabled',
          snippet: '',
          commit: null,
          enclosingClass: 'FeatureFlags',
          enclosingFunction: 'isAiAnswerEnabled',
        },
      ],
      snapshot: null,
      callGraph: graph,
    });
    const site = dependency?.sites[0];
    expect(site?.callers).toContainEqual(expect.objectContaining({ className: 'QuestionController' }));
    expect(site?.flow).toContainEqual(
      expect.objectContaining({ className: 'QuestionService', functionName: 'getAIAnswer', layer: 'service' }),
    );
    expect(site?.flow.some((node) => node.functionName === 'isAiAnswerEnabled')).toBe(false);
  });
});

describe('buildCallGraph — TypeScript', () => {
  const files = {
    'src/featureFlags.ts': `
      export function isNewUserOnboardingEnabled(flags: Flags): boolean {
        return flags.isFeatureEnabled('new_user_onboarding');
      }
    `,
    'src/signup.service.ts': `
      import { isNewUserOnboardingEnabled } from './featureFlags';
      export class SignupService {
        register() {
          if (isNewUserOnboardingEnabled(this.flags)) {
            this.doOnboarding();
          }
        }
        doOnboarding() {}
      }
    `,
    'src/signup.controller.ts': `
      import { SignupService } from './signup.service';
      export class SignupController {
        constructor(private signupService: SignupService) {}
        signup() {
          this.signupService.register();
        }
      }
    `,
  };

  it('resolves cross-file calls via imports and constructor-injected types', async () => {
    const graph = await buildCallGraph({ provider: providerWith(files) });

    const callers = findCallers(graph, {
      filePath: 'src/featureFlags.ts',
      className: null,
      functionName: 'isNewUserOnboardingEnabled',
    });
    expect(callers).toContainEqual(
      expect.objectContaining({ className: 'SignupService', functionName: 'register' }),
    );

    const callersOfRegister = findCallers(graph, {
      filePath: 'src/signup.service.ts',
      className: 'SignupService',
      functionName: 'register',
    });
    expect(callersOfRegister).toContainEqual(
      expect.objectContaining({ className: 'SignupController', functionName: 'signup' }),
    );
  });
});
