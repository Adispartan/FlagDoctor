export type Layer = 'controller' | 'service' | 'repository' | 'model' | 'component' | 'other';

/** Identifies one function/method: a top-level function has `className: null`. */
export interface SymbolRef {
  readonly filePath: string;
  readonly className: string | null;
  readonly functionName: string;
}

export interface CallGraphNode extends SymbolRef {
  readonly layer: Layer;
}

export function symbolKey(ref: SymbolRef): string {
  return `${ref.filePath}#${ref.className ?? ''}#${ref.functionName}`;
}

export interface ImpactNode extends SymbolRef {
  readonly layer: Layer;
  readonly depth: number;
  /** Key of the node this one was reached from (see symbolKey). */
  readonly via?: string | null;
}
