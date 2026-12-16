import { useState } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  Loader2,
  Sigma,
  Sparkles,
  Trash2,
} from 'lucide-react'
import MarkdownMathRenderer from '../common/MarkdownMathRenderer'

/**
 * Summaries & Formulas mode: user selects one or more uploaded PDFs to generate
 * clearly labeled per-PDF summaries or LaTeX formula sheets.
 */
export default function SummariesView({
  currentSubject,
  documents,
  summaries,
  activeSummary,
  onSelectSummary,
  selectedDocIds,
  onToggleDocId,
  onSelectAllDocs,
  onClearDocs,
  summaryMode,
  onChangeSummaryMode,
  generatingSummary,
  onGenerateSummary,
  onDeleteSummary,
  onOpenMaterials,
}) {
  const [copied, setCopied] = useState(false)

  const completedDocs = (documents || []).filter((doc) => doc.status === 'completed')

  const handleCopy = async () => {
    if (!activeSummary?.content) return
    try {
      await navigator.clipboard.writeText(activeSummary.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
  }

  return (
    <div className="two-col-grid">
      <section className="panel-card">
        <div className="panel-head">
          <div>
            <h3>{currentSubject.name} · PDF Summarizer</h3>
            <small>Each selected PDF gets its own clearly labeled section</small>
          </div>
          {activeSummary?.content && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleCopy}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy Markdown'}
            </button>
          )}
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn--sm ${summaryMode === 'summary' ? 'btn--primary' : 'btn--secondary'}`}
              onClick={() => onChangeSummaryMode('summary')}
            >
              <BookOpen size={14} /> PDF Summary
            </button>
            <button
              type="button"
              className={`btn btn--sm ${summaryMode === 'formulas' ? 'btn--primary' : 'btn--secondary'}`}
              onClick={() => onChangeSummaryMode('formulas')}
            >
              <Sigma size={14} /> Formula Sheet
            </button>
          </div>

          {completedDocs.length === 0 ? (
            <div className="alert-box alert-box--warn">
              <span>
                Upload at least one PDF for <b>{currentSubject.name}</b> in Materials &amp; Syllabus
                to generate summaries or formula sheets.
              </span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={onOpenMaterials}
                style={{ marginLeft: 'auto' }}
              >
                Open Materials
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <small style={{ color: 'var(--p-muted)', fontWeight: 500 }}>
                  Select PDFs ({selectedDocIds.length} of {completedDocs.length} selected)
                </small>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => onSelectAllDocs(completedDocs.map((d) => d._id))}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={onClearDocs}
                    disabled={selectedDocIds.length === 0}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {completedDocs.map((doc) => {
                  const checked = selectedDocIds.includes(doc._id)
                  return (
                    <label
                      key={doc._id}
                      className="doc-row"
                      style={{
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleDocId(doc._id)}
                        />
                        <FileText size={15} />
                        <span>
                          <b>{doc.originalName}</b>
                          <small style={{ display: 'block', color: 'var(--p-muted)' }}>
                            {doc.pageCount || 0} page(s) · {doc.chunkCount || 0} chunks
                          </small>
                        </span>
                      </span>
                      <span className="tag-mono">{(doc.type || 'notes').toUpperCase()}</span>
                    </label>
                  )
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={onGenerateSummary}
                  disabled={generatingSummary || selectedDocIds.length === 0}
                >
                  {generatingSummary ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Sparkles size={15} />
                  )}
                  {generatingSummary
                    ? 'Generating...'
                    : summaryMode === 'formulas'
                      ? 'Generate Formula Sheet'
                      : 'Generate PDF Summary'}
                </button>
              </div>
            </div>
          )}

          {activeSummary ? (
            <div
              style={{
                borderTop: '1px solid var(--p-border)',
                paddingTop: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <b style={{ fontSize: 16 }}>{activeSummary.title}</b>
                <span className="tag-mono tag-mono--accent">
                  {activeSummary.mode === 'formulas' ? 'FORMULAS' : 'SUMMARY'}
                </span>
              </div>
              {activeSummary.documentNames?.length > 0 && (
                <small style={{ color: 'var(--p-muted)' }}>
                  Sources: {activeSummary.documentNames.join(', ')}
                </small>
              )}
              <div className="cheat-sheet-body">
                <MarkdownMathRenderer content={activeSummary.content} />
              </div>
            </div>
          ) : (
            <div className="empty-box">
              <h3>No summary selected yet</h3>
              <p>
                Pick one or more PDFs above and choose <b>PDF Summary</b> or <b>Formula Sheet</b>.
              </p>
            </div>
          )}
        </div>
      </section>

      <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="panel-card">
          <div className="panel-head">
            <h3>Saved Summaries ({summaries.length})</h3>
          </div>
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {summaries.length === 0 ? (
              <span style={{ fontSize: 14, color: 'var(--p-muted)' }}>
                No saved summaries for {currentSubject.name} yet.
              </span>
            ) : (
              summaries.map((item) => {
                const isActive = activeSummary?._id === item._id
                return (
                  <div
                    key={item._id}
                    className="doc-row"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      borderColor: isActive ? 'var(--p-accent)' : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSummary(item)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        flex: 1,
                        color: 'inherit',
                      }}
                    >
                      <b style={{ display: 'block' }}>{item.title}</b>
                      <small style={{ color: 'var(--p-muted)' }}>
                        {item.mode === 'formulas' ? 'Formula Sheet' : 'PDF Summary'} ·{' '}
                        {item.documentNames?.length || 0} PDF(s)
                      </small>
                    </button>
                    <button
                      type="button"
                      className="ws-icon-btn"
                      aria-label="Delete summary"
                      onClick={() => onDeleteSummary(item._id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
