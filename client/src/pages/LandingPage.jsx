import { Link } from 'react-router-dom'
import GoogleSignInButton from '../components/auth/GoogleSignInButton'
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  FileText,
  GraduationCap,
  Globe2,
  Layers3,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'

const modes = [
  {
    number: '01',
    title: 'Study Room',
    subtitle: 'Build understanding, not just notes.',
    description:
      'Have a grounded conversation with your course material. A tutor explains, a skeptic asks the next useful question, and a researcher fills gaps when your notes fall short.',
    icon: MessageCircle,
    tone: 'lavender',
    agents: [
      ['Tutor', 'Clear explanations with page-level citations'],
      ['Skeptic', 'Socratic prompts, with verified corrections'],
      ['Researcher', 'Approved web sources when notes need a boost'],
      ['Summarizer', 'Cheat sheets, flashcards, and a mistake log'],
    ],
  },
  {
    number: '02',
    title: 'Exam & Quiz Arena',
    subtitle: 'Turn practice into a smarter plan.',
    description:
      'Find the topics that matter most, then practise with questions shaped around your notes and past papers. Review every answer with its source.',
    icon: Trophy,
    tone: 'mint',
    agents: [
      ['PYQ Ranker', 'Ranks topics using past-paper and prerequisite signals'],
      ['Quizmaster', 'Creates MCQ, numerical, and derivation drills'],
      ['Verifier', 'Grades answers and points to the exact source'],
      ['Study Room handoff', 'Take mistakes straight into a discussion'],
    ],
  },
]

const stack = ['React + Vite', 'Tailwind CSS', 'Node.js + Express', 'JWT', 'Python + FastAPI', 'LangGraph + LangChain', 'MongoDB Atlas', 'Qdrant Cloud', 'KaTeX', 'Vercel · Render · Railway']

function Brand({ light = false }) {
  return (
    <Link className={`brand${light ? ' brand-light' : ''}`} to="/" aria-label="StudyGroup AI home">
      <span className="brand-mark"><BookOpen size={19} strokeWidth={2.2} /></span>
      <span>StudyGroup<span className="brand-ai"> AI</span></span>
    </Link>
  )
}

export default function LandingPage() {
  return (
    <div className="landing">
      <header className="site-header">
        <div className="site-header-inner">
          <Brand />
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#modes">How it works</a>
            <a href="#agents">AI study team</a>
            <a href="#stack">Technology</a>
          </nav>
          <div className="header-actions">
            <Link className="header-signin" to="/login">Sign in</Link>
            <Link className="button button-dark button-small" to="/register">Get started <ArrowRight size={14} /></Link>
          </div>
        </div>
      </header>

      <main>
        <section className="hero shell">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR COURSE. YOUR AI STUDY GROUP.</div>
            <h1>Study smarter.<br /><span>Understand deeper.</span></h1>
            <p className="hero-description">
              A study space that knows your course material. Learn concepts with a grounded AI study group, then turn what you know into exam-ready confidence.
            </p>
            <div className="hero-actions">
              <Link className="button button-dark" to="/app">
                Explore the preview <ArrowRight size={17} />
              </Link>
              <GoogleSignInButton text="signup_with" />
            </div>
            <div className="hero-footnote"><ShieldCheck size={15} /> Built around your notes, with sources you can check.</div>
          </div>

          <div className="hero-visual" aria-label="StudyGroup AI product preview">
            <div className="visual-glow" />
            <div className="preview-window">
              <div className="preview-topbar">
                <span className="preview-dots"><i /><i /><i /></span>
                <span className="preview-title">Study session</span>
                <span className="preview-status"><span /> LIVE</span>
              </div>
              <div className="preview-modebar">
                <span className="preview-mode active"><MessageCircle size={13} /> Study Room</span>
                <span className="preview-mode"><Target size={13} /> Quiz Arena</span>
              </div>
              <div className="preview-content">
                <div className="preview-session-label"><span className="avatar avatar-violet">T</span><span><b>Study group</b><small>3 agents with you</small></span><Sparkles size={15} /></div>
                <div className="preview-message preview-user">Can you explain how gradient descent works?</div>
                <div className="preview-reply">
                  <span className="avatar avatar-peach">✳</span>
                  <div><b>Tutor</b><p>Think of it as walking downhill. At each step, we follow the slope toward the lowest point—the minimum loss.</p><span className="citation"><FileText size={11} /> Your notes · p. 12</span></div>
                </div>
                <div className="preview-nudge"><span className="nudge-icon">?</span><span><b>Skeptic</b><small>What happens if your step size is too large?</small></span><ChevronRight size={14} /></div>
                <div className="preview-input">Ask your study group <span>↗</span></div>
              </div>
            </div>
            <div className="floating-note note-top"><span className="note-icon"><FileText size={16} /></span><span><b>Grounded in your notes</b><small>with exact citations</small></span><Check size={15} /></div>
            <div className="floating-note note-bottom"><span className="note-icon note-icon-green"><Target size={16} /></span><span><b>Your next best topic</b><small>Backpropagation · High priority</small></span></div>
          </div>
          <a className="scroll-cue" href="#modes"><ArrowDown size={14} /> SCROLL TO EXPLORE</a>
        </section>

        <section className="trust-strip">
          <div className="shell trust-inner">
            <span>ONE STUDY WORKSPACE</span><i /><span>GROUNDED IN YOUR MATERIAL</span><i /><span>LEARNING THAT ADAPTS TO YOU</span>
          </div>
        </section>

        <section className="section shell" id="modes">
          <div className="section-heading">
            <div className="eyebrow">ONE WORKSPACE, TWO WAYS TO LEARN</div>
            <h2>Understand it. Then <span>own it.</span></h2>
            <p>Move naturally between exploring a concept and testing what you remember. Your study group is ready for either.</p>
          </div>
          <div className="mode-cards">
            {modes.map(({ number, title, subtitle, description, icon: Icon, tone }) => (
              <article className={`mode-card ${tone}`} key={title}>
                <div className="mode-card-top"><span className="mode-number">{number} / MODE</span><span className="mode-icon"><Icon size={20} /></span></div>
                <h3>{title}</h3>
                <h4>{subtitle}</h4>
                <p>{description}</p>
                <Link to="/app" className="text-link">Explore this mode <ArrowRight size={15} /></Link>
              </article>
            ))}
          </div>
        </section>

        <section className="agents-section" id="agents">
          <div className="shell agents-layout">
            <div className="agents-intro">
              <div className="eyebrow">A WHOLE STUDY GROUP, IN YOUR CORNER</div>
              <h2>Meet your<br /><span>AI study team.</span></h2>
              <p>Each agent has a focused role. Together, they help you move from a question to a confident answer—without losing sight of where the information came from.</p>
              <Link to="/app" className="button button-light">Meet them in the preview <ArrowRight size={16} /></Link>
            </div>
            <div className="agent-list">
              {modes.flatMap((mode) => mode.agents).map(([name, description], index) => (
                <div className="agent-row" key={name}>
                  <span className={`agent-index index-${index % 4}`}>{String(index + 1).padStart(2, '0')}</span>
                  <div><h3>{name}</h3><p>{description}</p></div>
                  <ChevronRight size={17} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section workflow-section shell">
          <div className="section-heading">
            <div className="eyebrow">MADE FOR YOUR MATERIAL</div>
            <h2>From your notes to <span>what’s next.</span></h2>
            <p>Upload course material, ask questions grounded in it, then practise the concepts you need most.</p>
          </div>
          <div className="workflow">
            <article><span className="workflow-icon"><FileText size={20} /></span><span className="workflow-step">STEP 01</span><h3>Bring your material</h3><p>Use your PDFs, notes, syllabus, and past papers as the foundation for each study session.</p></article>
            <article><span className="workflow-icon"><BrainCircuit size={20} /></span><span className="workflow-step">STEP 02</span><h3>Learn with context</h3><p>Ask questions and get explanations with citations back to the material you shared.</p></article>
            <article><span className="workflow-icon"><Target size={20} /></span><span className="workflow-step">STEP 03</span><h3>Practise what matters</h3><p>Use topic priorities and custom drills to make your next study session count.</p></article>
          </div>
        </section>

        <section className="research-section">
          <div className="shell research-layout">
            <div className="research-intro">
              <span className="research-mark"><Globe2 size={19} /></span>
              <div className="eyebrow">WHEN YOUR NOTES NEED A LITTLE MORE</div>
              <h2>Research beyond<br />the textbook.</h2>
              <p>A hybrid web layer gives the Researcher and Verifier a fast route for everyday lookups, with a deeper browser path for interactive practice portals.</p>
            </div>
            <div className="research-paths">
              <article className="research-path research-fast">
                <div className="research-path-top"><span>FAST PATH</span><strong>95%</strong></div>
                <h3>Search & read</h3>
                <p>Tavily Search + Jina Reader for fact-checking and research gap-filling.</p>
                <span className="research-latency">&lt;1s typical latency</span>
              </article>
              <article className="research-path research-deep">
                <div className="research-path-top"><span>DEEP PATH</span><strong>5%</strong></div>
                <h3>Interactive practice</h3>
                <p>Playwright connects to Browserless over CDP for multi-step JavaScript portals.</p>
                <span className="research-latency">~10–30s · no local browser</span>
              </article>
            </div>
          </div>
        </section>

        <section className="stack-section" id="stack">
          <div className="shell stack-inner">
            <div><div className="eyebrow">THOUGHTFUL BY DESIGN</div><h2>Purpose-built for<br />the way you learn.</h2></div>
            <div className="stack-copy"><p>StudyGroup AI brings retrieval, verification, and specialised study agents together in one student-first experience.</p><div className="stack-tags">{stack.map((item) => <span key={item}><Layers3 size={12} />{item}</span>)}</div></div>
          </div>
        </section>

        <section className="closing-cta shell">
          <div className="closing-card">
            <span className="closing-spark"><GraduationCap size={24} /></span>
            <div><div className="eyebrow">YOUR NEXT STUDY SESSION STARTS HERE</div><h2>Ready to make it <span>click?</span></h2><p>Explore the experience, or create an account to start your own study group.</p></div>
            <div className="closing-actions"><Link to="/app" className="button button-dark">Explore the preview <ArrowRight size={16} /></Link><Link to="/register" className="text-link">Create an account <ArrowRight size={15} /></Link></div>
          </div>
        </section>
      </main>

      <footer className="site-footer shell"><Brand /><span>Built for students who want AI that actually knows their course material.</span><a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Back to top ↑</a></footer>

    </div>
  )
}
