import { useState } from 'react'
import AutoGrowTextarea from './AutoGrowTextarea'
import {
  ArrowRight,
  BookOpen,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'

export function SubjectFormModal({
  initialSubject = null,
  onSave,
  onClose,
  saving = false,
  error = '',
}) {
  const [name, setName] = useState(initialSubject?.name || '')
  const [syllabusText, setSyllabusText] = useState(initialSubject?.syllabusText || '')
  const [localError, setLocalError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    const cleanName = name.trim()
    const cleanSyllabus = syllabusText.trim()
    if (!cleanName) {
      setLocalError('Enter a subject name.')
      return
    }
    if (!cleanSyllabus) {
      setLocalError('Enter the syllabus as plain text.')
      return
    }
    setLocalError('')
    await onSave({ name: cleanName, syllabusText: cleanSyllabus })
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 500 }}>
              {initialSubject ? 'Edit subject' : 'Add subject'}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--p-muted)' }}>
              Enter the subject name and paste or type its syllabus text (text only, no PDF).
            </p>
          </div>
          <button type="button" className="ws-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {(localError || error) && (
          <div className="alert-box alert-box--err">{localError || error}</div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="subject-name">Subject name</label>
            <input
              id="subject-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Operating Systems, Organic Chemistry, Microeconomics"
              maxLength={200}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="subject-syllabus">Syllabus (plain text)</label>
            <AutoGrowTextarea
              id="subject-syllabus"
              className="field-textarea"
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Paste or type units, topics, and subtopics for this subject..."
              rows={5}
              maxHeight={320}
              maxLength={50000}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
              {saving ? 'Saving...' : initialSubject ? 'Save changes' : 'Create subject'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function SubjectSelector({
  modeTitle,
  modeDescription,
  subjects,
  loading = false,
  onSelect,
  onCreateClick,
  onEditSubject,
  onDeleteSubject,
}) {
  return (
    <section className="subject-gate">
      <div className="subject-gate-head">
        <div>
          <span className="tag-mono tag-mono--accent">Select subject first</span>
          <h2>Choose a subject for {modeTitle}</h2>
          <p>{modeDescription}</p>
        </div>
        <button type="button" className="btn btn--primary btn--sm" onClick={onCreateClick}>
          <Plus size={15} /> Add subject
        </button>
      </div>

      {loading ? (
        <div className="empty-box">
          <p>Loading your subjects...</p>
        </div>
      ) : subjects.length === 0 ? (
        <div className="empty-box">
          <BookOpen size={24} style={{ color: 'var(--p-accent)' }} />
          <h3>No subjects added yet</h3>
          <p>
            Create your first subject with its name and plain-text syllabus. Notes, chats, quizzes,
            and mastery are stored separately for each subject.
          </p>
          <button type="button" className="btn btn--primary" onClick={onCreateClick}>
            <Plus size={16} /> Add first subject
          </button>
        </div>
      ) : (
        <div className="subject-grid">
          {subjects.map((subject) => {
            const snippet = (subject.syllabusText || '').trim()
            return (
              <article className="subject-card" key={subject._id}>
                <div className="subject-card-top">
                  <span className="ws-avatar">
                    {(subject.name || 'S').slice(0, 2).toUpperCase()}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {onEditSubject && (
                      <button
                        type="button"
                        className="ws-icon-btn"
                        aria-label={`Edit ${subject.name}`}
                        onClick={() => onEditSubject(subject)}
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    {onDeleteSubject && (
                      <button
                        type="button"
                        className="ws-icon-btn"
                        aria-label={`Delete ${subject.name}`}
                        onClick={() => onDeleteSubject(subject)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <h3>{subject.name}</h3>
                <p>
                  {snippet
                    ? snippet.length > 150
                      ? `${snippet.slice(0, 150)}...`
                      : snippet
                    : 'No syllabus text entered yet.'}
                </p>

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                  onClick={() => onSelect(subject)}
                >
                  <span>Open {modeTitle}</span>
                  <ArrowRight size={15} className="btn-arrow" />
                </button>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
