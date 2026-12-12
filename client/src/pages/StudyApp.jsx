import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import MarkdownMathRenderer from '../components/common/MarkdownMathRenderer'
import SubjectSelector, { SubjectFormModal } from '../components/common/SubjectSelector'

const LOCAL_SUBJECTS_KEY = 'studygroup.subjects.v1'
const LOCAL_DATA_PREFIX = 'studygroup.subjectData.v1.'

function parseCitationBracket(bracketContent) {
  const found = []
  const regex = /([^,;]+?)\s*(?::|,\s*p\.?\s*)(\d+)(?=\s*(?:,|;|$))/gi
  let m
  while ((m = regex.exec(bracketContent)) !== null) {
    found.push({
      documentId: m[1].trim(),
      pageNumber: Number(m[2]),
    })
  }
  return found
}

function splitLongProseBlock(block) {
  const trimmed = block.trim()
  if (
    !trimmed ||
    /^(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/.test(trimmed) ||
    trimmed.includes('\n')
  ) {
    return [trimmed]
  }
  // Split into sentences only when followed by a space + capital letter, avoiding "p. 1" / "e.g."
  const sentences = trimmed
    .split(/(?<!\bp)(?<!\be\.g)(?<!\bi\.e)(?<!\bFig)(?<!\bEq)(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (sentences.length < 4) return [trimmed]

  const paragraphs = []
  for (let i = 0; i < sentences.length; i += 2) {
    paragraphs.push(sentences.slice(i, i + 2).join(' '))
  }
  return paragraphs
}

function formatMessageBlocks(msg) {
  const rawCitations = (Array.isArray(msg?.citations) ? msg.citations : [])
    .map((c) => ({
      documentId: c?.documentId || c?.document_id || '',
      pageNumber: c?.pageNumber ?? c?.page_number ?? null,
      section: c?.section && c.section !== 'General' ? c.section : '',
      quote: c?.quote || c?.snippet || '',
    }))
    .filter((c) => c.documentId || c.pageNumber != null)

  const citationMetaMap = new Map()
  for (const c of rawCitations) {
    citationMetaMap.set(`${c.documentId}::${c.pageNumber ?? ''}`, c)
  }

  const content = String(msg?.content || '').trim()
  const rawBlocks = content.split(/\n{2,}/).flatMap(splitLongProseBlock)
  const usedKeys = new Set()

  const blocks = rawBlocks.map((block) => {
    const blockCitations = []
    const blockSeen = new Set()

    const extractCitations = (full, inner) => {
      const parsed = parseCitationBracket(inner)
      if (parsed.length === 0) return full
      for (const item of parsed) {
        const key = `${item.documentId}::${item.pageNumber}`
        usedKeys.add(key)
        if (!blockSeen.has(key)) {
          blockSeen.add(key)
          const meta = citationMetaMap.get(key)
          blockCitations.push({
            documentId: item.documentId,
            pageNumber: item.pageNumber,
            section: meta?.section || '',
            quote: meta?.quote || '',
          })
        }
      }
      return ''
    }

    const cleanedText = block
      .replace(/\s*\[([^\]]+)\](?!\()/g, extractCitations)
      .replace(/\s*\(([^)]+)\)/g, extractCitations)
      .replace(/\(\s*\)/g, '')
      .replace(/\s+([.,;!?])/g, '$1')
      .trim()

    return { text: cleanedText, citations: blockCitations }
  })

  const trailingCitations = []
  const trailingSeen = new Set()
  for (const c of rawCitations) {
    const key = `${c.documentId}::${c.pageNumber ?? ''}`
    if (!usedKeys.has(key) && !trailingSeen.has(key)) {
      trailingSeen.add(key)
      trailingCitations.push(c)
    }
  }

  return { blocks, trailingCitations }
}

const MODE_META = {
  study: {
    title: 'Study Room',
    subtitle: 'Cited explanations from your notes, Socratic probes, and one-page wrap-up cheat sheets.',
    number: '01',
  },
  arena: {
    title: 'Exam & Quiz Arena',
    subtitle: 'PYQ-ranked priority topics, five-question exam drills, and instant Verifier grading.',
    number: '02',
  },
  materials: {
    title: 'Materials & Syllabus',
    subtitle: 'Edit this subject’s plain-text syllabus and upload Lecture Notes and PYQ PDFs separately.',
    number: '03',
  },
}

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

function getLocalSubjectData(subjectId) {
  return readLocalJson(`${LOCAL_DATA_PREFIX}${subjectId}`, {
    messages: [],
    documents: [],
    quizzes: [],
    cheatSheet: '',
  })
}

function saveLocalSubjectData(subjectId, data) {
  writeLocalJson(`${LOCAL_DATA_PREFIX}${subjectId}`, data)
}

function extractTopicsFromSyllabus(syllabusText = '') {
  return syllabusText
    .split(/\r?\n|;|•/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 3)
    .slice(0, 8)
}

export default function StudyApp() {
  const { user, isAuthenticated, logout } = useAuth()

  const [mode, setMode] = useState('study')
  const [subjects, setSubjects] = useState([])
  const [subjectsLoading, setSubjectsLoading] = useState(true)

  // Per-mode selected subject IDs: user must choose a subject first for each mode
  const [modeSubjectIds, setModeSubjectIds] = useState({
    study: null,
    arena: null,
    materials: null,
  })

  // Subject create / edit modal
  const [subjectModalOpen, setSubjectModalOpen] = useState(false)
  const [editingSubject, setEditingSubject] = useState(null)
  const [savingSubject, setSavingSubject] = useState(false)
  const [subjectFormError, setSubjectFormError] = useState('')

  // Per-subject documents & readiness
  const [documents, setDocuments] = useState([])
  const [readiness, setReadiness] = useState(null)
  const [uploadingType, setUploadingType] = useState(null)

  // Study Room state
  const [activeSession, setActiveSession] = useState(null)
  const [messages, setMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [sendingChat, setSendingChat] = useState(false)
  const [cheatSheet, setCheatSheet] = useState('')
  const [lastSuggestions, setLastSuggestions] = useState([])
  const feedEndRef = useRef(null)

  // Exam & Quiz Arena state
  const [quizzes, setQuizzes] = useState([])
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [quizAnswers, setQuizAnswers] = useState({})
  const [quizResults, setQuizResults] = useState(null)
  const [quizTopic, setQuizTopic] = useState('')
  const [generatingQuiz, setGeneratingQuiz] = useState(false)
  const [submittingQuiz, setSubmittingQuiz] = useState(false)
  const [priorityTopics, setPriorityTopics] = useState([])
  const [masteryOverview, setMasteryOverview] = useState(null)

  // Materials / text syllabus editor state
  const [syllabusDraft, setSyllabusDraft] = useState('')
  const [savingSyllabus, setSavingSyllabus] = useState(false)

  // UI chrome
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimerRef = useRef(null)

  const notify = useCallback((text) => {
    setToast(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 3500)
  }, [])

  const currentSubjectId = modeSubjectIds[mode]
  const currentSubject = useMemo(
    () => subjects.find((s) => s._id === currentSubjectId) || null,
    [subjects, currentSubjectId]
  )

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const loadSubjects = useCallback(async () => {
    setSubjectsLoading(true)
    try {
      if (isAuthenticated) {
        const res = await api.get('/subjects')
        setSubjects(res.data.subjects || res.data.courses || [])
      } else {
        setSubjects(readLocalJson(LOCAL_SUBJECTS_KEY, []))
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Could not load subjects.')
    } finally {
      setSubjectsLoading(false)
    }
  }, [isAuthenticated, notify])

  useEffect(() => {
    loadSubjects()
  }, [loadSubjects])

  const loadSubjectWorkspace = useCallback(async (subject, activeMode) => {
    if (!subject) {
      setDocuments([])
      setReadiness(null)
      setActiveSession(null)
      setMessages([])
      setCheatSheet('')
      setLastSuggestions([])
      setQuizzes([])
      setActiveQuiz(null)
      setQuizAnswers({})
      setQuizResults(null)
      setPriorityTopics([])
      setMasteryOverview(null)
      setSyllabusDraft('')
      return
    }

    setSyllabusDraft(subject.syllabusText || '')

    if (!isAuthenticated) {
      const local = getLocalSubjectData(subject._id)
      const docs = local.documents || []
      setDocuments(docs)
      const hasSyllabus = Boolean(subject.syllabusText?.trim())
      const hasNotes = docs.some((d) => d.type === 'notes')
      const hasPyq = docs.some((d) => d.type === 'pyq')
      setReadiness({
        hasSyllabus,
        hasNotes,
        hasPyq,
        mode1Ready: hasSyllabus && hasNotes,
        mode2Ready: hasSyllabus && hasNotes && hasPyq,
      })
      setMessages(local.messages || [])
      setCheatSheet(local.cheatSheet || '')
      setQuizzes(local.quizzes || [])
      setActiveQuiz(local.quizzes?.[0] || null)
      setQuizAnswers({})
      setQuizResults(null)
      setPriorityTopics(
        extractTopicsFromSyllabus(subject.syllabusText).map((topic, idx) => ({
          topic,
          priority_score: Math.max(40, 92 - idx * 9),
        }))
      )
      setMasteryOverview(null)
      return
    }

    try {
      const [docsRes, readinessRes] = await Promise.all([
        api.get('/documents', { params: { courseId: subject._id, limit: 100 } }),
        api.get(`/documents/readiness/${subject._id}`),
      ])
      setDocuments(docsRes.data.documents || [])
      setReadiness(readinessRes.data)

      if (activeMode === 'study') {
        const sessionsRes = await api.get('/sessions', {
          params: { courseId: subject._id, mode: 'study_room', limit: 10 },
        })
        const list = sessionsRes.data.sessions || []
        const latest = list.find((s) => s.status === 'active') || list[0] || null
        setActiveSession(latest)
        setMessages(latest?.context?.messages || [])
        setCheatSheet(latest?.summary?.cheatSheet || '')
      } else if (activeMode === 'arena') {
        const [quizzesRes, masteryRes] = await Promise.all([
          api.get('/quizzes', { params: { courseId: subject._id, limit: 20 } }),
          api.get(`/mastery/overview/${subject._id}`).catch(() => ({ data: null })),
        ])
        const list = quizzesRes.data.quizzes || []
        setQuizzes(list)
        setActiveQuiz(list[0] || null)
        const hydratedAnswers = Object.fromEntries(
          (list[0]?.results || []).map((r) => [r.questionId, r.userAnswer || ''])
        )
        setQuizAnswers(hydratedAnswers)
        setQuizResults(list[0]?.results?.length ? { results: list[0].results, score: list[0].score } : null)
        setMasteryOverview(masteryRes.data)

        if (readinessRes.data?.mode2Ready) {
          try {
            const prioRes = await api.get(`/mastery/exam-priority/${subject._id}`)
            setPriorityTopics(prioRes.data.rankings || prioRes.data.topics || [])
          } catch {
            setPriorityTopics([])
          }
        } else {
          setPriorityTopics([])
        }
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Could not load subject workspace.')
    }
  }, [isAuthenticated, notify])

  useEffect(() => {
    loadSubjectWorkspace(currentSubject, mode)
  }, [currentSubject, mode, loadSubjectWorkspace])

  const selectSubjectForCurrentMode = (subject) => {
    setModeSubjectIds((prev) => ({ ...prev, [mode]: subject._id }))
  }

  const clearSubjectForCurrentMode = () => {
    setModeSubjectIds((prev) => ({ ...prev, [mode]: null }))
  }

  const handleSaveSubject = async ({ name, syllabusText }) => {
    setSavingSubject(true)
    setSubjectFormError('')
    try {
      let saved
      if (isAuthenticated) {
        if (editingSubject) {
          const res = await api.patch(`/subjects/${editingSubject._id}`, { name, syllabusText })
          saved = res.data.subject || res.data.course
        } else {
          const res = await api.post('/subjects', { name, syllabusText })
          saved = res.data.subject || res.data.course
        }
      } else {
        const existing = readLocalJson(LOCAL_SUBJECTS_KEY, [])
        if (editingSubject) {
          saved = { ...editingSubject, name, syllabusText, updatedAt: new Date().toISOString() }
          writeLocalJson(LOCAL_SUBJECTS_KEY, existing.map((s) => (s._id === saved._id ? saved : s)))
        } else {
          saved = {
            _id: `subj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name,
            syllabusText,
            createdAt: new Date().toISOString(),
          }
          writeLocalJson(LOCAL_SUBJECTS_KEY, [saved, ...existing])
        }
      }

      setSubjects((prev) => {
        const exists = prev.some((s) => s._id === saved._id)
        return exists ? prev.map((s) => (s._id === saved._id ? saved : s)) : [saved, ...prev]
      })
      if (!editingSubject) {
        setModeSubjectIds((prev) => ({ ...prev, [mode]: saved._id }))
      }
      setSubjectModalOpen(false)
      setEditingSubject(null)
      notify(editingSubject ? `Updated "${saved.name}".` : `Created "${saved.name}".`)
    } catch (err) {
      setSubjectFormError(err.response?.data?.error || 'Could not save subject.')
    } finally {
      setSavingSubject(false)
    }
  }

  const handleDeleteSubject = async (subject) => {
    if (!window.confirm(`Delete subject "${subject.name}"?`)) return
    try {
      if (isAuthenticated) {
        await api.delete(`/subjects/${subject._id}`)
      } else {
        writeLocalJson(LOCAL_SUBJECTS_KEY, subjects.filter((s) => s._id !== subject._id))
        localStorage.removeItem(`${LOCAL_DATA_PREFIX}${subject._id}`)
      }
      setSubjects((prev) => prev.filter((s) => s._id !== subject._id))
      setModeSubjectIds((prev) => ({
        study: prev.study === subject._id ? null : prev.study,
        arena: prev.arena === subject._id ? null : prev.arena,
        materials: prev.materials === subject._id ? null : prev.materials,
      }))
      notify(`Deleted "${subject.name}".`)
    } catch (err) {
      notify(err.response?.data?.error || 'Could not delete subject.')
    }
  }

  const handleSaveSyllabusText = async () => {
    if (!currentSubject) return
    const clean = syllabusDraft.trim()
    if (!clean) {
      notify('Syllabus text cannot be empty.')
      return
    }
    setSavingSyllabus(true)
    try {
      if (isAuthenticated) {
        const res = await api.patch(`/subjects/${currentSubject._id}`, { syllabusText: clean })
        const updated = res.data.subject || res.data.course
        setSubjects((prev) => prev.map((s) => (s._id === updated._id ? updated : s)))
        if (res.data.readiness) {
          setReadiness(res.data.readiness)
        }
      } else {
        const updated = { ...currentSubject, syllabusText: clean }
        const next = subjects.map((s) => (s._id === updated._id ? updated : s))
        writeLocalJson(LOCAL_SUBJECTS_KEY, next)
        setSubjects(next)
        setReadiness((prev) => {
          const hasNotes = Boolean(prev?.hasNotes)
          const hasPyq = Boolean(prev?.hasPyq)
          return {
            hasSyllabus: true,
            hasNotes,
            hasPyq,
            mode1Ready: hasNotes,
            mode2Ready: hasNotes && hasPyq,
          }
        })
      }
      notify('Saved text syllabus.')
    } catch (err) {
      notify(err.response?.data?.error || 'Could not save syllabus.')
    } finally {
      setSavingSyllabus(false)
    }
  }

  const handleUploadPdf = async (type, file) => {
    if (!currentSubject || !file) return
    if (type === 'syllabus') {
      notify('Syllabus must be entered as text, not PDF.')
      return
    }
    setUploadingType(type)
    try {
      if (isAuthenticated) {
        const form = new FormData()
        form.append('files', file)
        form.append('courseId', currentSubject._id)
        form.append('type', type)
        const res = await api.post('/documents/upload', form)
        setDocuments((prev) => [...(res.data.documents || []), ...prev])
        if (res.data.readiness) setReadiness(res.data.readiness)
        notify(`Uploaded ${file.name} (${type.toUpperCase()}) to ${currentSubject.name}.`)
      } else {
        const local = getLocalSubjectData(currentSubject._id)
        const newDoc = {
          _id: `doc_${Date.now()}`,
          courseId: currentSubject._id,
          type,
          originalName: file.name,
          status: 'completed',
          createdAt: new Date().toISOString(),
        }
        const nextDocs = [newDoc, ...(local.documents || [])]
        saveLocalSubjectData(currentSubject._id, { ...local, documents: nextDocs })
        setDocuments(nextDocs)
        const hasSyllabus = Boolean(currentSubject.syllabusText?.trim())
        const hasNotes = nextDocs.some((d) => d.type === 'notes')
        const hasPyq = nextDocs.some((d) => d.type === 'pyq')
        setReadiness({
          hasSyllabus,
          hasNotes,
          hasPyq,
          mode1Ready: hasSyllabus && hasNotes,
          mode2Ready: hasSyllabus && hasNotes && hasPyq,
        })
        notify(`Added ${file.name} to ${currentSubject.name} (local preview).`)
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Failed to upload PDF.')
    } finally {
      setUploadingType(null)
    }
  }

  const handleDeleteDocument = async (doc) => {
    if (!currentSubject) return
    try {
      if (isAuthenticated) {
        await api.delete(`/documents/${doc._id}`)
        setDocuments((prev) => prev.filter((d) => d._id !== doc._id))
        const readinessRes = await api.get(`/documents/readiness/${currentSubject._id}`)
        setReadiness(readinessRes.data)
      } else {
        const local = getLocalSubjectData(currentSubject._id)
        const nextDocs = (local.documents || []).filter((d) => d._id !== doc._id)
        saveLocalSubjectData(currentSubject._id, { ...local, documents: nextDocs })
        setDocuments(nextDocs)
        const hasSyllabus = Boolean(currentSubject.syllabusText?.trim())
        const hasNotes = nextDocs.some((d) => d.type === 'notes')
        const hasPyq = nextDocs.some((d) => d.type === 'pyq')
        setReadiness({
          hasSyllabus,
          hasNotes,
          hasPyq,
          mode1Ready: hasSyllabus && hasNotes,
          mode2Ready: hasSyllabus && hasNotes && hasPyq,
        })
      }
      notify(`Removed ${doc.originalName}.`)
    } catch (err) {
      notify(err.response?.data?.error || 'Could not remove document.')
    }
  }

  const handleSendChat = async (event) => {
    event?.preventDefault()
    if (!currentSubject) return
    const text = chatInput.trim()
    if (!text || sendingChat) return

    setChatInput('')
    setSendingChat(true)

    const userMsg = { role: 'user', content: text, timestamp: new Date().toISOString() }
    setMessages((prev) => [...prev, userMsg])

    try {
      if (isAuthenticated) {
        let session = activeSession
        if (!session) {
          const createRes = await api.post('/sessions', {
            courseId: currentSubject._id,
            mode: 'study_room',
            title: `${currentSubject.name} Study Session`,
          })
          session = createRes.data.session
          setActiveSession(session)
        }
        const chatRes = await api.post(`/sessions/${session._id}/chat`, { message: text })
        setActiveSession(chatRes.data.session)
        setMessages(chatRes.data.session?.context?.messages || [])
        setLastSuggestions(chatRes.data.reply?.suggestions || [])
      } else {
        const topics = extractTopicsFromSyllabus(currentSubject.syllabusText)
        const assistantMsg = {
          role: 'assistant',
          agent: 'tutor',
          content:
            `Scoped to **${currentSubject.name}**:\n\n` +
            `Your text syllabus includes: ${topics.length ? topics.slice(0, 4).join(', ') : currentSubject.syllabusText.slice(0, 120)}.\n\n` +
            `Sign in to connect your uploaded Lecture Notes PDFs to the live Tutor, Skeptic, and Verifier agents.`,
          timestamp: new Date().toISOString(),
        }
        const local = getLocalSubjectData(currentSubject._id)
        const nextMessages = [...(local.messages || []), userMsg, assistantMsg]
        saveLocalSubjectData(currentSubject._id, { ...local, messages: nextMessages })
        setMessages(nextMessages)
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          agent: 'system',
          content:
            err.response?.data?.error ||
            'Could not send message. Ensure at least one Lecture Notes PDF is uploaded for this subject.',
          timestamp: new Date().toISOString(),
        },
      ])
    } finally {
      setSendingChat(false)
    }
  }

  const handleWrapUp = async () => {
    if (!currentSubject) return
    try {
      if (isAuthenticated && activeSession) {
        const res = await api.post(`/sessions/${activeSession._id}/wrap-up`)
        setCheatSheet(res.data.cheatSheet || res.data.response || '')
        notify(`Generated cheat sheet for ${currentSubject.name}.`)
      } else {
        const summary = `# ${currentSubject.name} — Session Recap\n\nLogged messages in this subject: ${messages.length}`
        setCheatSheet(summary)
        if (!isAuthenticated) {
          const local = getLocalSubjectData(currentSubject._id)
          saveLocalSubjectData(currentSubject._id, { ...local, cheatSheet: summary })
        }
        notify(`Saved recap for ${currentSubject.name}.`)
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Could not generate wrap-up cheat sheet.')
    }
  }

  const handleGenerateQuiz = async () => {
    if (!currentSubject || generatingQuiz) return
    setGeneratingQuiz(true)
    setQuizResults(null)
    setQuizAnswers({})
    try {
      if (isAuthenticated) {
        const res = await api.post('/quizzes', {
          courseId: currentSubject._id,
          topicIds: quizTopic.trim() ? [quizTopic.trim()] : [],
          questionCount: 5,
          difficulty: 'mixed',
          source: 'mixed',
        })
        const created = res.data.quiz
        setQuizzes((prev) => [created, ...prev])
        setActiveQuiz(created)
        notify(`Generated 5-question drill for ${currentSubject.name}.`)
      } else {
        const topics = extractTopicsFromSyllabus(currentSubject.syllabusText)
        const targetTopics = quizTopic.trim()
          ? [quizTopic.trim()]
          : topics.length
            ? topics.slice(0, 3)
            : [currentSubject.name]
        const mockQuiz = {
          _id: `quiz_${Date.now()}`,
          courseId: currentSubject._id,
          title: `${currentSubject.name} Drill`,
          createdAt: new Date().toISOString(),
          questions: targetTopics.map((t, i) => ({
            questionId: `q${i + 1}`,
            topicIds: [t],
            question: `Explain the core exam concept and edge cases of "${t}" in ${currentSubject.name}.`,
            correctAnswer: `A grounded explanation from your ${currentSubject.name} notes covering ${t}.`,
          })),
        }
        const local = getLocalSubjectData(currentSubject._id)
        const nextQuizzes = [mockQuiz, ...(local.quizzes || [])]
        saveLocalSubjectData(currentSubject._id, { ...local, quizzes: nextQuizzes })
        setQuizzes(nextQuizzes)
        setActiveQuiz(mockQuiz)
        notify(`Created preview drill for ${currentSubject.name}.`)
      }
    } catch (err) {
      notify(
        err.response?.data?.error ||
          'Could not generate quiz. Upload Notes and PYQ PDFs for this subject first.'
      )
    } finally {
      setGeneratingQuiz(false)
    }
  }

  const handleSubmitQuiz = async (event) => {
    event.preventDefault()
    if (!currentSubject || !activeQuiz || submittingQuiz) return
    setSubmittingQuiz(true)
    try {
      const answersPayload = (activeQuiz.questions || []).map((q) => ({
        questionId: q.questionId,
        answer: quizAnswers[q.questionId] || '',
      }))
      if (isAuthenticated) {
        const res = await api.post(`/quizzes/${activeQuiz._id}/submit`, {
          answers: answersPayload,
        })
        setQuizResults(res.data)
        if (res.data.quiz) {
          setActiveQuiz(res.data.quiz)
          setQuizzes((prev) => prev.map((q) => (q._id === res.data.quiz._id ? res.data.quiz : q)))
        }
        notify(`Graded ${currentSubject.name} drill.`)
      } else {
        const results = answersPayload.map((a) => ({
          questionId: a.questionId,
          userAnswer: a.answer,
          isCorrect: a.answer.trim().length > 10,
          explanation: 'Sign in to enable live Verifier grading with citations against your notes.',
        }))
        const score = results.length
          ? results.filter((r) => r.isCorrect).length / results.length
          : 0
        const updatedQuiz = { ...activeQuiz, status: 'completed', results, score }
        setActiveQuiz(updatedQuiz)
        setQuizzes((prev) => prev.map((q) => (q._id === updatedQuiz._id ? updatedQuiz : q)))
        setQuizResults({ score, results, missedTopics: [] })
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Could not grade quiz.')
    } finally {
      setSubmittingQuiz(false)
    }
  }

  const handoffMistakesToStudyRoom = () => {
    if (!currentSubject) return
    const missed = quizResults?.missedTopics || []
    setModeSubjectIds((prev) => ({ ...prev, study: currentSubject._id }))
    setMode('study')
    setChatInput(
      missed.length > 0
        ? `Help me review the topics I missed in ${currentSubject.name}: ${missed.join(', ')}`
        : `Help me review the questions I missed in my ${currentSubject.name} quiz.`
    )
  }

  const syllabusTopics = useMemo(
    () => extractTopicsFromSyllabus(currentSubject?.syllabusText || ''),
    [currentSubject]
  )

  return (
    <div className="ws-shell">
      <aside className={`ws-sidebar${sidebarOpen ? ' ws-sidebar--open' : ''}`}>
        <div className="ws-brand-row">
          <Link className="wordmark" to="/">
            StudyGroup<span>AI</span>
          </Link>
          <button
            type="button"
            className="ws-icon-btn ws-mobile-btn"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <Link to="/" className="ws-nav-btn" style={{ padding: '8px 10px', fontSize: 14 }}>
          <ArrowLeft size={15} /> Back to home
        </Link>

        <div className="ws-section-label">
          <span>Subjects</span>
          <button
            type="button"
            className="ws-icon-btn"
            aria-label="Add subject"
            onClick={() => {
              setEditingSubject(null)
              setSubjectFormError('')
              setSubjectModalOpen(true)
            }}
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="ws-subject-list">
          {subjects.length === 0 ? (
            <button
              type="button"
              className="ws-subject-pill"
              onClick={() => {
                setEditingSubject(null)
                setSubjectFormError('')
                setSubjectModalOpen(true)
              }}
            >
              <span className="ws-avatar">+</span>
              <span className="ws-subject-meta">
                <b>Add subject</b>
                <small>Name + text syllabus</small>
              </span>
            </button>
          ) : (
            subjects.map((subject) => {
              const isSelected = currentSubject?._id === subject._id
              return (
                <button
                  type="button"
                  key={subject._id}
                  className={`ws-subject-pill${isSelected ? ' ws-subject-pill--active' : ''}`}
                  onClick={() => {
                    selectSubjectForCurrentMode(subject)
                    setSidebarOpen(false)
                  }}
                >
                  <span className="ws-avatar">
                    {(subject.name || 'S').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="ws-subject-meta">
                    <b>{subject.name}</b>
                    <small>{isSelected ? `Active in ${MODE_META[mode].title}` : 'Select for mode'}</small>
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="ws-section-label">
          <span>Modes</span>
        </div>

        <button
          type="button"
          className={`ws-nav-btn${mode === 'study' ? ' ws-nav-btn--active' : ''}`}
          onClick={() => { setMode('study'); setSidebarOpen(false) }}
        >
          <MessageCircle size={17} /> Study Room
        </button>
        <button
          type="button"
          className={`ws-nav-btn${mode === 'arena' ? ' ws-nav-btn--active' : ''}`}
          onClick={() => { setMode('arena'); setSidebarOpen(false) }}
        >
          <Trophy size={17} /> Exam & Quiz Arena
        </button>
        <button
          type="button"
          className={`ws-nav-btn${mode === 'materials' ? ' ws-nav-btn--active' : ''}`}
          onClick={() => { setMode('materials'); setSidebarOpen(false) }}
        >
          <FileText size={17} /> Materials & Syllabus
        </button>

        <div className="ws-profile">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="ws-avatar">
              {(user?.name || 'S').slice(0, 1).toUpperCase()}
            </span>
            <div className="ws-subject-meta">
              <b>{isAuthenticated ? user?.name || 'Student' : 'Local preview'}</b>
              <small>{isAuthenticated ? user?.email : 'Sign in to sync'}</small>
            </div>
          </div>
          {isAuthenticated ? (
            <button
              type="button"
              className="ws-icon-btn"
              aria-label="Sign out"
              onClick={logout}
            >
              <LogOut size={14} />
            </button>
          ) : (
            <Link to="/login" className="btn btn--secondary btn--sm">Sign in</Link>
          )}
        </div>
      </aside>

      {sidebarOpen && (
        <button type="button" className="ws-scrim" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} />
      )}

      <main className="ws-main">
        <header className="ws-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="ws-icon-btn ws-mobile-btn"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={16} />
            </button>
            <div className="ws-breadcrumb">
              <span>{currentSubject ? currentSubject.name : 'Select subject'}</span>
              <span>/</span>
              <b>{MODE_META[mode].title}</b>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {currentSubject && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={clearSubjectForCurrentMode}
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
                {currentSubject
                  ? `${currentSubject.name} · ${MODE_META[mode].title}`
                  : MODE_META[mode].title}
              </h1>
              <p>{MODE_META[mode].subtitle}</p>
            </div>

            {currentSubject && mode === 'study' && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={handleWrapUp}>
                <Sparkles size={15} /> Wrap up cheat sheet
              </button>
            )}
            {currentSubject && mode === 'arena' && (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={handleGenerateQuiz}
                disabled={generatingQuiz}
              >
                {generatingQuiz ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {generatingQuiz ? 'Generating...' : 'Generate 5-question drill'}
              </button>
            )}
          </div>

          <div className="ws-tabs" role="tablist" aria-label="Workspace modes">
            {Object.entries(MODE_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                className={`ws-tab${mode === key ? ' ws-tab--active' : ''}`}
                onClick={() => setMode(key)}
              >
                <span>{meta.number}</span>
                {meta.title}
              </button>
            ))}
          </div>

          {/* Per-mode Subject Gate */}
          {!currentSubject ? (
            <SubjectSelector
              modeTitle={MODE_META[mode].title}
              modeDescription={`Select a subject first to enter ${MODE_META[mode].title}. Syllabi, notes, chats, quizzes, and mastery are stored separately per subject.`}
              subjects={subjects}
              loading={subjectsLoading}
              onSelect={selectSubjectForCurrentMode}
              onCreateClick={() => {
                setEditingSubject(null)
                setSubjectFormError('')
                setSubjectModalOpen(true)
              }}
              onEditSubject={(subj) => {
                setEditingSubject(subj)
                setSubjectFormError('')
                setSubjectModalOpen(true)
              }}
              onDeleteSubject={handleDeleteSubject}
            />
          ) : mode === 'study' ? (
            <div className="study-grid">
              <section className="panel-card">
                <div className="panel-head">
                  <div>
                    <h3>{currentSubject.name} · Study Room</h3>
                    <small>Router → Tutor / Skeptic → Summarizer · Scoped to this subject</small>
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setMode('materials')}
                  >
                    Manage notes
                  </button>
                </div>

                {readiness && !readiness.mode1Ready && (
                  <div className="alert-box alert-box--warn" style={{ margin: '14px 20px 0' }}>
                    <span>
                      Upload at least one Lecture Notes PDF for <b>{currentSubject.name}</b> in
                      Materials & Syllabus to unlock grounded AI responses.
                    </span>
                  </div>
                )}

                <div className="chat-feed">
                  {messages.length === 0 ? (
                    <div className="empty-box" style={{ margin: 'auto 0' }}>
                      <h3>Start studying {currentSubject.name}</h3>
                      <p>
                        Ask a question, test your understanding with the Skeptic, or pick a topic
                        from your text syllabus.
                      </p>
                      {syllabusTopics.length > 0 && (
                        <div className="chat-suggestions" style={{ justifyContent: 'center' }}>
                          {syllabusTopics.slice(0, 4).map((topic) => (
                            <button
                              type="button"
                              key={topic}
                              className="chip-btn"
                              onClick={() => setChatInput(`Explain ${topic} in ${currentSubject.name}`)}
                            >
                              {topic}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const isUser = msg.role === 'user'
                      const agentLabel = msg.agent || 'tutor'
                      const showMode = msg.metadata?.mode && msg.metadata.mode !== agentLabel
                      const { blocks, trailingCitations } = isUser
                        ? { blocks: [{ text: msg.content, citations: [] }], trailingCitations: [] }
                        : formatMessageBlocks(msg)

                      return (
                        <div
                          key={`${msg.timestamp || idx}-${idx}`}
                          className={`chat-msg ${isUser ? 'chat-msg--user' : 'chat-msg--assistant'}`}
                        >
                          {!isUser && (
                            <div className="chat-agent-tag">
                              {agentLabel}
                              {showMode ? ` · ${msg.metadata.mode}` : ''}
                            </div>
                          )}
                          <div className="chat-blocks">
                            {blocks.map((block, bIdx) => (
                              <div className="chat-block" key={bIdx}>
                                <MarkdownMathRenderer content={block.text} />
                                {block.citations.length > 0 && (
                                  <div className="chat-block-citations">
                                    {block.citations.map((c, cIdx) => (
                                      <span
                                        className="chat-citation-pill"
                                        key={cIdx}
                                        title={c.quote || undefined}
                                      >
                                        <FileText size={12} />
                                        <span className="chat-citation-doc">
                                          {c.documentId || 'Course Notes'}
                                        </span>
                                        {c.pageNumber != null && (
                                          <span className="chat-citation-page">
                                            Page {c.pageNumber}
                                          </span>
                                        )}
                                        {c.section && (
                                          <span className="chat-citation-section">
                                            · {c.section}
                                          </span>
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                          {trailingCitations.length > 0 && (
                            <div className="chat-citations">
                              <span className="chat-citations-label">Sources</span>
                              <div className="chat-citations-list">
                                {trailingCitations.map((c, cIdx) => (
                                  <span
                                    className="chat-citation-pill"
                                    key={cIdx}
                                    title={c.quote || undefined}
                                  >
                                    <FileText size={12} />
                                    <span className="chat-citation-doc">
                                      {c.documentId || 'Course Notes'}
                                    </span>
                                    {c.pageNumber != null && (
                                      <span className="chat-citation-page">
                                        Page {c.pageNumber}
                                      </span>
                                    )}
                                    {c.section && (
                                      <span className="chat-citation-section">
                                        · {c.section}
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}

                  {lastSuggestions.length > 0 && (
                    <div className="chat-suggestions">
                      {lastSuggestions.map((s, i) => (
                        <button
                          type="button"
                          key={i}
                          className="chip-btn"
                          onClick={() => setChatInput(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}

                  {cheatSheet && (
                    <div className="quiz-q" style={{ marginTop: 8 }}>
                      <span className="tag-mono tag-mono--accent">Session Cheat Sheet</span>
                      <div style={{ marginTop: 10 }}>
                        <MarkdownMathRenderer content={cheatSheet} />
                      </div>
                    </div>
                  )}
                  <div ref={feedEndRef} />
                </div>

                <form className="chat-composer" onSubmit={handleSendChat}>
                  <textarea
                    rows={1}
                    placeholder={`Ask about ${currentSubject.name}...`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendChat(e)
                      }
                    }}
                  />
                  <button
                    type="submit"
                    className="btn btn--primary btn--sm"
                    disabled={!chatInput.trim() || sendingChat}
                  >
                    {sendingChat ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    Send
                  </button>
                </form>
              </section>

              <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="panel-card">
                  <div className="panel-head">
                    <h3>Text Syllabus</h3>
                    <button
                      type="button"
                      className="ws-icon-btn"
                      aria-label="Edit subject"
                      onClick={() => {
                        setEditingSubject(currentSubject)
                        setSubjectFormError('')
                        setSubjectModalOpen(true)
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                  <div style={{ padding: 16, fontSize: 14, color: 'var(--p-muted)', whiteSpace: 'pre-wrap', maxHeight: 220, overflowY: 'auto' }}>
                    {currentSubject.syllabusText || 'No syllabus text entered.'}
                  </div>
                </div>

                <div className="panel-card">
                  <div className="panel-head">
                    <h3>Notes ({documents.filter((d) => d.type === 'notes').length})</h3>
                    <label className="btn btn--secondary btn--sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingType === 'notes' ? '...' : 'Upload PDF'}
                      <input
                        type="file"
                        accept="application/pdf"
                        className="sr-only"
                        disabled={uploadingType !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) handleUploadPdf('notes', file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>
                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {documents.filter((d) => d.type === 'notes').length === 0 ? (
                      <span style={{ fontSize: 14, color: 'var(--p-muted)' }}>
                        No lecture notes uploaded for this subject yet.
                      </span>
                    ) : (
                      documents
                        .filter((d) => d.type === 'notes')
                        .map((doc) => (
                          <div className="doc-row" key={doc._id}>
                            <div>
                              <b>{doc.originalName}</b>
                              <small>{doc.status}</small>
                            </div>
                            {doc.status === 'completed' ? (
                              <Check size={15} style={{ color: 'var(--p-ok)' }} />
                            ) : doc.status === 'failed' ? (
                              <X size={15} style={{ color: 'var(--p-err)' }} />
                            ) : (
                              <Loader2 size={15} className="spin" style={{ color: 'var(--p-muted)' }} />
                            )}
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </aside>
            </div>
          ) : mode === 'arena' ? (
            <div className="two-col-grid">
              <section className="panel-card">
                <div className="panel-head">
                  <div>
                    <h3>{currentSubject.name} · Quiz Drill</h3>
                    <small>Quizmaster + instant Verifier grading</small>
                  </div>
                  {quizResults && typeof quizResults.score === 'number' && (
                    <span className="tag-mono tag-mono--accent">
                      Score: {Math.round(quizResults.score * 100)}%
                    </span>
                  )}
                </div>

                <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {readiness && !readiness.mode2Ready && (
                    <div className="alert-box alert-box--warn">
                      <span>
                        Upload at least one Lecture Notes PDF and one PYQ PDF for{' '}
                        <b>{currentSubject.name}</b> in Materials & Syllabus to generate AI quizzes.
                      </span>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="field-input"
                      style={{ flex: 1, minWidth: 200 }}
                      value={quizTopic}
                      onChange={(e) => setQuizTopic(e.target.value)}
                      placeholder={`Optional focus topic in ${currentSubject.name}...`}
                    />
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={handleGenerateQuiz}
                      disabled={generatingQuiz}
                    >
                      {generatingQuiz ? 'Generating...' : 'Generate drill'}
                    </button>
                  </div>

                  {activeQuiz ? (
                    <form onSubmit={handleSubmitQuiz} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {(activeQuiz.questions || []).map((q, idx) => {
                        const graded = quizResults?.results?.find((r) => r.questionId === q.questionId)
                        return (
                          <div className="quiz-q" key={q.questionId || idx}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <b style={{ fontSize: 15 }}>Q{idx + 1}. {q.question}</b>
                              {q.topicIds?.[0] && <span className="tag-mono">{q.topicIds[0]}</span>}
                            </div>
                            <textarea
                              className="field-textarea"
                              rows={2}
                              placeholder="Write your answer..."
                              value={quizAnswers[q.questionId] || ''}
                              onChange={(e) =>
                                setQuizAnswers((prev) => ({ ...prev, [q.questionId]: e.target.value }))
                              }
                            />
                            {graded && (
                              <div className={`feedback-box ${graded.isCorrect ? 'feedback-box--ok' : 'feedback-box--err'}`}>
                                <b>{graded.isCorrect ? 'Supported' : 'Needs review'}: </b>
                                {graded.explanation || q.correctAnswer}
                              </div>
                            )}
                          </div>
                        )
                      })}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        {quizResults ? (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={handoffMistakesToStudyRoom}
                          >
                            Discuss mistakes in Study Room <ArrowRight size={14} className="btn-arrow" />
                          </button>
                        ) : <span />}

                        <button
                          type="submit"
                          className="btn btn--primary"
                          disabled={submittingQuiz}
                        >
                          {submittingQuiz ? 'Grading...' : 'Submit & grade'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="empty-box">
                      <h3>No quizzes generated for {currentSubject.name} yet</h3>
                      <p>Generate a five-question drill grounded in your syllabus, notes, and past papers.</p>
                    </div>
                  )}
                </div>
              </section>

              <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {masteryOverview && (
                  <div className="panel-card">
                    <div className="panel-head">
                      <h3>Subject Mastery</h3>
                      <span className="tag-mono tag-mono--accent">
                        {Math.round((masteryOverview.overallMastery || 0) * 100)}%
                      </span>
                    </div>
                    <div style={{ padding: 16, fontSize: 14, color: 'var(--p-muted)' }}>
                      Tracked across {masteryOverview.topicCount || 0} topic(s) in {currentSubject.name}.
                    </div>
                  </div>
                )}

                <div className="panel-card">
                  <div className="panel-head">
                    <h3>Exam Priority Topics</h3>
                  </div>
                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {priorityTopics.length > 0 ? (
                      priorityTopics.slice(0, 6).map((item, idx) => (
                        <button
                          type="button"
                          key={item.topic || item.topic_name || idx}
                          className="doc-row"
                          style={{ cursor: 'pointer', textAlign: 'left' }}
                          onClick={() => setQuizTopic(item.topic || item.topic_name || '')}
                        >
                          <b>{item.topic || item.topic_name}</b>
                          {item.priority_score != null && (
                            <span className="tag-mono">{Math.round(item.priority_score)}</span>
                          )}
                        </button>
                      ))
                    ) : syllabusTopics.length > 0 ? (
                      syllabusTopics.map((topic) => (
                        <button
                          type="button"
                          key={topic}
                          className="doc-row"
                          style={{ cursor: 'pointer', textAlign: 'left' }}
                          onClick={() => setQuizTopic(topic)}
                        >
                          <b>{topic}</b>
                          <ArrowRight size={14} />
                        </button>
                      ))
                    ) : (
                      <span style={{ fontSize: 14, color: 'var(--p-muted)' }}>
                        Add topics to your text syllabus to focus drills.
                      </span>
                    )}
                  </div>
                </div>

                <div className="panel-card">
                  <div className="panel-head">
                    <h3>Past Drills ({quizzes.length})</h3>
                  </div>
                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {quizzes.length === 0 ? (
                      <span style={{ fontSize: 14, color: 'var(--p-muted)' }}>
                        No saved drills for {currentSubject.name} yet.
                      </span>
                    ) : (
                      quizzes.map((qz) => (
                        <button
                          type="button"
                          key={qz._id}
                          className="doc-row"
                          style={{ cursor: 'pointer', textAlign: 'left' }}
                          onClick={() => {
                            setActiveQuiz(qz)
                            setQuizAnswers(
                              Object.fromEntries(
                                (qz.results || []).map((r) => [r.questionId, r.userAnswer || ''])
                              )
                            )
                            setQuizResults(qz.results?.length ? { results: qz.results, score: qz.score } : null)
                          }}
                        >
                          <div>
                            <b>{qz.title || `${currentSubject.name} Drill`}</b>
                            <small>{qz.questionCount || qz.questions?.length || 0} questions</small>
                          </div>
                          {typeof qz.score === 'number' && (
                            <span className="tag-mono tag-mono--accent">{Math.round(qz.score * 100)}%</span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </aside>
            </div>
          ) : (
            /* Materials & Plain-Text Syllabus Mode */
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
                    onClick={handleSaveSyllabusText}
                    disabled={savingSyllabus}
                  >
                    {savingSyllabus ? 'Saving...' : 'Save syllabus'}
                  </button>
                </div>
                <div style={{ padding: 20 }}>
                  <textarea
                    className="field-textarea"
                    rows={12}
                    value={syllabusDraft}
                    onChange={(e) => setSyllabusDraft(e.target.value)}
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
                          if (file) handleUploadPdf('notes', file)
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
                          if (file) handleUploadPdf('pyq', file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>

                  {readiness && (
                    <div className="readiness-row">
                      <span className={`status-pill ${readiness.hasSyllabus ? 'status-pill--ok' : 'status-pill--pending'}`}>
                        {readiness.hasSyllabus ? '✓' : '○'} Text Syllabus
                      </span>
                      <span className={`status-pill ${readiness.hasNotes ? 'status-pill--ok' : 'status-pill--pending'}`}>
                        {readiness.hasNotes ? '✓' : '○'} Notes PDF
                      </span>
                      <span className={`status-pill ${readiness.hasPyq ? 'status-pill--ok' : 'status-pill--pending'}`}>
                        {readiness.hasPyq ? '✓' : '○'} PYQ PDF
                      </span>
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
                            onClick={() => handleDeleteDocument(doc)}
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
          )}
        </div>
      </main>

      {subjectModalOpen && (
        <SubjectFormModal
          initialSubject={editingSubject}
          saving={savingSubject}
          error={subjectFormError}
          onSave={handleSaveSubject}
          onClose={() => {
            setSubjectModalOpen(false)
            setEditingSubject(null)
            setSubjectFormError('')
          }}
        />
      )}

      {toast && <div className="ws-toast" role="status">{toast}</div>}
    </div>
  )
}
