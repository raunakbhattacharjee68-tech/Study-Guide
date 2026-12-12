import { Trash2, Upload } from 'lucide-react'
import AutoGrowTextarea from '../common/AutoGrowTextarea'

function ReadinessPill({ ready, label }) {
  return (
    <span className={`status-pill ${ready ? 'status-pill--ok' : 'status-pill--pending'}`}>
      {ready ? '✓' : '○'} {label}
    </span>
  )
}

/**
 * Materials & Syllabus mode: plain-text syllabus editor and Notes / PYQ PDF manager.
 */
export default function MaterialsView({
  currentSubject,
  syllabusDraft,
  onChangeSyllabusDraft,
  savingSyllabus,
  onSaveSyllabus,
  uploadingType,
  onUploadPdf,
  readiness,
  documents,
  onDeleteDocument,
}) {
  return (
    <div className="materials-grid">
      <section className="panel-card">
        <div className="panel-head">
          <div>
            <h3>Plain-Text Syllabus · {currentSubject.name}</h3>
            <small>Stored as text and injected into AI prompts (no PDF upload)</small>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={onSaveSyllabus}
            disabled={savingSyllabus}
          >
            {savingSyllabus ? 'Saving...' : 'Save syllabus'}
          </button>
        </div>
        <div style={{ padding: 20 }}>
          <AutoGrowTextarea
            className="field-textarea"
            rows={6}
            maxHeight={420}
            value={syllabusDraft}
            onChange={(e) => onChangeSyllabusDraft(e.target.value)}
            placeholder="Paste or type units, topics, and subtopics for this subject..."
          />
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <div>
            <h3>Uploaded PDFs · {currentSubject.name}</h3>
            <small>Lecture Notes and Past Year Questions (PYQs) only</small>
          </div>
        </div>
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <label className="btn btn--primary btn--sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {uploadingType === 'notes' ? 'Uploading...' : 'Upload Notes PDF'}
              <input
                type="file"
                accept="application/pdf"
                className="sr-only"
                disabled={uploadingType !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) onUploadPdf('notes', file)
                  e.target.value = ''
                }}
              />
            </label>

            <label className="btn btn--secondary btn--sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {uploadingType === 'pyq' ? 'Uploading...' : 'Upload PYQ PDF'}
              <input
                type="file"
                accept="application/pdf"
                className="sr-only"
                disabled={uploadingType !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) onUploadPdf('pyq', file)
                  e.target.value = ''
                }}
              />
            </label>
          </div>

          {readiness && (
            <div className="readiness-row">
              <ReadinessPill ready={readiness.hasSyllabus} label="Text Syllabus" />
              <ReadinessPill ready={readiness.hasNotes} label="Notes PDF" />
              <ReadinessPill ready={readiness.hasPyq} label="PYQ PDF" />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {documents.length === 0 ? (
              <div className="empty-box">
                <p style={{ margin: 0 }}>No PDFs uploaded for {currentSubject.name} yet.</p>
              </div>
            ) : (
              documents.map((doc) => (
                <div className="doc-row" key={doc._id}>
                  <div>
                    <b>{doc.originalName}</b>
                    <small>{doc.type.toUpperCase()} · {doc.status}</small>
                  </div>
                  <button
                    type="button"
                    className="ws-icon-btn"
                    aria-label={`Delete ${doc.originalName}`}
                    onClick={() => onDeleteDocument(doc)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
