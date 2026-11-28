import { Box, Text } from 'ink';
import type { DependencySite, FlagDependency, ImpactNode } from '@flagdoctor/core';
import { Badge, Banner, Stat } from './components.js';
import { LAYER_COLOR, STATUS_COLOR, STATUS_ICON } from './theme.js';

function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Array<[K, T[]]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const existing = map.get(key(item));
    if (existing) existing.push(item);
    else map.set(key(item), [item]);
  }
  return Array.from(map.entries());
}

function symbol(node: ImpactNode): string {
  return node.className ? `${node.className}.${node.functionName}()` : `${node.functionName}()`;
}

function ImpactLine({ node, arrow }: { readonly node: ImpactNode; readonly arrow: string }) {
  return (
    <Text>
      {'  '.repeat(node.depth - 1)}
      <Text dimColor>{arrow}</Text> <Badge color={LAYER_COLOR[node.layer]}>{node.layer}</Badge> {symbol(node)}
      <Text dimColor> {node.filePath}</Text>
    </Text>
  );
}

function ImpactBlock({
  title,
  arrow,
  nodes,
  emptyText,
}: {
  readonly title: string;
  readonly arrow: string;
  readonly nodes: readonly ImpactNode[];
  readonly emptyText?: string;
}) {
  if (nodes.length === 0 && !emptyText) return null;
  return (
    <Box flexDirection="column" marginLeft={2}>
      <Text dimColor>{title}</Text>
      {nodes.length === 0 ? (
        <Text color="yellow">  {emptyText}</Text>
      ) : (
        nodes.map((node, index) => <ImpactLine key={index} node={node} arrow={arrow} />)
      )}
    </Box>
  );
}

function SiteView({ site }: { readonly site: DependencySite }) {
  return (
    <Box flexDirection="column" marginLeft={2}>
      <Text>
        <Text dimColor>└─ </Text>
        {site.enclosingFunction ? <Text bold>{site.enclosingFunction}()</Text> : <Text dimColor>module scope</Text>}
        <Text dimColor>
          {' '}
          {site.method} → {site.expectedType} [{site.resolution}] L{site.line}
        </Text>
      </Text>
      <ImpactBlock
        title="called by"
        arrow="↑"
        nodes={site.callers}
        emptyText={
          site.enclosingFunction
            ? `none found — nothing in the scanned code calls ${site.enclosingFunction}()`
            : undefined
        }
      />
      <ImpactBlock title="in that flow, the caller also uses" arrow="→" nodes={site.flow} />
      <ImpactBlock title="calls" arrow="↓" nodes={site.callees} />
    </Box>
  );
}

function FlagView({ dependency }: { readonly dependency: FlagDependency }) {
  const color = STATUS_COLOR[dependency.status];
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text>
        <Badge color={color}>{STATUS_ICON[dependency.status]}</Badge>{' '}
        <Text bold>{dependency.flagName ?? 'unresolved dynamic reference'}</Text>
        <Text color={color}> {dependency.status}</Text>
      </Text>

      {groupBy(dependency.sites, (site) => site.filePath).map(([file, sites]) => (
        <Box key={file} flexDirection="column" marginLeft={2}>
          <Text color="blue">{file}</Text>
          {groupBy(sites, (site) => site.enclosingClass).map(([className, classSites]) => (
            <Box key={className ?? '(module)'} flexDirection="column" marginLeft={2}>
              {className ? (
                <Text>
                  <Text dimColor>class </Text>
                  <Text bold color="magenta">
                    {className}
                  </Text>
                </Text>
              ) : null}
              {classSites.map((site, index) => (
                <SiteView key={index} site={site} />
              ))}
            </Box>
          ))}
        </Box>
      ))}

      {dependency.relatedCode.length > 0 ? (
        <Box flexDirection="column" marginLeft={2}>
          <Text dimColor>related code — inferred from the flag name, not from calls</Text>
          {dependency.relatedCode.map((related) => (
            <Text key={`${related.filePath}#${related.className ?? ''}`}>
              <Text dimColor>~ </Text>
              <Badge color={LAYER_COLOR[related.layer]}>{related.layer}</Badge> {related.className ?? related.filePath}
              <Text dimColor>
                {related.functions.length > 0 ? ` ${related.functions.map((fn) => `${fn}()`).join(', ')}` : ''}
                {' '}
                ({related.matchedTerms.join(', ')})
              </Text>
            </Text>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}

/** Coloured flag → file → class → function tree with layer-tagged call chains. */
export function DependencyTreeView({
  dependencies,
  environment,
}: {
  readonly dependencies: readonly FlagDependency[];
  readonly environment?: string;
}) {
  const sites = dependencies.reduce((sum, dependency) => sum + dependency.sites.length, 0);
  const count = (status: FlagDependency['status']): number =>
    dependencies.filter((dependency) => dependency.status === status).length;

  return (
    <Box flexDirection="column">
      <Banner title="flag dependency map" subtitle={environment} />
      {dependencies.length === 0 ? (
        <Text color="yellow">No flag dependencies were found in the scanned sources.</Text>
      ) : (
        <>
          <Box marginBottom={1}>
            <Stat label="flags" value={dependencies.length} color="white" />
            <Stat label="usage sites" value={sites} color="white" />
            <Stat label="matched" value={count('matched')} color="green" />
            <Stat label="missing" value={count('missing')} color={count('missing') > 0 ? 'red' : 'gray'} />
            <Stat label="archived" value={count('archived')} color={count('archived') > 0 ? 'yellow' : 'gray'} />
            <Stat label="dynamic" value={count('dynamic')} color="cyan" />
          </Box>
          {dependencies.map((dependency) => (
            <FlagView key={dependency.flagKey} dependency={dependency} />
          ))}
        </>
      )}
    </Box>
  );
}
