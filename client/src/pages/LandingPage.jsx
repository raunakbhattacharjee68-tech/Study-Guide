import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText, Menu, X } from 'lucide-react'

const PREVIEW_SUBJECTS = [
  {
    id: 'os',
    name: 'Operating Systems',
    syllabus: 'Unit 2: Process Scheduling, Deadlocks, Banker’s Algorithm, Virtual Memory',
    question: 'When does Banker’s Algorithm mark a state as unsafe?',
    answer:
      'A state is unsafe when no safe execution sequence exists that lets every process obtain its maximum remaining resource need without risking deadlock.',
    citation: '[os-unit2-notes.pdf : p. 14]',
    agent: 'Tutor',
  },
  {
    id: 'cn',
    name: 'Computer Networks',
    syllabus: 'Unit 3: TCP Congestion Control, AIMD, Slow Start, Fast Recovery',
    question: 'How does TCP AIMD react to a triple duplicate ACK?',
    answer:
      'TCP halves the congestion window (multiplicative decrease) and enters Fast Recovery instead of dropping all the way back to 1 MSS as on a timeout.',
    citation: '[cn-transport-layer.pdf : p. 9]',
    agent: 'Tutor',
  },
  {
    id: 'dbms',
    name: 'Database Systems',
    syllabus: 'Unit 4: B+ Trees, Two-Phase Locking, Serializability, MVCC',
    question: 'Why do databases prefer B+ trees over B trees for range scans?',
    answer:
      'B+ trees store all record pointers in linked leaf nodes, so range queries scan sequentially across leaves without revisiting internal nodes.',
    citation: '[dbms-indexing.pdf : p. 22]',
    agent: 'Tutor',
  },
]

const FEATURES = [
  {
    meta: 'PER-MODE SUBJECT GATE',
    title: 'Select a subject before every mode',
    body: 'Choose which subject you are studying before entering Study Room, Exam & Quiz Arena, or Materials. Chats, quizzes, and files stay isolated per subject.',
  },
  {
    meta: 'TEXT-ONLY SYLLABUS',
    title: 'Paste each syllabus as plain text',
    body: 'Type or paste units and topics directly on the subject. The AI injects your text syllabus into Tutor and Quizmaster prompts without PDF parsing.',
  },
  {
    meta: 'HYBRID RETRIEVAL',
    title: 'Cite lecture notes at page level',
    body: 'Upload Lecture Notes and PYQ PDFs per subject. Dense and sparse retrieval filters strictly by your account and selected subject.',
  },
  {
    meta: 'VERIFIED RECAPS',
    title: 'Turn missed concepts into cheat sheets',
    body: 'When the Skeptic or Verifier catches a mistake, it logs the correction and generates a one-page Markdown cheat sheet on wrap-up.',
  },
]

const FAQS = [
  {
    q: 'How are subjects organized?',
    a: 'Every subject has a name and a plain-text syllabus. All uploaded notes, past papers, chat sessions, quizzes, and mastery records belong to one subject.',
  },
  {
    q: 'Why is the syllabus entered as text instead of a PDF?',
    a: 'Plain text stays easy to edit as your semester changes and passes straight into AI prompts so explanations and quizzes remain within scope.',
  },
  {
    q: 'What files do I upload for each mode?',
    a: 'Study Room requires a text syllabus and at least one Lecture Notes PDF. Exam & Quiz Arena adds at least one Past Year Questions (PYQ) PDF.',
  },
  {
    q: 'How does Exam & Quiz Arena grade answers?',
    a: 'The Quizmaster generates five-question drills from your subject material, and the Verifier grades each response against your notes with source citations.',
  },
]

export default function LandingPage() {
  const [selectedId, setSelectedId] = useState('os')
  const [menuOpen, setMenuOpen] = useState(false)

  const current = PREVIEW_SUBJECTS.find((s) => s.id === selectedId) || PREVIEW_SUBJECTS[0]

  return (
    <div>
      <header className="site-nav-bar">
        <div className="wrap site-nav-inner">
          <a className="skip-link" href="#top">Skip to content</a>

          <Link className="wordmark" to="/">
            StudyGroup<span>AI</span>
          </Link>

          <nav className="nav-links" aria-label="Primary">
            <a href="#workspace">Workspace</a>
            <a href="#agents">Agents</a>
            <a href="#faq">Questions</a>
          </nav>

          <div className="nav-actions">
            <Link className="nav-signin" to="/login">Sign in</Link>
            <Link className="btn btn--primary" to="/app">
              Start studying <ArrowRight size={16} className="btn-arrow" />
            </Link>
            <button
              type="button"
              className="nav-mobile-toggle"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="mobile-sheet">
          <a href="#workspace" onClick={() => setMenuOpen(false)}>Workspace</a>
          <a href="#agents" onClick={() => setMenuOpen(false)}>Agents</a>
          <a href="#faq" onClick={() => setMenuOpen(false)}>Questions</a>
          <Link to="/login" onClick={() => setMenuOpen(false)}>Sign in</Link>
          <Link className="btn btn--primary" to="/app" onClick={() => setMenuOpen(false)} style={{ marginTop: 16 }}>
            Start studying <ArrowRight size={16} className="btn-arrow" />
          </Link>
        </div>
      )}

      <main id="top">
        {/* Screen 1: Hero with live subject-scoped product UI on Sand lit ground */}
        <section className="lp-hero" data-enter>
          <div className="wrap lp-hero-grid">
            <div>
              <div className="lp-fact-line">
                <span className="lp-fact-dot" />
                2 study modes · 6 specialized agents · isolated per subject
              </div>
              <h1 className="lp-h1">AI study workspace for university subjects</h1>
              <p className="lp-lead">
                Enter each subject with its text syllabus, upload lecture notes and past papers,
                and study with cited explanations and verified exam drills.
              </p>
              <div className="btn-row">
                <Link className="btn btn--primary" to="/app">
                  Start studying <ArrowRight size={16} className="btn-arrow" />
                </Link>
                <Link className="btn btn--secondary" to="/register">
                  Create account
                </Link>
              </div>
            </div>

            <div className="sand-stage">
              <div className="app-frame">
                <div className="app-frame-bar">
                  <div className="app-frame-dots">
                    <span /><span /><span />
                  </div>
                  <span>study-room / {current.id}</span>
                </div>
                <div className="app-frame-body">
                  <div className="app-frame-rail">
                    <div className="app-frame-rail-label">Subjects</div>
                    {PREVIEW_SUBJECTS.map((subj) => (
                      <button
                        key={subj.id}
                        type="button"
                        className={`app-frame-subject${subj.id === current.id ? ' app-frame-subject--active' : ''}`}
                        onClick={() => setSelectedId(subj.id)}
                      >
                        <span>{subj.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="app-frame-pane">
                    <div className="app-frame-pill-row">
                      <span className="tag-mono tag-mono--accent">{current.agent}</span>
                      <span className="tag-mono">Text syllabus active</span>
                    </div>
                    <div className="mock-bubble" style={{ fontSize: 13, color: 'var(--p-muted)' }}>
                      {current.syllabus}
                    </div>
                    <div className="mock-bubble mock-bubble--user">
                      {current.question}
                    </div>
                    <div className="mock-bubble">
                      <div>{current.answer}</div>
                      <span className="mock-cite">
                        <FileText size={13} /> {current.citation}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Screen 2: Core Workspace Capabilities (2x2 on surface ground) */}
        <section id="workspace" className="lp-section lp-section--surface">
          <div className="wrap">
            <h2 className="lp-h2">
              Every subject stays separate. <span className="muted">Every answer stays cited.</span>
            </h2>
            <p className="lp-sub">
              One workspace built around your text syllabi, lecture notes, and past exam papers.
            </p>
            <div className="cards-2x2">
              {FEATURES.map((item) => (
                <article className="sys-card" key={item.title}>
                  <span className="sys-card-meta">{item.meta}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Screen 3: Multi-agent pipeline diagram */}
        <section id="agents" className="lp-section">
          <div className="wrap">
            <h2 className="lp-h2">
              Six agents behind two focused modes. <span className="muted">Scoped by subject.</span>
            </h2>
            <p className="lp-sub">
              Each prompt carries your subject name, text syllabus, and tenant-filtered notes through the LangGraph pipeline.
            </p>

            <div className="diagram-card">
              <div className="diagram-flow">
                <div className="diagram-node">
                  <b>Subject Context</b>
                  <span>Selected subject, plain-text syllabus, and uploaded Notes & PYQ PDFs.</span>
                </div>

                <div className="diagram-wire" aria-hidden="true" />

                <div className="diagram-node diagram-node--hub">
                  <b>Router & Hybrid Retrieval</b>
                  <span>Scopes Qdrant search by user and subject, then routes to the right agent.</span>
                </div>

                <div className="diagram-wire" aria-hidden="true" />

                <div className="diagram-lanes">
                  <div className="diagram-node">
                    <b>Study Room · Tutor & Skeptic</b>
                    <span>Cited explanations, Socratic probes, and verified mistake logging.</span>
                  </div>
                  <div className="diagram-node">
                    <b>Exam Arena · Quizmaster & Verifier</b>
                    <span>Five-question exam drills graded instantly against your notes.</span>
                  </div>
                  <div className="diagram-node">
                    <b>Priorities · PYQ Ranker & Summarizer</b>
                    <span>Ranks high-yield topics and wraps sessions into Markdown cheat sheets.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Screen 4: Open FAQ (on surface ground) */}
        <section id="faq" className="lp-section lp-section--surface">
          <div className="wrap">
            <h2 className="lp-h2">Common questions</h2>
            <p className="lp-sub">
              How subjects, text syllabi, PDF notes, and exam drills fit together.
            </p>
            <div className="faq-list">
              {FAQS.map((item) => (
                <div className="faq-item" key={item.q}>
                  <h3>{item.q}</h3>
                  <p>{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Screen 5: Dark closing footer (footer-dark + close-type) */}
      <footer className="closing">
        <div className="wrap">
          <div className="closing-top">
            <h2>Prepare each subject on its own terms.</h2>
            <p>
              Add your first subject with its text syllabus and start a grounded study session in minutes.
            </p>
            <div className="btn-row">
              <Link className="btn btn--primary btn--xl" to="/app">
                Start studying <ArrowRight size={18} className="btn-arrow" />
              </Link>
              <Link className="btn btn--inverse btn--xl" to="/register">
                Create account
              </Link>
            </div>
          </div>

          <div className="closing-bottom">
            <Link className="wordmark wordmark--inv" to="/">
              StudyGroup<span>AI</span>
            </Link>
            <div className="closing-links">
              <a href="#workspace">Workspace</a>
              <a href="#agents">Agents</a>
              <a href="#faq">Questions</a>
              <Link to="/login">Sign in</Link>
              <Link to="/app">Open app</Link>
            </div>
            <span>© {new Date().getFullYear()} StudyGroup AI</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
