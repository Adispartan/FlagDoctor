export const LINKS = {
  github: 'https://github.com/Adispartan/FlagOps',
  docs: 'https://github.com/Adispartan/FlagOps/blob/main/README.md',
  smokeTest: 'https://github.com/Adispartan/FlagOps/blob/main/docs/MANUAL_SMOKE_TEST.md',
  phaseSpec: 'https://github.com/Adispartan/FlagOps/blob/main/docs/phases/PHASE_1_CLI_MVP.md',
  scanner: 'https://github.com/Adispartan/FlagOps/tree/main/packages/core/src/scan',
  rules: 'https://github.com/Adispartan/FlagOps/tree/main/packages/core/src/rules',
} as const;

export interface DiagnosticInfo {
  readonly rule: 'FD001' | 'FD002' | 'FD004' | 'FD006';
  readonly name: string;
  readonly severity: 'error' | 'warning' | 'info';
  readonly summary: string;
  readonly code: string;
  readonly finding: string;
}

export const DIAGNOSTICS: readonly DiagnosticInfo[] = [
  {
    rule: 'FD001',
    name: 'Missing flag',
    severity: 'error',
    summary: 'A literal or constant reference is absent from the selected environment snapshot.',
    code: `if (flagsmith.hasFeature('new_checkout')) {
  enableCheckout();
}`,
    finding: `[FD001] error/high new_checkout — src/checkout.ts:3:29
Flag 'new_checkout' is absent from the selected snapshot.`,
  },
  {
    rule: 'FD002',
    name: 'Archived reference',
    severity: 'error',
    summary: 'Code still references a feature that is archived in Flagsmith.',
    code: `if (flagsmith.hasFeature('legacy_banner')) {
  showBanner();
}`,
    finding: `[FD002] error/high legacy_banner — src/ui.ts:8:29
Flag 'legacy_banner' is archived but still referenced.`,
  },
  {
    rule: 'FD004',
    name: 'Type mismatch',
    severity: 'warning',
    summary: 'A statically known expected type conflicts with a remote configuration value.',
    code: `const fontSize: number = flagsmith.getValue('font_size');`,
    finding: `[FD004] warning/high font_size — src/theme.ts:2:38
Code expects number, but getValue would read a boolean value.`,
  },
  {
    rule: 'FD006',
    name: 'Dynamic reference',
    severity: 'info',
    summary: 'A flag call was found but the name cannot be resolved statically.',
    code: `flagsmith.hasFeature(getFlagNameFromConfig());`,
    finding: `[FD006] info/low (dynamic) — src/runtime.ts:4:1
Flag name could not be resolved statically; no name was guessed.`,
  },
];

export const WORKFLOW_COMMANDS = [
  'npm run flagdoctor -- init',
  'npm run flagdoctor -- scan --env development',
  'npm run flagdoctor -- scan --env production',
  'npm run flagdoctor -- scan --env production --format json',
] as const;

export const ILLUSTRATIVE_OUTPUT = `FlagDoctor scan — environment: production | status: completed
Project: payments (#42) | repository: n/a | commit: n/a
Files: 3 scanned, 0 skipped | Findings: 2 errors, 1 warning, 1 info

[FD001] fd-9a1c2e4b71d0 error/high new_checkout — src/checkout.ts:3:29
  Flag 'new_checkout' is absent from the selected snapshot.
[FD002] fd-71f0b8c3a2e9 error/high legacy_banner — src/ui.ts:8:29
  Flag 'legacy_banner' is archived but still referenced.
[FD004] fd-2d6a4e9f0c15 warning/high font_size — src/theme.ts:2:38
  Code expects number, but getValue would read a boolean value.
[FD006] fd-5c8b1a7d3e40 info/low (dynamic) — src/runtime.ts:4:1
  Flag name could not be resolved statically; no name was guessed.`;
