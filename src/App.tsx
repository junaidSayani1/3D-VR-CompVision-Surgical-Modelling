import { useState } from 'react'
import { Dashboard } from './components/dashboard/Dashboard'
import { DemoView } from './components/demo/DemoView'
import './App.css'

type View = 'home' | 'demo'

function App() {
  const [view, setView] = useState<View>('home')

  return (
    <div className="app-shell">
      <nav className="top-nav">
        <button
          type="button"
          className="nav-brand"
          onClick={() => setView('home')}
        >
          AtlasVR
        </button>
        <div className="nav-links">
          <button
            type="button"
            className={view === 'home' ? 'nav-link active' : 'nav-link'}
            onClick={() => setView('home')}
          >
            Overview
          </button>
          <button
            type="button"
            className={view === 'demo' ? 'nav-link active' : 'nav-link'}
            onClick={() => setView('demo')}
          >
            Interactive demo
          </button>
        </div>
      </nav>

      <main className="app-main">
        {view === 'home' ? (
          <Dashboard onEnterDemo={() => setView('demo')} />
        ) : (
          <DemoView />
        )}
      </main>

      <footer className="app-footer">
        <span>Demonstration only — not for clinical use.</span>
      </footer>
    </div>
  )
}

export default App
