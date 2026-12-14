import { Loader2, Menu, RefreshCw, Sparkles } from 'lucide-react'
import { MODE_META } from './studyUtils'

/**
 * Top bar, mode header with contextual action button, and mode switcher tabs.
 */
export default function WorkspaceHeader({
  currentSubject,
  mode,
  onSelectMode,
  onOpenSidebar,
  onChangeSubject,
  onWrapUp,
  wrappingUp,
  onGenerateQuiz,
  generatingQuiz,
  children,
}) {
  const meta = MODE_META[mode]

  return (
    <>
      <header className="ws-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="ws-icon-btn ws-mobile-btn"
            aria-label="Open menu"
            onClick={onOpenSidebar}
          >
            <Menu size={16} />
          </button>
          <div className="ws-breadcrumb">
            <span>{currentSubject ? currentSubject.name : 'Select subject'}</span>
            <span>/</span>
            <b>{meta.title}</b>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {currentSubject && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onChangeSubject}
            >
              <RefreshCw size={14} /> Change subject
            </button>
          )}
        </div>
      </header>

      <div className="ws-body">
        <div className="ws-header-row">
          <div>
            <h1>
              {currentSubject ? `${currentSubject.name} · ${meta.title}` : meta.title}
            </h1>
            <p>{meta.subtitle}</p>
          </div>

          {currentSubject && mode === 'study' && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onWrapUp}
              disabled={wrappingUp}
            >
              {wrappingUp ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {wrappingUp ? 'Wrapping up...' : 'Wrap up cheat sheet'}
            </button>
          )}
          {currentSubject && mode === 'arena' && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={onGenerateQuiz}
              disabled={generatingQuiz}
            >
              {generatingQuiz ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {generatingQuiz ? 'Generating...' : 'Generate 5-question drill'}
            </button>
          )}
        </div>

        {children}
      </div>
    </>
  )
}
