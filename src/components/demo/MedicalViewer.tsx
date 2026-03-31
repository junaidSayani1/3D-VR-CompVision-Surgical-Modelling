import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type MutableRefObject,
} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  OrbitControls,
  PerspectiveCamera,
} from '@react-three/drei'
import * as THREE from 'three'
import { VRButton } from 'three/addons/webxr/VRButton.js'
import { MAX_DISSECTION_CUTS } from './surgicalTools'

type Landmark = { id: string; position: THREE.Vector3 }

export type WorkflowPhase = 'planning' | 'dissection'

function worldNormalFromEvent(e: ThreeEvent<MouseEvent>): THREE.Vector3 {
  const mesh = e.object as THREE.Mesh
  const geom = mesh.geometry as THREE.BufferGeometry
  const attr = geom.attributes.normal as THREE.BufferAttribute | undefined
  const n = new THREE.Vector3()
  if (e.face && attr) {
    const fa = new THREE.Vector3().fromBufferAttribute(attr, e.face.a)
    const fb = new THREE.Vector3().fromBufferAttribute(attr, e.face.b)
    const fc = new THREE.Vector3().fromBufferAttribute(attr, e.face.c)
    n.addVectors(fa, fb).add(fc).multiplyScalar(1 / 3)
    n.transformDirection(mesh.matrixWorld).normalize()
  } else {
    n.copy(e.camera.position).sub(e.point).normalize()
  }
  return n
}

function AnatomyModel({
  geometry,
  albedoTexture,
  tissueContrast,
  workflowPhase,
  cuts,
  onPlanningClick,
  onDissectionClick,
}: {
  geometry: THREE.BufferGeometry
  albedoTexture: THREE.CanvasTexture
  tissueContrast: number
  workflowPhase: WorkflowPhase
  cuts: THREE.Vector4[]
  onPlanningClick: (point: THREE.Vector3) => void
  onDissectionClick: (point: THREE.Vector3, normal: THREE.Vector3) => void
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const cutUniforms = useMemo(
    () => ({
      uCutCount: { value: 0 },
      uCuts: {
        value: Array.from(
          { length: MAX_DISSECTION_CUTS },
          () => new THREE.Vector4()
        ),
      },
    }),
    []
  )

  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: albedoTexture,
      roughness: 0.45,
      metalness: 0.08,
      flatShading: false,
      side: THREE.DoubleSide,
    })

    m.onBeforeCompile = (shader) => {
      shader.uniforms.uCutCount = cutUniforms.uCutCount
      shader.uniforms.uCuts = cutUniforms.uCuts

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;`
      )
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWPos = worldPosition.xyz;`
      )

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        uniform vec4 uCuts[${MAX_DISSECTION_CUTS}];
        uniform int uCutCount;`
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        for (int i = 0; i < ${MAX_DISSECTION_CUTS}; i++) {
          if (i >= uCutCount) break;
          vec3 cc = uCuts[i].xyz;
          float rr = uCuts[i].w;
          if (distance(vWPos, cc) < rr) discard;
        }
        #include <dithering_fragment>
        `
      )
    }

    m.customProgramCacheKey = () => `cuts-${MAX_DISSECTION_CUTS}`
    return m
  }, [albedoTexture, cutUniforms])

  useEffect(() => {
    mat.userData.baseRoughness = 0.45
  }, [mat])

  useFrame(() => {
    if (!meshRef.current) return
    const m = meshRef.current.material as THREE.MeshStandardMaterial
    const base = (m.userData.baseRoughness as number) ?? 0.45
    m.roughness = THREE.MathUtils.lerp(base, 0.15, tissueContrast)

    const n = Math.min(cuts.length, MAX_DISSECTION_CUTS)
    cutUniforms.uCutCount.value = n
    for (let i = 0; i < MAX_DISSECTION_CUTS; i++) {
      if (i < n) {
        cutUniforms.uCuts.value[i].copy(cuts[i])
      } else {
        cutUniforms.uCuts.value[i].set(0, 0, 0, 0)
      }
    }
  })

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!e.point) return
    const p = e.point.clone()
    if (workflowPhase === 'planning') {
      onPlanningClick(p)
    } else {
      const normal = worldNormalFromEvent(e)
      onDissectionClick(p, normal)
    }
  }

  const cursorClass =
    workflowPhase === 'dissection' ? 'dissect-cursor' : 'plan-cursor'

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={mat}
      castShadow
      receiveShadow
      onClick={handleClick}
      onPointerOver={() => {
        document.body.classList.add(cursorClass)
      }}
      onPointerOut={() => {
        document.body.classList.remove('plan-cursor', 'dissect-cursor')
      }}
    />
  )
}

function LandmarkPins({ points }: { points: Landmark[] }) {
  return (
    <group>
      {points.map((p) => (
        <mesh key={p.id} position={p.position}>
          <sphereGeometry args={[0.035, 16, 16]} />
          <meshStandardMaterial
            color="#ff6b4a"
            emissive="#aa2200"
            emissiveIntensity={0.35}
            roughness={0.3}
          />
        </mesh>
      ))}
    </group>
  )
}

function CauteryBurst({ position }: { position: THREE.Vector3 }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const t0 = useRef(Date.now())

  useFrame(() => {
    const t = (Date.now() - t0.current) / 550
    const k = THREE.MathUtils.smoothstep(t, 0, 1)
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = 3.5 * (1 - k)
      mat.opacity = 1 - k
      meshRef.current.scale.setScalar(0.12 + k * 0.35)
    }
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.55 * (1 - k)
      ringRef.current.scale.setScalar(0.25 + k * 0.9)
    }
  })

  return (
    <group position={position}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[1, 20, 20]} />
        <meshStandardMaterial
          color="#ff9444"
          emissive="#ff2e00"
          emissiveIntensity={3.5}
          transparent
          opacity={1}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.85, 1.05, 32]} />
        <meshBasicMaterial
          color="#ffcc66"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

function CameraTaskProbe({
  onAngles,
}: {
  onAngles: (polar: number, azimuth: number) => void
}) {
  const { camera } = useThree()
  useFrame(() => {
    const sph = new THREE.Spherical()
    sph.setFromVector3(camera.position)
    onAngles(sph.phi, sph.theta)
  })
  return null
}

export type LandmarkPoint = Landmark

type Props = {
  geometry: THREE.BufferGeometry | null
  albedoTexture: THREE.CanvasTexture | null
  tissueContrast: number
  landmarks: Landmark[]
  workflowPhase: WorkflowPhase
  cuts: THREE.Vector4[]
  cauteryBursts: { id: string; position: THREE.Vector3 }[]
  onPlanningClick: (point: THREE.Vector3) => void
  onDissectionClick: (point: THREE.Vector3, normal: THREE.Vector3) => void
  onOrbitChange: (polar: number, azimuth: number) => void
  glRef: MutableRefObject<THREE.WebGLRenderer | null>
}

export function MedicalViewer({
  geometry,
  albedoTexture,
  tissueContrast,
  landmarks,
  workflowPhase,
  cuts,
  cauteryBursts,
  onPlanningClick,
  onDissectionClick,
  onOrbitChange,
  glRef,
}: Props) {
  const handleAngles = useCallback(
    (polar: number, azimuth: number) => {
      onOrbitChange(polar, azimuth)
    },
    [onOrbitChange]
  )

  if (!geometry || !albedoTexture) {
    return (
      <div className="viewer-placeholder">
        <p>Upload a scan or load the demo volume to reconstruct in 3D.</p>
      </div>
    )
  }

  return (
    <div className="viewer-canvas-wrap">
      <Canvas
        shadows
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          glRef.current = gl
          gl.xr.enabled = true
        }}
      >
        <color attach="background" args={['#070a10']} />
        <PerspectiveCamera makeDefault position={[1.35, 0.85, 1.35]} fov={42} />
        <ambientLight intensity={0.35} />
        <spotLight
          position={[3, 4, 2]}
          angle={0.4}
          penumbra={0.5}
          intensity={1.2}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <hemisphereLight intensity={0.4} groundColor="#102030" color="#cfefff" />
        <AnatomyModel
          geometry={geometry}
          albedoTexture={albedoTexture}
          tissueContrast={tissueContrast}
          workflowPhase={workflowPhase}
          cuts={cuts}
          onPlanningClick={onPlanningClick}
          onDissectionClick={onDissectionClick}
        />
        <LandmarkPins points={landmarks} />
        {cauteryBursts.map((b) => (
          <CauteryBurst key={b.id} position={b.position} />
        ))}
        <ContactShadows
          position={[0, -0.35, 0]}
          opacity={0.55}
          scale={12}
          blur={2.5}
          far={4}
        />
        <Environment preset="city" />
        <OrbitControls
          enableDamping
          dampingFactor={0.08}
          minDistance={0.85}
          maxDistance={4}
          maxPolarAngle={Math.PI * 0.92}
        />
        <CameraTaskProbe onAngles={handleAngles} />
      </Canvas>
    </div>
  )
}

export function attachVRButton(
  gl: THREE.WebGLRenderer | null,
  container: HTMLElement | null
) {
  if (!gl || !container) return () => {}
  const btn = VRButton.createButton(gl)
  btn.style.position = 'relative'
  btn.style.bottom = 'auto'
  btn.style.right = 'auto'
  btn.style.marginTop = '0'
  container.appendChild(btn)
  return () => {
    if (container.contains(btn)) container.removeChild(btn)
  }
}
