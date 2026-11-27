import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface FlagNetwork3DProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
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

export default function FlagNetwork3D({ progress, reducedMotion }: FlagNetwork3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  const [supported, setSupported] = useState<boolean | null>(null);
  progressRef.current = progress;

  useEffect(() => setSupported(hasWebGL()), []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!supported || !mount) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 8);
    const world = new THREE.Group();
    scene.add(world);

    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xb8ff3d,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), coreMaterial);
    world.add(core);

    const innerMaterial = new THREE.MeshBasicMaterial({
      color: 0xb8ff3d,
      transparent: true,
      opacity: 0.09,
    });
    world.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), innerMaterial));

    const haloMaterial = new THREE.MeshBasicMaterial({
      color: 0x5fd7d0,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });
    const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.24, 0), haloMaterial);
    world.add(halo);

    const nodes: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const pointer = { x: 0, y: 0 };
    const nodeCount = 52;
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
      const state = index % 11 === 0 ? 0xff5f56 : index % 5 === 0 ? 0xffb547 : 0xb8ff3d;
      const material = new THREE.MeshBasicMaterial({ color: state });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), material);
      mesh.position.copy(position);
      world.add(mesh);
      nodes.push({ mesh, phase: index * 0.7 });

      const linkGeometry = new THREE.BufferGeometry().setFromPoints([
        position,
        position.clone().multiplyScalar(0.32),
      ]);
      world.add(
        new THREE.Line(
          linkGeometry,
          new THREE.LineBasicMaterial({ color: 0x5fd7d0, transparent: true, opacity: 0.2 }),
        ),
      );
    }

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xb8ff3d,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.012, 6, 96), ringMaterial);
    ring.rotation.x = Math.PI / 2.3;
    world.add(ring);

    const particlePositions = new Float32Array(180 * 3);
    for (let index = 0; index < 180; index += 1) {
      const radius = 2.5 + Math.random() * 1.6;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      particlePositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      particlePositions[index * 3 + 1] = radius * Math.cos(phi);
      particlePositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(
      particleGeometry,
      new THREE.PointsMaterial({ color: 0x5fd7d0, size: 0.022, transparent: true, opacity: 0.55 }),
    );
    world.add(particles);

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

    const onPointerMove = (event: PointerEvent): void => {
      const rect = mount.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onPointerLeave = (): void => {
      pointer.x = 0;
      pointer.y = 0;
    };
    mount.addEventListener('pointermove', onPointerMove);
    mount.addEventListener('pointerleave', onPointerLeave);

    const start = performance.now();
    let frame = 0;
    const draw = (now: number): void => {
      const seconds = (now - start) / 1000;
      const scroll = progressRef.current;
      world.rotation.y = seconds * 0.07 + pointer.x * 0.16 + scroll * 0.75;
      world.rotation.x = -0.1 + pointer.y * 0.1 + scroll * 0.18;
      world.scale.setScalar(1 + scroll * 0.18);
      camera.position.z = 8 - scroll * 2;
      halo.rotation.y = -seconds * 0.12;
      ring.rotation.z = seconds * 0.3;
      ring.position.y = Math.sin(seconds * 0.7) * 0.32;
      particles.rotation.y = -seconds * 0.025;
      for (const node of nodes) {
        const pulse = 0.88 + Math.sin(seconds * 1.3 + node.phase) * 0.16;
        node.mesh.scale.setScalar(pulse);
      }
      renderer.render(scene, camera);
      if (!reducedMotion) frame = window.requestAnimationFrame(draw);
    };
    if (reducedMotion) draw(performance.now());
    else frame = window.requestAnimationFrame(draw);

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerleave', onPointerLeave);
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
    };
  }, [supported, reducedMotion]);

  return (
    <div className="network-stage">
      <div ref={mountRef} className="network-canvas" aria-hidden="true" />
      {supported === false && <NetworkFallback />}
      {supported === null && <div className="network-loading" aria-hidden="true" />}
    </div>
  );
}
