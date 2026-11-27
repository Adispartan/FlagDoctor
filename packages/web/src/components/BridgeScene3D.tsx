import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BRIDGE_REFERENCES, type NodeDetail } from '../data.js';

interface BridgeScene3DProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly active: boolean;
  readonly onSelect: (detail: NodeDetail | null) => void;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function labelTexture(title: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgba(8, 12, 9, 0.94)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = accent;
    context.lineWidth = 3;
    context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    context.fillStyle = accent;
    context.font = '600 36px ui-monospace, monospace';
    context.fillText(title, 24, 58);
    context.fillStyle = '#8c9b8f';
    context.font = '22px ui-monospace, monospace';
    context.fillText('ILLUSTRATIVE REFERENCE', 24, 98);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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
  onSelect,
}: BridgeScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const activeRef = useRef(active);
  const selectRef = useRef(onSelect);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [hover, setHover] = useState<NodeDetail | null>(null);
  progressRef.current = progress;
  activeRef.current = active;
  selectRef.current = onSelect;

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

    const sourceGroup = new THREE.Group();
    sourceGroup.position.x = -3.1;
    const envGroup = new THREE.Group();
    envGroup.position.x = 3.1;
    world.add(sourceGroup, envGroup);

    const textures: THREE.CanvasTexture[] = [];
    const accents = ['#ff5f56', '#ffb547', '#b8ff3d', '#5fd7d0'];
    const targets: Array<THREE.Object3D> = [];
    const connections: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = [];
    const sourceMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];

    BRIDGE_REFERENCES.forEach((detail, index) => {
      const y = 1.35 - index * 0.9;
      const accent = accents[index % accents.length]!;

      const texture = labelTexture(detail.file, accent);
      textures.push(texture);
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
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 14),
        new THREE.MeshBasicMaterial({ color: nodeColour, transparent: true, opacity: 0.95 }),
      );
      node.position.set(0, y, 0);
      node.userData.index = index;
      envGroup.add(node);
      targets.push(node);

      const connection = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(1.05, y, 0),
          new THREE.Vector3(-0.14, y, 0),
        ]),
        new THREE.LineBasicMaterial({ color: nodeColour, transparent: true, opacity: 0.32 }),
      );
      world.add(connection);
      connections.push(connection);
    });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.008, 6, 64),
      new THREE.MeshBasicMaterial({ color: 0x5fd7d0, transparent: true, opacity: 0.45 }),
    );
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
    const dust = new THREE.Points(
      dustGeometry,
      new THREE.PointsMaterial({ color: 0x5fd7d0, size: 0.02, transparent: true, opacity: 0.35 }),
    );
    world.add(dust);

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
      textures.forEach((texture) => texture.dispose());
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [supported, reducedMotion]);

  return (
    <div className="bridge-stage">
      <div ref={mountRef} className="bridge-canvas" aria-hidden="true" />
      {supported === false && <BridgeFallback />}
      {supported === null && <div className="network-loading" aria-hidden="true" />}
      {hover && (
        <div className="bridge-tooltip" aria-hidden="true">
          {hover.rule} · {hover.flag}
        </div>
      )}
    </div>
  );
}
