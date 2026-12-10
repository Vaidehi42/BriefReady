'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

const DOC_COUNT = 16
const STATUS_COLORS = ['#34d399', '#fbbf24', '#fb7185', '#60a5fa'].map((c) => new THREE.Color(c))
const PAPER_RAW = new THREE.Color('#1a1b28')
const PAPER_VERIFIED = new THREE.Color('#eceef6')
const INK_RAW = new THREE.Color('#3b3d55')
const INK_VERIFIED = new THREE.Color('#9396ad')

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function hash(n: number) {
  const s = Math.sin(n * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

function Doc({ index, speed, span }: { index: number; speed: number; span: number }) {
  const group = useRef<THREE.Group>(null)
  const lane = index % 4

  const seed = useMemo(() => {
    const r = (k: number) => hash(index * 7.13 + k)
    return {
      y: (r(1) - 0.5) * 3.6,
      z: (r(2) - 0.5) * 2.6,
      rx: (r(3) - 0.5) * 1.3,
      ry: (r(4) - 0.5) * 1.8,
      rz: (r(5) - 0.5) * 1.5,
      wobble: 0.5 + r(6) * 0.8,
      lines: Array.from({ length: 6 }, (_, j) => 0.3 + hash(index * 13.7 + j) * 0.62),
    }
  }, [index])

  const materials = useMemo(
    () => ({
      paper: new THREE.MeshStandardMaterial({ color: PAPER_RAW, roughness: 0.55, metalness: 0.05 }),
      ink: new THREE.MeshStandardMaterial({ color: INK_RAW, roughness: 0.8 }),
      tag: new THREE.MeshStandardMaterial({
        color: STATUS_COLORS[lane],
        emissive: STATUS_COLORS[lane],
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0,
      }),
    }),
    [lane],
  )

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const phase = (t * speed + index / DOC_COUNT) % 1
    const x = -span + phase * span * 2
    const k = smoothstep(-0.7, 0.7, x)
    const laneY = (1.5 - lane) * 0.92
    const lerp = THREE.MathUtils.lerp

    g.position.set(
      x,
      lerp(seed.y + Math.sin(t * seed.wobble + index) * 0.18, laneY, k),
      lerp(seed.z, 0, k),
    )
    g.rotation.set(
      lerp(seed.rx + Math.sin(t * 0.6 + index) * 0.12, -0.04, k),
      lerp(seed.ry + Math.cos(t * 0.4 + index) * 0.1, 0, k),
      lerp(seed.rz, 0, k),
    )
    const fade = smoothstep(0, 0.07, phase) * (1 - smoothstep(0.93, 1, phase))
    g.scale.setScalar(Math.max(fade, 0.001) * lerp(0.95, 0.6, k))

    materials.paper.color.lerpColors(PAPER_RAW, PAPER_VERIFIED, k)
    materials.ink.color.lerpColors(INK_RAW, INK_VERIFIED, k)
    materials.tag.opacity = k
    materials.tag.emissiveIntensity = k * 1.4
  })

  return (
    <group ref={group}>
      <RoundedBox args={[1.1, 1.45, 0.03]} radius={0.03} smoothness={3} material={materials.paper} />
      <mesh position={[-0.27, 0.56, 0.02]} material={materials.tag}>
        <boxGeometry args={[0.36, 0.08, 0.006]} />
      </mesh>
      {seed.lines.map((w, j) => (
        <mesh key={j} position={[-0.42 + (w * 0.84) / 2, 0.34 - j * 0.15, 0.02]} material={materials.ink}>
          <boxGeometry args={[w * 0.84, 0.045, 0.004]} />
        </mesh>
      ))}
    </group>
  )
}

function Gate() {
  const orbit = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (orbit.current) orbit.current.rotation.x = clock.elapsedTime * 0.35
  })

  return (
    <group>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[2.35, 0.014, 16, 180]} />
        <meshStandardMaterial color="#6366f1" emissive="#a5b4fc" emissiveIntensity={2.2} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[2.62, 0.004, 8, 180]} />
        <meshBasicMaterial color="#8b5cf6" transparent opacity={0.35} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[2.35, 96]} />
        <meshBasicMaterial color="#6366f1" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={orbit}>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((a) => (
          <mesh key={a} position={[0, Math.cos(a) * 2.35, Math.sin(a) * 2.35]}>
            <sphereGeometry args={[0.05, 16, 16]} />
            <meshBasicMaterial color="#c7d2fe" />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Rig({ loginComposition }: { loginComposition: boolean }) {
  useFrame(({ camera, pointer }) => {
    const parallax = loginComposition ? 0.14 : 1
    camera.position.x += (pointer.x * 0.9 * parallax - camera.position.x) * 0.035
    camera.position.y += (pointer.y * 0.5 * parallax - camera.position.y) * 0.035
    camera.lookAt(0, 0, 0)
  })
  return null
}

function Stage({ speed, loginComposition }: { speed: number; loginComposition: boolean }) {
  const { width, height } = useThree((s) => s.viewport)
  const offsetX = loginComposition ? 0 : width * 0.24
  const span = Math.min(8, width * 0.34)
  const maxExtentX = Math.max(span * 0.64 + 0.9, 2.4)
  const stageScale = loginComposition
    ? Math.max(0.3, Math.min(1.3, (width - 0.8) / (maxExtentX * 2), (height - 0.8) / 5))
    : 1

  return (
    <group position={[offsetX, loginComposition ? 0 : -0.2, 0]} rotation={[0, -0.38, 0]} scale={stageScale}>
      <Gate />
      {Array.from({ length: DOC_COUNT }, (_, i) => (
        <Doc key={i} index={i} speed={speed} span={span} />
      ))}
    </group>
  )
}

export default function HeroScene({ active = true, variant = 'landing' }: { active?: boolean; variant?: 'landing' | 'login' }) {
  const loginComposition = variant === 'login'
  const speed = 0.04
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      camera={{ position: loginComposition ? [0, 0, 10.5] : [0, 0, 10], fov: 38 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      eventSource={typeof document !== 'undefined' ? document.body : undefined}
      eventPrefix="client"
      aria-hidden="true"
    >
      <ambientLight intensity={loginComposition ? 1.25 : 0.55} />
      <directionalLight position={[4, 6, 6]} intensity={loginComposition ? 1.9 : 1.4} />
      {loginComposition && <directionalLight position={[-4, 2, 4]} intensity={1.4} color="#dbeafe" />}
      {loginComposition && <pointLight position={[-3, 1, 2]} intensity={0.9} distance={7} color="#cbd5e1" />}
      <pointLight
        position={[0, 0, 1.5]}
        intensity={loginComposition ? 3.8 : 6}
        distance={loginComposition ? 8 : 6}
        color={loginComposition ? '#93c5fd' : '#8b5cf6'}
      />
      <Stage speed={speed} loginComposition={loginComposition} />
      <Rig loginComposition={loginComposition} />
    </Canvas>
  )
}
