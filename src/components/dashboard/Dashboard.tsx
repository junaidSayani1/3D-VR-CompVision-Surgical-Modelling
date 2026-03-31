type Props = { onEnterDemo: () => void }

export function Dashboard({ onEnterDemo }: Props) {
  return (
    <div className="dashboard">
      <header className="dash-hero">
        <p className="eyebrow">Surgical intelligence · Web prototype</p>
        <h1>AtlasVR Surgical Suite</h1>
        <p className="lede">
          Upload imaging, reconstruct an interactive 3D surface in the browser,
          walk through a guided procedure checklist, and preview in WebXR—all
          without a backend or database.
        </p>
        <div className="hero-actions">
          <button type="button" className="primary-btn" onClick={onEnterDemo}>
            Open live demo
          </button>
          <span className="badge">Client-only · No PHI stored</span>
        </div>
      </header>

      <section className="dash-grid">
        <article className="dash-card">
          <h3>3D reconstruction</h3>
          <p>
            Intensity-driven heightfield meshes with tissue-style false coloring
            for immediate spatial context from planar scans.
          </p>
        </article>
        <article className="dash-card">
          <h3>VR procedure preview</h3>
          <p>
            WebXR entry for headset walkthroughs of the same scene you prepare
            on desktop.
          </p>
        </article>
        <article className="dash-card">
          <h3>Task-guided workflow</h3>
          <p>
            Landmarks, orientation gates, and soft-tissue windowing simulate a
            structured surgical planning protocol.
          </p>
        </article>
        <article className="dash-card accent">
          <h3>Open rendering stack</h3>
          <p>
            Built with React, Three.js, and react-three-fiber—standard meshes and
            materials you can extend toward research engines (e.g. VTK.js,
            ITK/WASM) later.
          </p>
        </article>
      </section>

      <section className="dash-metrics">
        <div>
          <strong>Latency</strong>
          <span className="metric">0 ms round-trip</span>
          <small>Everything runs locally in your session.</small>
        </div>
        <div>
          <strong>Fidelity</strong>
          <span className="metric">Prototype</span>
          <small>Demo visualization, not diagnostic output.</small>
        </div>
        <div>
          <strong>Storage</strong>
          <span className="metric">None</span>
          <small>No uploads persisted—reload clears state.</small>
        </div>
      </section>
    </div>
  )
}
