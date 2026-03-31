import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { attachVRButton, MedicalViewer } from './MedicalViewer'
import type { WorkflowPhase } from './MedicalViewer'
import {
  buildHeightfieldFromImage,
  createSyntheticScanDataUrl,
  loadImage,
} from '../../lib/heightfieldFromImage'
import {
  MAX_DISSECTION_CUTS,
  SURGICAL_TOOLS,
  type SurgicalToolId,
} from './surgicalTools'

type TaskId =
  | 'ingest'
  | 'reconstruct'
  | 'orient'
  | 'landmarks'
  | 'dissection'
  | 'tissue'
  | 'vr'

const TASKS: { id: TaskId; title: string; detail: string }[] = [
  {
    id: 'ingest',
    title: 'Ingest imaging',
    detail: 'Upload an X-ray, MRI slice, or fluoroscopy still (PNG/JPEG).',
  },
  {
    id: 'reconstruct',
    title: 'Surface reconstruction',
    detail: 'Intensity-driven heightfield + tissue coloring (client-side only).',
  },
  {
    id: 'orient',
    title: 'Standard orientation',
    detail: 'Orbit until you have a clear coronal-style view (polar ~0.55–0.95 rad).',
  },
  {
    id: 'landmarks',
    title: 'Surgical landmarks',
    detail: 'Click the anatomy to place at least three planning pins.',
  },
  {
    id: 'dissection',
    title: 'Dissection phase',
    detail: 'Press Next, pick a tool, and operate on the 3D model.',
  },
  {
    id: 'tissue',
    title: 'Soft-tissue window',
    detail: 'Adjust the tissue interaction slider to emphasize contrast.',
  },
  {
    id: 'vr',
    title: 'Immersive preview',
    detail: 'Use Enter VR (if supported) for headset preview of the scene.',
  },
]

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function DemoView() {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null)
  const [albedoTexture, setAlbedoTexture] =
    useState<THREE.CanvasTexture | null>(null)
  const [landmarks, setLandmarks] = useState<
    { id: string; position: THREE.Vector3 }[]
  >([])
  const [workflowPhase, setWorkflowPhase] =
    useState<WorkflowPhase>('planning')
  const [selectedTool, setSelectedTool] = useState<SurgicalToolId>('scalpel')
  const [cuts, setCuts] = useState<THREE.Vector4[]>([])
  const [cauteryBursts, setCauteryBursts] = useState<
    { id: string; position: THREE.Vector3 }[]
  >([])

  const [polar, setPolar] = useState(0)
  const [tissueContrast, setTissueContrast] = useState(0.35)
  const [taskDone, setTaskDone] = useState<Record<TaskId, boolean>>({
    ingest: false,
    reconstruct: false,
    orient: false,
    landmarks: false,
    dissection: false,
    tissue: false,
    vr: false,
  })

  const glRef = useRef<THREE.WebGLRenderer | null>(null)
  const vrHostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return () => {
      document.body.classList.remove('plan-cursor', 'dissect-cursor')
    }
  }, [])

  const pushCut = useCallback((center: THREE.Vector3, radius: number) => {
    setCuts((prev) => {
      if (prev.length >= MAX_DISSECTION_CUTS) return prev
      return [...prev, new THREE.Vector4(center.x, center.y, center.z, radius)]
    })
  }, [])

  const rebuildFromUrl = useCallback(async (url: string) => {
    setBuilding(true)
    setGeometry((prev) => {
      prev?.dispose()
      return null
    })
    setAlbedoTexture((prev) => {
      prev?.dispose()
      return null
    })
    setLandmarks([])
    setWorkflowPhase('planning')
    setCuts([])
    setCauteryBursts([])
    setSelectedTool('scalpel')
    setTaskDone((t) => ({
      ...t,
      reconstruct: false,
      orient: false,
      landmarks: false,
      dissection: false,
      tissue: false,
      vr: false,
    }))
    try {
      const img = await loadImage(url)
      await new Promise((r) => setTimeout(r, 900))
      const built = buildHeightfieldFromImage(img)
      setGeometry(built.geometry)
      setAlbedoTexture(built.albedoTexture)
      setTaskDone((t) => ({
        ...t,
        ingest: true,
        reconstruct: true,
      }))
    } catch {
      setTaskDone((t) => ({ ...t, ingest: false, reconstruct: false }))
    } finally {
      setBuilding(false)
    }
  }, [])

  useEffect(() => {
    if (!objectUrl) return
    rebuildFromUrl(objectUrl)
    return () => {
      if (objectUrl.startsWith('blob:')) URL.revokeObjectURL(objectUrl)
    }
  }, [objectUrl, rebuildFromUrl])

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const url = URL.createObjectURL(f)
    setObjectUrl(url)
    setTaskDone((t) => ({ ...t, ingest: true }))
  }

  const loadDemo = () => {
    const url = createSyntheticScanDataUrl()
    setObjectUrl(url)
  }

  const onOrbitChange = useCallback((phi: number) => {
    setPolar(phi)
    const ok = phi >= 0.5 && phi <= 1.05
    setTaskDone((t) => ({ ...t, orient: ok }))
  }, [])

  const onPlanningClick = useCallback((p: THREE.Vector3) => {
    setLandmarks((prev) => [...prev, { id: uid(), position: p }])
  }, [])

  const onDissectionClick = useCallback(
    (point: THREE.Vector3, normal: THREE.Vector3) => {
      if (selectedTool === 'scalpel') {
        pushCut(point, 0.064)
      } else if (selectedTool === 'suction') {
        pushCut(point, 0.12)
      } else if (selectedTool === 'forceps') {
        let tangent = new THREE.Vector3()
          .crossVectors(normal, new THREE.Vector3(0, 1, 0))
        if (tangent.lengthSq() < 1e-6) {
          tangent.crossVectors(normal, new THREE.Vector3(1, 0, 0))
        }
        tangent.normalize().multiplyScalar(0.03)
        pushCut(point.clone().add(tangent), 0.04)
        pushCut(point.clone().sub(tangent), 0.04)
      } else if (selectedTool === 'cautery') {
        const id = uid()
        setCauteryBursts((b) => [...b, { id, position: point.clone() }])
        window.setTimeout(() => {
          setCauteryBursts((b) => b.filter((x) => x.id !== id))
        }, 620)
        pushCut(point, 0.024)
      }
    },
    [pushCut, selectedTool]
  )

  const goToDissection = () => {
    setWorkflowPhase('dissection')
    setSelectedTool('scalpel')
    setTaskDone((t) => ({ ...t, dissection: true }))
  }

  useEffect(() => {
    setTaskDone((t) => ({
      ...t,
      landmarks: landmarks.length >= 3,
    }))
  }, [landmarks.length])

  useEffect(() => {
    setTaskDone((t) => ({
      ...t,
      tissue: tissueContrast >= 0.72,
    }))
  }, [tissueContrast])

  useEffect(() => {
    if (!geometry) return
    let detach: (() => void) | undefined
    const glUsed: { current: THREE.WebGLRenderer | null } = { current: null }
    const onSessionStart = () =>
      setTaskDone((t) => ({ ...t, vr: true }))

    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const gl = glRef.current
        const el = vrHostRef.current
        if (!gl || !el) return
        glUsed.current = gl
        detach = attachVRButton(gl, el)
        gl.xr.addEventListener('sessionstart', onSessionStart)
      })
    })

    return () => {
      cancelAnimationFrame(id)
      detach?.()
      glUsed.current?.xr.removeEventListener('sessionstart', onSessionStart)
    }
  }, [geometry])

  const progress = useMemo(() => {
    const keys = TASKS.map((x) => x.id)
    const done = keys.filter((k) => taskDone[k]).length
    return Math.round((done / keys.length) * 100)
  }, [taskDone])

  const canAdvance =
    workflowPhase === 'planning' && landmarks.length >= 3 && !building
  const toolHint = SURGICAL_TOOLS.find((t) => t.id === selectedTool)?.hint

  return (
    <div className="demo-grid">
      <aside className="demo-rail">
        <header className="demo-rail-head">
          <h2>Procedure checklist</h2>
          <div className="progress-ring-wrap">
            <span className="progress-value">{progress}%</span>
            <span className="progress-label">protocol</span>
          </div>
        </header>
        <ol className="task-list">
          {TASKS.map((task) => (
            <li
              key={task.id}
              className={
                taskDone[task.id] ? 'task-row done' : 'task-row pending'
              }
            >
              <span className="task-dot" aria-hidden />
              <div>
                <strong>{task.title}</strong>
                <p>{task.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="demo-rail-foot">
          <p className="hint">
            Prototype only: reconstruction visualizes intensity as elevation—no
            server, no database, no PHI leaves your browser.
          </p>
        </div>
      </aside>

      <section className="demo-main">
        <div className="demo-toolbar">
          <label className="upload-btn">
            <input type="file" accept="image/*" onChange={onFile} hidden />
            Upload scan
          </label>
          <button type="button" className="ghost-btn" onClick={loadDemo}>
            Load demo volume
          </button>
          <div className="toolbar-spacer" />
          <div className="tissue-slider">
            <label htmlFor="tissue">Tissue contrast</label>
            <input
              id="tissue"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={tissueContrast}
              onChange={(e) => setTissueContrast(Number(e.target.value))}
            />
          </div>
        </div>

        {workflowPhase === 'dissection' && (
          <div className="tool-dock" role="toolbar" aria-label="Surgical tools">
            {SURGICAL_TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={
                  selectedTool === t.id ? 'tool-btn active' : 'tool-btn'
                }
                onClick={() => setSelectedTool(t.id)}
                title={t.hint}
              >
                <span className="tool-label">{t.label}</span>
                <span className="tool-short">{t.short}</span>
              </button>
            ))}
            <p className="tool-hint">{toolHint}</p>
          </div>
        )}

        <div className="viewer-shell">
          {building && (
            <div className="building-overlay">
              <div className="pulse" />
              <p>Reconstructing surface from scan…</p>
            </div>
          )}

          {workflowPhase === 'planning' &&
            landmarks.length < 3 &&
            geometry &&
            !building && (
              <div className="viewer-banner">
                Place at least three planning pins on the model, then press{' '}
                <strong>Next</strong>.
              </div>
            )}

          {canAdvance && (
            <div className="next-strip">
              <button type="button" className="next-btn" onClick={goToDissection}>
                Next: surgical tools
              </button>
              <span className="next-caption">
                Pins placed — open the dissection workspace
              </span>
            </div>
          )}

          <MedicalViewer
            geometry={geometry}
            albedoTexture={albedoTexture}
            tissueContrast={tissueContrast}
            landmarks={landmarks}
            workflowPhase={workflowPhase}
            cuts={cuts}
            cauteryBursts={cauteryBursts}
            onPlanningClick={onPlanningClick}
            onDissectionClick={onDissectionClick}
            onOrbitChange={onOrbitChange}
            glRef={glRef}
          />
        </div>

        <div className="demo-bottom">
          <div ref={vrHostRef} className="vr-host" />
          <p className="polar-readout">
            {workflowPhase === 'dissection' ? (
              <>
                <strong>{SURGICAL_TOOLS.find((x) => x.id === selectedTool)?.label}</strong>
                {' — '}
                {cuts.length} dissected region{cuts.length === 1 ? '' : 's'} (
                max {MAX_DISSECTION_CUTS})
              </>
            ) : (
              <>
                View polar angle: {(polar * (180 / Math.PI)).toFixed(1)}° — adjust
                orbit for the orientation task.
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  )
}
