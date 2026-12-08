import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  HelpCircle,
  Clock3,
  FileText,
  Flame,
  GraduationCap,
  Lightbulb,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Target,
  Timer,
  Trophy,
  X,
} from 'lucide-react'

const topics = [
  { name: 'Neural networks', tag: 'UNIT 04', score: 92, tone: 'urgent', reason: 'Appeared in 4 of 5 past papers' },
  { name: 'Backpropagation', tag: 'UNIT 04', score: 84, tone: 'high', reason: 'Prerequisite for 3 key topics' },
  { name: 'Gradient descent', tag: 'UNIT 03', score: 68, tone: 'medium', reason: 'Frequently tested · needs review' },
  { name: 'Loss functions', tag: 'UNIT 03', score: 41, tone: 'steady', reason: 'Good progress · keep it fresh' },
]

const answerOptions = [
  'It calculates the gradient of the loss and adjusts weights in the opposite direction.',
  'It randomly resets weights after every training example.',
  'It increases the learning rate until the model stops improving.',
  'It removes the neurons that contribute most to the error.',
]

function GoogleMark() {
  return <span className="google-mark">G</span>
}

export default function StudyApp() {
  const [mode, setMode] = useState('study')
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [selectedAnswer, setSelectedAnswer] = useState(null)
  const [timed, setTimed] = useState(false)
  const [showMaterials, setShowMaterials] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [toast, setToast] = useState('')

  const sendMessage = (event) => {
    event.preventDefault()
    const text = message.trim()
    if (!text) return
    setMessages((current) => [...current, text])
    setMessage('')
  }

  const wrapUp = () => {
    setToast('Your session recap is ready to review.')
    window.setTimeout(() => setToast(''), 3000)
  }

  return (
    <div className="workspace">
      <aside className={`workspace-sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="workspace-brand-row"><Link className="brand" to="/"><span className="brand-mark"><BookOpen size={18} /></span><span>StudyGroup<span className="brand-ai"> AI</span></span></Link><button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
        <Link to="/" className="back-home"><ArrowLeft size={15} /> Back to home</Link>
        <div className="workspace-course-label">YOUR WORKSPACE <button aria-label="Add course"><Plus size={14} /></button></div>
        <button className="course-picker"><span className="course-avatar">CS</span><span><b>Computer Science</b><small>CS 301 · Spring semester</small></span><ChevronDown size={15} /></button>
        <div className="sidebar-divider" />
        <div className="workspace-course-label">STUDY TOOLS</div>
        <button className={`sidebar-link${mode === 'study' ? ' sidebar-link-active' : ''}`} onClick={() => setMode('study')}><MessageCircle size={17} /> Study Room</button>
        <button className={`sidebar-link${mode === 'arena' ? ' sidebar-link-active' : ''}`} onClick={() => setMode('arena')}><Trophy size={17} /> Exam & Quiz Arena</button>
        <button className="sidebar-link" onClick={() => setShowMaterials((current) => !current)}><FileText size={17} /> Course materials <span className="sidebar-count">3</span></button>
        <div className="sidebar-spacer" />
        <div className="sidebar-course-card"><span className="small-icon"><Flame size={15} /></span><b>Keep your momentum</b><p>You're building a strong study streak. One session at a time.</p><div className="streak-line"><span /><span /><span /><span /><span /><span className="streak-empty" /><small>5 day streak</small></div></div>
        <div className="profile-row"><span className="profile-avatar">S</span><span><b>Student preview</b><small>Local demo session</small></span><MoreHorizontal size={19} /></div>
      </aside>
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <main className="workspace-main">
        <header className="workspace-header">
          <button className="mobile-menu" aria-label="Open menu" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button>
          <div className="workspace-breadcrumb"><span>Computer Science</span><span>/</span><b>{mode === 'study' ? 'Study Room' : 'Exam & Quiz Arena'}</b></div>
          <div className="workspace-header-right"><span className="preview-pill"><span /> PREVIEW MODE</span><button className="header-avatar">S</button></div>
        </header>

        <div className="workspace-body">
          <div className="workspace-welcome">
            <div><div className="eyebrow">TUESDAY, 12 NOVEMBER <span className="greeting-dot" /> YOUR STUDY SPACE</div><h1>{mode === 'study' ? 'Good afternoon, learner.' : 'Make your next session count.'}</h1><p>{mode === 'study' ? 'Pick up where you left off, or ask your study group something new.' : 'Your course, past papers, and next best topics—all in one place.'}</p></div>
            <button className="workspace-action-button" onClick={() => mode === 'study' ? wrapUp() : setSelectedAnswer(null)}>{mode === 'study' ? <><Sparkles size={15} /> Wrap up session</> : <><Timer size={15} /> New practice</>}</button>
          </div>

          <div className="mode-switch" role="tablist" aria-label="Study mode">
            <button role="tab" aria-selected={mode === 'study'} className={mode === 'study' ? 'mode-tab mode-tab-active' : 'mode-tab'} onClick={() => setMode('study')}><MessageCircle size={16} /> Study Room <span>01</span></button>
            <button role="tab" aria-selected={mode === 'arena'} className={mode === 'arena' ? 'mode-tab mode-tab-active' : 'mode-tab'} onClick={() => setMode('arena')}><Trophy size={16} /> Exam & Quiz Arena <span>02</span></button>
            <span className="mode-switch-hint"><Sparkles size={13} /> Switch modes anytime</span>
          </div>

          {mode === 'study' ? (
            <div className="study-layout">
              <section className="study-chat-panel">
                <div className="panel-heading"><div><span className="panel-icon panel-icon-lilac"><MessageCircle size={16} /></span><span><b>Study Room</b><small>Grounded in your course material</small></span></div><button className="subtle-button"><span className="online-dot" /> 3 agents online <ChevronDown size={13} /></button></div>
                <div className="chat-scroll">
                  <div className="chat-date">TODAY · 2:14 PM</div>
                  <div className="chat-welcome"><span className="chat-welcome-icon"><Sparkles size={20} /></span><h2>Your study group is here.</h2><p>Ask a question about your course, or pick a prompt to get started.</p></div>
                  <div className="suggestion-row"><button onClick={() => setMessage('Explain backpropagation in simple terms')}>Explain backpropagation <ArrowUp size={13} /></button><button onClick={() => setMessage('Quiz me on neural networks')}>Quiz me on neural networks <ArrowUp size={13} /></button></div>
                  {messages.map((text, index) => <div className="chat-user-message" key={`${text}-${index}`}><span className="profile-avatar">S</span><p>{text}</p></div>)}
                  {messages.length > 0 && <div className="chat-agent-message"><span className="agent-avatar"><Sparkles size={14} /></span><div><b>Tutor <small>· preview</small></b><p>That’s a great question. In the full experience, your tutor will answer using your course material and include page citations. This preview keeps your message locally.</p><span className="demo-citation"><FileText size={12} /> Course-grounded answers in the connected app</span></div></div>}
                </div>
                <form className="chat-composer" onSubmit={sendMessage}><div className="composer-wrap"><textarea aria-label="Message your study group" placeholder="Ask your study group anything..." value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(event) } }} rows={1} /><div className="composer-tools"><button type="button" aria-label="Attach course material" onClick={() => setToast('File upload is available when the app is connected.')}><Paperclip size={16} /></button><span>AI can make mistakes. Check cited sources.</span><button className="send-button" type="submit" aria-label="Send message" disabled={!message.trim()}><Send size={15} /></button></div></div></form>
              </section>
              {showMaterials && <aside className="study-context">
                <div className="context-header"><span>SESSION CONTEXT</span><button onClick={() => setShowMaterials(false)} aria-label="Hide session context"><X size={15} /></button></div>
                <div className="context-section"><div className="context-section-title"><b>Your study team</b><button><MoreHorizontal size={17} /></button></div><div className="team-member"><span className="team-icon team-tutor"><Lightbulb size={14} /></span><span><b>Tutor</b><small>Explains from your notes</small></span><span className="team-state" /></div><div className="team-member"><span className="team-icon team-skeptic"><HelpCircle size={14} /></span><span><b>Skeptic</b><small>Challenges your thinking</small></span><span className="team-state" /></div><div className="team-member"><span className="team-icon team-researcher"><Target size={14} /></span><span><b>Researcher</b><small>Finds trusted sources</small></span><span className="team-state team-state-idle" /></div></div>
                <div className="context-section"><div className="context-section-title"><b>Course materials</b><button aria-label="Add course material"><Plus size={16} /></button></div><div className="material-item"><span className="material-icon"><FileText size={15} /></span><span><b>Lecture notes — Unit 4</b><small>PDF · 24 pages</small></span><Check size={14} /></div><div className="material-item"><span className="material-icon material-icon-green"><FileText size={15} /></span><span><b>Neural networks overview</b><small>PDF · 12 pages</small></span><Check size={14} /></div><button className="add-material" onClick={() => setToast('Document uploads will be available when the app is connected.')}><Plus size={14} /> Add material</button></div>
                <div className="grounded-note"><ShieldCheckIcon /><span><b>Grounded answers</b><small>Responses are linked to your selected course materials.</small></span></div>
              </aside>}
              {!showMaterials && <button className="show-context" onClick={() => setShowMaterials(true)}><FileText size={15} /> Show session context</button>}
            </div>
          ) : (
            <div className="arena-layout">
              <section className="arena-main">
                <div className="arena-intro"><div><span className="arena-kicker"><Target size={14} /> YOUR EXAM PRIORITY</span><h2>Know what to focus on.</h2><p>Topics ranked by past-paper frequency and what they unlock in your syllabus.</p></div><button className={`timer-toggle${timed ? ' timer-toggle-active' : ''}`} onClick={() => setTimed((current) => !current)}><Clock3 size={15} /> Timed mode <span>{timed ? 'ON' : 'OFF'}</span></button></div>
                <div className="topic-list">{topics.map((topic, index) => <button className={`topic-card topic-${topic.tone}`} key={topic.name} onClick={() => setSelectedAnswer(null)}><span className="topic-rank">{String(index + 1).padStart(2, '0')}</span><span className="topic-info"><small>{topic.tag}</small><b>{topic.name}</b><span>{topic.reason}</span></span><span className="topic-score"><b>{topic.score}</b><small>PRIORITY</small></span><span className="topic-arrow"><ArrowRight size={15} /></span></button>)}</div>
                <div className="question-card"><div className="question-topline"><span className="question-label"><span className="question-dot" /> PRACTICE QUESTION <span>·</span> NEURAL NETWORKS</span><span className="question-type">MULTIPLE CHOICE</span></div><h3>What is the primary purpose of backpropagation during neural network training?</h3><div className="answer-list">{answerOptions.map((option, index) => <button key={option} className={`answer-option${selectedAnswer === index ? (index === 0 ? ' answer-correct' : ' answer-incorrect') : ''}`} onClick={() => setSelectedAnswer(index)}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>{selectedAnswer === index && (index === 0 ? <Check size={16} /> : <X size={16} />)}</button>)}</div>{selectedAnswer !== null && <div className={`answer-feedback${selectedAnswer === 0 ? ' feedback-correct' : ' feedback-incorrect'}`}><b>{selectedAnswer === 0 ? 'That’s right!' : 'Not quite—take another look.'}</b><span>Backpropagation computes how much each weight contributes to the error, so the model can update weights to reduce the loss.</span><small><FileText size={12} /> Neural networks overview · Unit 4</small></div>}<div className="question-footer"><span><GraduationCap size={14} /> Generated from course notes <span>·</span> Difficulty: Medium</span><button onClick={() => setSelectedAnswer(null)}>Skip question <ArrowRight size={14} /></button></div></div>
              </section>
              <aside className="arena-side"><div className="progress-card"><div className="side-card-heading"><span>YOUR MOMENTUM</span><MoreHorizontal size={17} /></div><div className="progress-stat"><b>68<span>%</span></b><small>overall mastery</small></div><div className="progress-track"><span /></div><p><span className="progress-up"><ArrowUp size={12} /> 8%</span> since your last session</p><div className="side-card-divider" /><div className="streak-mini"><span className="streak-flame"><Flame size={17} /></span><span><b>5 day streak</b><small>Keep showing up. It adds up.</small></span><ChevronDown size={15} /></div></div><div className="next-up-card"><span className="next-up-icon"><Sparkles size={16} /></span><span className="next-up-label">YOUR NEXT BEST TOPIC</span><h3>Backpropagation</h3><p>High priority and a prerequisite for 3 topics in your syllabus.</p><button onClick={() => setSelectedAnswer(null)}>Start a quick drill <ArrowRight size={14} /></button></div><button className="mistakes-handoff" onClick={() => { setMode('study'); setMessage('Help me understand the questions I got wrong in my last quiz') }}><span><MessageCircle size={16} /></span><span><b>Discuss mistakes</b><small>Continue in Study Room</small></span><ArrowRight size={15} /></button></aside>
            </div>
          )}
          <footer className="workspace-footer"><span>STUDYGROUP AI <span>·</span> A STUDY SPACE THAT GROWS WITH YOU</span><span>Preview data is for demonstration purposes.</span></footer>
        </div>
      </main>
      {toast && <div className="workspace-toast" role="status">{toast}</div>}
    </div>
  )
}

function ShieldCheckIcon() {
  return <span className="grounded-icon"><Check size={14} /></span>
}
