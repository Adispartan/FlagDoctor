import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BRIDGE_REFERENCES, type NodeDetail } from '../data.js';
import type { Theme } from '../theme/storage.js';
import { HamsterLoader } from './ui/HamsterLoader.js';

interface BridgeScene3DProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly active: boolean;
  readonly theme: Theme;
  readonly onSelect: (detail: NodeDetail | null) => void;
}

interface BridgePalette {
  readonly error: string;
  readonly warning: string;
  readonly healthy: string;
  readonly info: string;
  readonly labelBackground: string;
  readonly labelText: string;
  readonly ring: number;
  readonly dust: number;
}

const PALETTES: Record<Theme, BridgePalette> = {
  dark: {
    error: '#ff5f56',
    warning: '#ffb547',
    healthy: '#b8ff3d',
    info: '#5fd7d0',
    labelBackground: 'rgba(8, 12, 9, 0.94)',
    labelText: '#8c9b8f',
    ring: 0x5fd7d0,
    dust: 0x5fd7d0,
  },
  light: {
    error: '#b42318',
    warning: '#9a5b08',
    healthy: '#287a42',
    info: '#087e8b',
    labelBackground: 'rgba(255, 255, 255, 0.96)',
    labelText: '#637164',
    ring: 0x087e8b,
    dust: 0x087e8b,
  },
};

function stateColour(palette: BridgePalette, index: number): string {
  const states = ['error', 'warning', 'healthy', 'info'] as const;
  return palette[states[index % states.length]!];
}

interface LabelRecord {
  readonly texture: THREE.CanvasTexture;
  readonly context: CanvasRenderingContext2D | null;
  readonly title: string;
  readonly index: number;
}

function drawLabel(record: LabelRecord, palette: BridgePalette): void {
  const context = record.context;
  if (!context) return;
  const accent = stateColour(palette, record.index);
  context.clearRect(0, 0, 512, 128);
  context.fillStyle = palette.labelBackground;
  context.fillRect(0, 0, 512, 128);
  context.strokeStyle = accent;
  context.lineWidth = 3;
  context.strokeRect(2, 2, 508, 124);
  context.fillStyle = accent;
  context.font = '600 36px ui-monospace, monospace';
  context.fillText(record.title, 24, 58);
  context.fillStyle = palette.labelText;
  context.font = '22px ui-monospace, monospace';
  context.fillText('ILLUSTRATIVE REFERENCE', 24, 98);
  record.texture.needsUpdate = true;
}

interface BridgeMaterials {
  readonly labels: LabelRecord[];
  readonly nodes: THREE.MeshBasicMaterial[];
  readonly connections: THREE.LineBasicMaterial[];
  readonly ring: THREE.MeshBasicMaterial;
  readonly dust: THREE.PointsMaterial;
}

function applyBridgePalette(materials: BridgeMaterials, palette: BridgePalette): void {
  materials.labels.forEach((label) => drawLabel(label, palette));
  materials.nodes.forEach((material, index) => material.color.set(stateColour(palette, index)));
  materials.connections.forEach((material, index) =>
    material.color.set(stateColour(palette, index)),
  );
  materials.ring.color.setHex(palette.ring);
  materials.dust.color.setHex(palette.dust);
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function createLabelRecord(title: string, index: number, palette: BridgePalette): LabelRecord {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const record: LabelRecord = { texture, context: canvas.getContext('2d'), title, index };
  drawLabel(record, palette);
  return record;
}

function BridgeFallback() {
  return (
    <div className="bridge-fallback" aria-label="Static source to environment diagram">
      <div className="bridge-fallback-col">
        <span>checkout.ts</span>
        <span>theme.ts</span>
        <span>ui.ts</span>
        <span>runtime.ts</span>
      </div>
      <div className="bridge-fallback-links" aria-hidden="true">
        <i className="ok" />
        <i className="warn" />
        <i className="missing" />
        <i className="info" />
      </div>
      <div className="bridge-fallback-col">
        <span>new_checkout</span>
        <span>font_size</span>
        <span>legacy_banner</span>
        <span>runtime_key</span>
      </div>
    </div>
  );
}

export default function BridgeScene3D({
  progress,
  reducedMotion,
  active,
  theme,
  onSelect,
}: BridgeScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const activeRef = useRef(active);
  const selectRef = useRef(onSelect);
  const themeRef = useRef(theme);
  const paletteRef = useRef<BridgeMaterials | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [hover, setHover] = useState<NodeDetail | null>(null);
  progressRef.current = progress;
  activeRef.current = active;
  selectRef.current = onSelect;
  themeRef.current = theme;

  useEffect(() => setSupported(hasWebGL()), []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!supported || !mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);
    camera.position.set(0, 0, 9);
    const world = new THREE.Group();
    scene.add(world);
    const palette = PALETTES[themeRef.current];

    const sourceGroup = new THREE.Group();
    sourceGroup.position.x = -3.1;
    const envGroup = new THREE.Group();
    envGroup.position.x = 3.1;
    world.add(sourceGroup, envGroup);

    const labels: LabelRecord[] = [];
    const targets: Array<THREE.Object3D> = [];
    const connections: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = [];
    const sourceMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
    const nodeMaterials: THREE.MeshBasicMaterial[] = [];

    BRIDGE_REFERENCES.forEach((detail, index) => {
      const y = 1.35 - index * 0.9;
      const accent = stateColour(palette, index);

      const label = createLabelRecord(detail.file, index, palette);
      labels.push(label);
      const texture = label.texture;
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(2.15, 0.54),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }),
      );
      panel.position.set(0, y, 0);
      panel.userData.index = index;
      sourceGroup.add(panel);
      sourceMeshes.push(panel);
      targets.push(panel);

      const nodeColour = new THREE.Color(accent);
      const nodeMaterial = new THREE.MeshBasicMaterial({
        color: nodeColour,
        transparent: true,
        opacity: 0.95,
      });
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), nodeMaterial);
      node.position.set(0, y, 0);
      node.userData.index = index;
      envGroup.add(node);
      targets.push(node);
      nodeMaterials.push(nodeMaterial);

      const connectionMaterial = new THREE.LineBasicMaterial({
        color: nodeColour,
        transparent: true,
        opacity: 0.32,
      });
      const connection = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(1.05, y, 0),
          new THREE.Vector3(-0.14, y, 0),
        ]),
        connectionMaterial,
      );
      world.add(connection);
      connections.push(connection);
    });

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: palette.ring,
      transparent: true,
      opacity: 0.45,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.008, 6, 64), ringMaterial);
    ring.rotation.x = Math.PI / 2;
    world.add(ring);

    const dustPositions = new Float32Array(80 * 3);
    for (let index = 0; index < 80; index += 1) {
      dustPositions[index * 3] = (Math.random() - 0.5) * 9;
      dustPositions[index * 3 + 1] = (Math.random() - 0.5) * 5;
      dustPositions[index * 3 + 2] = (Math.random() - 0.5) * 2;
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMaterial = new THREE.PointsMaterial({
      color: palette.dust,
      size: 0.02,
      transparent: true,
      opacity: 0.35,
    });
    const dust = new THREE.Points(dustGeometry, dustMaterial);
    world.add(dust);

    paletteRef.current = {
      labels,
      nodes: nodeMaterials,
      connections: connections.map((connection) => connection.material),
      ring: ringMaterial,
      dust: dustMaterial,
    };

    const resize = (): void => {
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovered = -1;
    let selected = -1;

    const pick = (event: MouseEvent | PointerEvent): number => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(targets, false)[0];
      return hit ? Number(hit.object.userData.index) : -1;
    };

    const onPointerMove = (event: PointerEvent): void => {
      const index = pick(event);
      if (index !== hovered) {
        hovered = index;
        setHover(index >= 0 ? BRIDGE_REFERENCES[index]! : null);
        renderer.domElement.style.cursor = index >= 0 ? 'pointer' : 'default';
      }
    };
    const onPointerLeave = (): void => {
      hovered = -1;
      setHover(null);
      renderer.domElement.style.cursor = 'default';
    };
    const onClick = (event: MouseEvent): void => {
      const index = pick(event);
      selected = index === selected ? -1 : index;
      selectRef.current(index >= 0 && selected >= 0 ? BRIDGE_REFERENCES[selected]! : null);
    };

    mount.addEventListener('pointermove', onPointerMove);
    mount.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('click', onClick);

    let frame = 0;
    const draw = (): void => {
      frame = window.requestAnimationFrame(draw);
      if (!activeRef.current) return;
      const scroll = progressRef.current;
      const emphasised = hovered >= 0 ? hovered : selected;
      camera.position.z = 9 - scroll * 2.3;
      world.rotation.y = -0.1 + scroll * 0.28;
      world.rotation.x = 0.04 + scroll * 0.06;
      ring.rotation.z += 0.006;
      dust.rotation.z += 0.0008;

      for (let index = 0; index < connections.length; index += 1) {
        const isActive = index === emphasised;
        const dimmed = emphasised >= 0 && !isActive;
        connections[index]!.material.opacity = isActive ? 0.95 : dimmed ? 0.06 : 0.3;
        sourceMeshes[index]!.material.opacity = dimmed ? 0.35 : 1;
      }
      renderer.render(scene, camera);
      if (reducedMotion) window.cancelAnimationFrame(frame);
    };
    draw();

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('click', onClick);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
      });
      labels.forEach((label) => label.texture.dispose());
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      paletteRef.current = null;
    };
  }, [supported, reducedMotion]);

  useEffect(() => {
    if (paletteRef.current) applyBridgePalette(paletteRef.current, PALETTES[theme]);
  }, [theme, supported]);

  return (
    <div className="bridge-stage">
      <div ref={mountRef} className="bridge-canvas" aria-hidden="true" />
      {supported === false && <BridgeFallback />}
      {supported === null && (
        <HamsterLoader
          size={5}
          label="Checking 3D support"
          className="fd-hamster-loader--overlay"
        />
      )}
      {hover && (
        <div className="bridge-tooltip" aria-hidden="true">
          {hover.rule} · {hover.flag}
        </div>
      )}
    </div>
  );
}
