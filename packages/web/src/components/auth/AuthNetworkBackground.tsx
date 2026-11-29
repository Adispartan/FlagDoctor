import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion.js';
import { useTheme } from '../../theme/ThemeProvider.js';

type NodeKind = 'matched' | 'missing' | 'code';

interface NetworkNode {
  readonly nx: number;
  readonly ny: number;
  readonly radius: number;
  readonly kind: NodeKind;
  readonly phase: number;
  readonly pulseSpeed: number;
  readonly driftX: number;
  readonly driftY: number;
  readonly driftSpeed: number;
  readonly depth: number;
}

interface NetworkEdge {
  readonly from: number;
  readonly to: number;
  readonly bend: number;
  readonly phase: number;
  readonly brightSpeed: number;
  readonly particle: boolean;
  readonly particleSpeed: number;
  readonly particleOffset: number;
}

interface Palette {
  readonly matched: string;
  readonly missing: string;
  readonly code: string;
  readonly line: string;
  readonly particle: string;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Central rectangle kept clear so the form never sits on top of bright paths. */
function inNegativeSpace(x: number, y: number): boolean {
  return x > 0.26 && x < 0.74 && y > 0.16 && y < 0.84;
}

function createNetwork(count: number): { nodes: NetworkNode[]; edges: NetworkEdge[] } {
  const random = seededRandom(20261129);
  const regions = [
    { minX: 0.03, maxX: 0.24, minY: 0.05, maxY: 0.95 },
    { minX: 0.76, maxX: 0.97, minY: 0.05, maxY: 0.95 },
    { minX: 0.24, maxX: 0.76, minY: 0.02, maxY: 0.14 },
    { minX: 0.24, maxX: 0.76, minY: 0.86, maxY: 0.98 },
  ];
  const nodes: NetworkNode[] = [];
  for (let index = 0; index < count; index += 1) {
    const region = regions[index % regions.length]!;
    const nx = region.minX + random() * (region.maxX - region.minX);
    const ny = region.minY + random() * (region.maxY - region.minY);
    const kindRoll = random();
    const kind: NodeKind = kindRoll < 0.34 ? 'matched' : kindRoll < 0.52 ? 'missing' : 'code';
    nodes.push({
      nx,
      ny,
      radius: 1.6 + random() * 2.4,
      kind,
      phase: random() * Math.PI * 2,
      pulseSpeed: 0.5 + random() * 0.9,
      driftX: 2 + random() * 6,
      driftY: 2 + random() * 5,
      driftSpeed: 0.08 + random() * 0.16,
      depth: 0.4 + random() * 0.6,
    });
  }

  const edges: NetworkEdge[] = [];
  const distance = (a: NetworkNode, b: NetworkNode): number => Math.hypot(a.nx - b.nx, a.ny - b.ny);
  const controlPoint = (a: NetworkNode, b: NetworkNode, bend: number) => ({
    x: (a.nx + b.nx) / 2 + (b.ny - a.ny) * bend,
    y: (a.ny + b.ny) / 2 - (b.nx - a.nx) * bend,
  });

  for (let index = 0; index < nodes.length; index += 1) {
    const source = nodes[index]!;
    const candidates = nodes
      .map((node, candidateIndex) => ({ node, candidateIndex }))
      .filter(
        ({ node, candidateIndex }) => candidateIndex !== index && distance(source, node) < 0.34,
      )
      .sort((a, b) => distance(source, a.node) - distance(source, b.node))
      .slice(0, 2);
    for (const { node, candidateIndex } of candidates) {
      const bend = (random() - 0.5) * 0.22;
      const control = controlPoint(source, node, bend);
      const midpoint = controlPoint(source, node, 0);
      if (inNegativeSpace(midpoint.x, midpoint.y) || inNegativeSpace(control.x, control.y))
        continue;
      edges.push({
        from: index,
        to: candidateIndex,
        bend,
        phase: random() * Math.PI * 2,
        brightSpeed: 0.25 + random() * 0.4,
        particle: random() < 0.28,
        particleSpeed: 0.035 + random() * 0.035,
        particleOffset: random(),
      });
    }
  }

  return { nodes, edges };
}

function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string): string =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    matched: token('--accent-text', '#b8ff3d'),
    missing: token('--danger-text', '#ff5f56'),
    code: token('--info-text', '#5fd7d0'),
    line: token('--text-secondary', '#8c9b8f'),
    particle: token('--accent-text', '#b8ff3d'),
  };
}

function quadraticPoint(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  bx: number,
  by: number,
  t: number,
): { x: number; y: number } {
  const inverse = 1 - t;
  return {
    x: inverse * inverse * ax + 2 * inverse * t * cx + t * t * bx,
    y: inverse * inverse * ay + 2 * inverse * t * cy + t * t * by,
  };
}

/**
 * Ambient decorative network for the unauthenticated pages. It is purely visual:
 * no flag names, no live data, and no interaction. The animation state lives in
 * refs and requestAnimationFrame, never in React state.
 */
export function AuthNetworkBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    let width = 0;
    let height = 0;
    let network = createNetwork(12);
    let palette = readPalette();
    let frame = 0;
    let running = false;
    const parallax = { x: 0, y: 0, targetX: 0, targetY: 0 };

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const density = width < 600 ? 12 : width < 1000 ? 18 : 28;
      network = createNetwork(density);
      palette = readPalette();
      if (reducedMotion) draw(0);
    };

    const nodePosition = (node: NetworkNode, time: number): { x: number; y: number } => ({
      x:
        node.nx * width +
        Math.sin(time * node.driftSpeed + node.phase) * node.driftX +
        parallax.x * node.depth,
      y:
        node.ny * height +
        Math.cos(time * node.driftSpeed + node.phase) * node.driftY +
        parallax.y * node.depth,
    });

    const draw = (timestamp: number): void => {
      const time = timestamp * 0.001;
      parallax.x += (parallax.targetX - parallax.x) * 0.04;
      parallax.y += (parallax.targetY - parallax.y) * 0.04;
      context.clearRect(0, 0, width, height);

      const positions = network.nodes.map((node) => nodePosition(node, time));

      for (const edge of network.edges) {
        const from = positions[edge.from];
        const to = positions[edge.to];
        if (!from || !to) continue;
        const controlX = (from.x + to.x) / 2 + (to.y - from.y) * edge.bend;
        const controlY = (from.y + to.y) / 2 - (to.x - from.x) * edge.bend;
        const brightness = 0.5 + 0.5 * Math.sin(time * edge.brightSpeed + edge.phase);
        context.globalAlpha = 0.045 + brightness * 0.055;
        context.strokeStyle = palette.line;
        context.lineWidth = 0.8;
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.quadraticCurveTo(controlX, controlY, to.x, to.y);
        context.stroke();

        if (!edge.particle) continue;
        const progress = (time * edge.particleSpeed + edge.particleOffset) % 1;
        const point = quadraticPoint(from.x, from.y, controlX, controlY, to.x, to.y, progress);
        const trail = quadraticPoint(
          from.x,
          from.y,
          controlX,
          controlY,
          to.x,
          to.y,
          Math.max(0, progress - 0.05),
        );
        context.globalAlpha = 0.22;
        context.strokeStyle = palette.particle;
        context.lineWidth = 1.1;
        context.beginPath();
        context.moveTo(trail.x, trail.y);
        context.lineTo(point.x, point.y);
        context.stroke();
        context.globalAlpha = 0.68;
        context.fillStyle = palette.particle;
        context.beginPath();
        context.arc(point.x, point.y, 1.5, 0, Math.PI * 2);
        context.fill();
      }

      for (let nodeIndex = 0; nodeIndex < network.nodes.length; nodeIndex += 1) {
        const node = network.nodes[nodeIndex]!;
        const position = positions[nodeIndex];
        if (!position) continue;
        const color = palette[node.kind];
        const pulse = 0.5 + 0.5 * Math.sin(time * node.pulseSpeed + node.phase);
        const radius = node.radius * (0.86 + pulse * 0.24);
        context.fillStyle = color;
        context.globalAlpha = 0.035 + pulse * 0.045;
        context.beginPath();
        context.arc(position.x, position.y, radius * 4, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 0.42 + pulse * 0.3;
        context.beginPath();
        context.arc(position.x, position.y, radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    };

    const tick = (timestamp: number): void => {
      draw(timestamp);
      frame = window.requestAnimationFrame(tick);
    };
    const start = (): void => {
      if (running || reducedMotion) return;
      running = true;
      frame = window.requestAnimationFrame(tick);
    };
    const stop = (): void => {
      if (!running) return;
      window.cancelAnimationFrame(frame);
      running = false;
    };
    const onVisibility = (): void => {
      if (document.hidden) stop();
      else start();
    };
    const onPointer = (event: PointerEvent): void => {
      parallax.targetX = (event.clientX / Math.max(1, width) - 0.5) * 10;
      parallax.targetY = (event.clientY / Math.max(1, height) - 0.5) * 8;
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    resize();
    if (!reducedMotion) start();

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="auth-network-background"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 0,
      }}
    />
  );
}
