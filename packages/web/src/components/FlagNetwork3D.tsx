import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { NODE_DETAILS, type NodeDetail } from '../data.js';
import type { Theme } from '../theme/storage.js';
import { HamsterLoader } from './ui/HamsterLoader.js';

interface FlagNetwork3DProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly active: boolean;
  readonly theme: Theme;
  readonly onSelect: (detail: NodeDetail | null) => void;
}

interface NetworkPalette {
  readonly core: number;
  readonly inner: number;
  readonly halo: number;
  readonly healthy: number;
  readonly warning: number;
  readonly error: number;
  readonly dynamic: number;
  readonly line: number;
  readonly ring: number;
  readonly particles: number;
}

const PALETTES: Record<Theme, NetworkPalette> = {
  dark: {
    core: 0xb8ff3d,
    inner: 0xb8ff3d,
    halo: 0x5fd7d0,
    healthy: 0xb8ff3d,
    warning: 0xffb547,
    error: 0xff5f56,
    dynamic: 0x5fd7d0,
    line: 0x5fd7d0,
    ring: 0xb8ff3d,
    particles: 0x5fd7d0,
  },
  light: {
    core: 0x477a19,
    inner: 0xa3e635,
    halo: 0x087e8b,
    healthy: 0x287a42,
    warning: 0x9a5b08,
    error: 0xb42318,
    dynamic: 0x087e8b,
    line: 0x477a19,
    ring: 0x477a19,
    particles: 0x087e8b,
  },
};

interface NetworkMaterials {
  readonly core: THREE.MeshBasicMaterial;
  readonly inner: THREE.MeshBasicMaterial;
  readonly halo: THREE.MeshBasicMaterial;
  readonly ring: THREE.MeshBasicMaterial;
  readonly particles: THREE.PointsMaterial;
  readonly nodes: Array<{
    readonly material: THREE.MeshBasicMaterial;
    readonly line: THREE.LineBasicMaterial;
    readonly status: NodeDetail['status'];
  }>;
}

function applyPalette(materials: NetworkMaterials, palette: NetworkPalette): void {
  materials.core.color.setHex(palette.core);
  materials.inner.color.setHex(palette.inner);
  materials.halo.color.setHex(palette.halo);
  materials.ring.color.setHex(palette.ring);
  materials.particles.color.setHex(palette.particles);
  for (const node of materials.nodes) {
    node.material.color.setHex(
      node.status === 'error'
        ? palette.error
        : node.status === 'warning'
          ? palette.warning
          : node.status === 'dynamic'
            ? palette.dynamic
            : palette.healthy,
    );
    node.line.color.setHex(palette.line);
  }
}

interface HoverState {
  readonly detail: NodeDetail;
  readonly x: number;
  readonly y: number;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Static, dependency-free fallback for browsers without WebGL. */
function NetworkFallback() {
  const nodes = Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2;
    const radius = 26 + (index % 3) * 13;
    return {
      x: 100 + Math.cos(angle) * radius,
      y: 100 + Math.sin(angle) * radius,
      state: index % 9 === 0 ? 'error' : index % 4 === 0 ? 'warning' : 'healthy',
    };
  });

  return (
    <div className="network-fallback" aria-label="Static feature flag network preview">
      <svg viewBox="0 0 200 200" role="img" aria-hidden="true">
        <circle cx="100" cy="100" r="82" className="fallback-orbit" />
        <circle cx="100" cy="100" r="54" className="fallback-orbit" />
        {nodes.map((node, index) => (
          <line
            key={`line-${index}`}
            x1="100"
            y1="100"
            x2={node.x}
            y2={node.y}
            className="fallback-link"
          />
        ))}
        {nodes.map((node, index) => (
          <circle
            key={`node-${index}`}
            cx={node.x}
            cy={node.y}
            r={node.state === 'healthy' ? 2.8 : 3.6}
            className={`fallback-node fallback-${node.state}`}
          />
        ))}
        <circle cx="100" cy="100" r="10" className="fallback-core" />
      </svg>
      <span className="fallback-label">STATIC NETWORK PREVIEW</span>
    </div>
  );
}

export default function FlagNetwork3D({
  progress,
  reducedMotion,
  active,
  theme,
  onSelect,
}: FlagNetwork3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const activeRef = useRef(active);
  const selectRef = useRef(onSelect);
  const themeRef = useRef(theme);
  const materialsRef = useRef<NetworkMaterials | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  progressRef.current = progress;
  activeRef.current = active;
  selectRef.current = onSelect;
  themeRef.current = theme;

  useEffect(() => setSupported(hasWebGL()), []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!supported || !mount) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 8);
    const world = new THREE.Group();
    scene.add(world);
    const initial = PALETTES[themeRef.current];

    const coreMaterial = new THREE.MeshBasicMaterial({
      color: initial.core,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), coreMaterial);
    world.add(core);

    const innerMaterial = new THREE.MeshBasicMaterial({
      color: initial.inner,
      transparent: true,
      opacity: 0.09,
    });
    world.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), innerMaterial));

    const haloMaterial = new THREE.MeshBasicMaterial({
      color: initial.halo,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.24, 0), haloMaterial);
    world.add(halo);

    const nodes: Array<{
      mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
      line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
      phase: number;
      detail: NodeDetail;
    }> = [];
    const nodeCount = 46;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let index = 0; index < nodeCount; index += 1) {
      const y = 1 - (index / (nodeCount - 1)) * 2;
      const ringRadius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * index;
      const position = new THREE.Vector3(
        Math.cos(theta) * ringRadius * 2.3,
        y * 2.3,
        Math.sin(theta) * ringRadius * 2.3,
      );
      const detail = NODE_DETAILS[index % NODE_DETAILS.length]!;
      const colour =
        detail.status === 'error'
          ? initial.error
          : detail.status === 'warning'
            ? initial.warning
            : detail.status === 'dynamic'
              ? initial.dynamic
              : initial.healthy;
      const material = new THREE.MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), material);
      mesh.position.copy(position);
      mesh.userData.index = index;
      world.add(mesh);

      const lineMaterial = new THREE.LineBasicMaterial({
        color: initial.line,
        transparent: true,
        opacity: 0.18,
      });
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([position, position.clone().multiplyScalar(0.3)]),
        lineMaterial,
      );
      world.add(line);
      nodes.push({ mesh, line, phase: index * 0.7, detail });
    }

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: initial.ring,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.012, 6, 96), ringMaterial);
    ring.rotation.x = Math.PI / 2.3;
    world.add(ring);

    const particlePositions = new Float32Array(120 * 3);
    for (let index = 0; index < 120; index += 1) {
      const radius = 2.5 + Math.random() * 1.6;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      particlePositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      particlePositions[index * 3 + 1] = radius * Math.cos(phi);
      particlePositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: initial.particles,
      size: 0.022,
      transparent: true,
      opacity: 0.5,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    world.add(particles);

    materialsRef.current = {
      core: coreMaterial,
      inner: innerMaterial,
      halo: haloMaterial,
      ring: ringMaterial,
      particles: particleMaterial,
      nodes: nodes.map((node) => ({
        material: node.mesh.material,
        line: node.line.material,
        status: node.detail.status,
      })),
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pointerParallax = { x: 0, y: 0 };
    let hovered = -1;
    let selected = -1;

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

    const pick = (event: PointerEvent | MouseEvent): number => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(
        nodes.map((node) => node.mesh),
        false,
      )[0];
      return hit ? Number(hit.object.userData.index) : -1;
    };

    const onPointerMove = (event: PointerEvent): void => {
      const rect = mount.getBoundingClientRect();
      const index = pick(event);
      pointerParallax.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerParallax.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      if (index !== hovered) {
        hovered = index;
        if (index >= 0) {
          setHover({
            detail: nodes[index]!.detail,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
          renderer.domElement.style.cursor = 'pointer';
        } else {
          setHover(null);
          renderer.domElement.style.cursor = 'default';
        }
      } else if (index >= 0) {
        setHover({
          detail: nodes[index]!.detail,
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      }
    };

    const onPointerLeave = (): void => {
      hovered = -1;
      pointerParallax.x = 0;
      pointerParallax.y = 0;
      setHover(null);
      renderer.domElement.style.cursor = 'default';
    };

    const onClick = (event: MouseEvent): void => {
      const index = pick(event);
      selected = index === selected ? -1 : index;
      selectRef.current(index >= 0 && selected >= 0 ? nodes[selected]!.detail : null);
    };

    mount.addEventListener('pointermove', onPointerMove);
    mount.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('click', onClick);

    const start = performance.now();
    let frame = 0;
    const draw = (now: number): void => {
      frame = window.requestAnimationFrame(draw);
      if (!activeRef.current) return;
      const seconds = (now - start) / 1000;
      const scroll = progressRef.current;
      const palette = PALETTES[themeRef.current];
      const emphasised = hovered >= 0 ? hovered : selected;
      const focusNode = selected >= 0 ? nodes[selected] : null;

      world.rotation.y = seconds * 0.06 + pointerParallax.x * 0.14 + scroll * 0.7;
      world.rotation.x = -0.1 + pointerParallax.y * 0.1 + scroll * 0.16;
      world.scale.setScalar(1 + scroll * 0.16);
      const targetZ = selected >= 0 ? 6.2 : 8 - scroll * 1.9;
      camera.position.z = reducedMotion
        ? targetZ
        : camera.position.z + (targetZ - camera.position.z) * 0.07;
      if (focusNode) {
        world.rotation.y += -focusNode.mesh.position.x * 0.035;
        world.rotation.x += focusNode.mesh.position.y * 0.025;
      }

      halo.rotation.y = -seconds * 0.1;
      ring.rotation.z = seconds * 0.26;
      ring.position.y = Math.sin(seconds * 0.7) * 0.3;
      particles.rotation.y = -seconds * 0.02;

      for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index]!;
        const isActive = index === emphasised;
        const dimmed = emphasised >= 0 && !isActive;
        const pulse = 0.9 + Math.sin(seconds * 1.2 + node.phase) * 0.12;
        node.mesh.scale.setScalar(pulse * (isActive ? 1.55 : 1));
        node.mesh.material.opacity = dimmed ? 0.2 : isActive ? 1 : 0.88;
        node.line.material.opacity = isActive ? 0.85 : dimmed ? 0.04 : 0.18;
        node.line.material.color.setHex(isActive ? palette.core : palette.line);
      }

      renderer.render(scene, camera);
      if (reducedMotion) window.cancelAnimationFrame(frame);
    };
    if (reducedMotion) draw(performance.now());
    else frame = window.requestAnimationFrame(draw);

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('click', onClick);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      materialsRef.current = null;
    };
  }, [supported, reducedMotion]);

  useEffect(() => {
    if (materialsRef.current) applyPalette(materialsRef.current, PALETTES[theme]);
  }, [theme, supported]);

  return (
    <div className="network-stage">
      <div ref={mountRef} className="network-canvas" aria-hidden="true" />
      {supported === false && <NetworkFallback />}
      {supported === null && (
        <HamsterLoader
          size={5}
          label="Checking 3D support"
          className="fd-hamster-loader--overlay"
        />
      )}
      {hover && (
        <div
          className="node-tooltip"
          style={{ left: `${hover.x}px`, top: `${hover.y}px` }}
          aria-hidden="true"
        >
          <span>{hover.detail.rule}</span> {hover.detail.flag} · {hover.detail.status.toUpperCase()}
        </div>
      )}
    </div>
  );
}
