import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../services/api'
import { buildQuizAnswersMap, getSubjectTopics } from '../components/study-app/studyUtils'

/**
 * Manages subjects, per-mode subject selection, documents, Study Room chat,
 * Quiz Arena drills, and Materials syllabus state for StudyApp.
 */
export default function useStudyWorkspace(isAuthenticated) {
  const [mode, setMode] = useState('study')
  const [subjects, setSubjects] = useState([])
  const [subjectsLoading, setSubjectsLoading] = useState(true)

  // Per-mode selected subject IDs: user must choose a subject first for each mode
  const [modeSubjectIds, setModeSubjectIds] = useState({
    study: null,
    arena: null,
    materials: null,
    summaries: null,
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
  const [wrappingUp, setWrappingUp] = useState(false)
  const [cheatSheet, setCheatSheet] = useState('')
  const [lastSuggestions, setLastSuggestions] = useState([])
  const feedEndRef = useRef(null)
  const priorMessagesRef = useRef([])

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

  // Summaries & Formulas state
  const [summaries, setSummaries] = useState([])
  const [activeSummary, setActiveSummary] = useState(null)
  const [selectedSummaryDocIds, setSelectedSummaryDocIds] = useState([])
  const [summaryMode, setSummaryMode] = useState('summary')
  const [generatingSummary, setGeneratingSummary] = useState(false)

  // Toast notification
  const [toast, setToast] = useState('')
  const toastTimerRef = useRef(null)

  const notify = useCallback((text) => {
    setToast(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 3500)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const currentSubjectId = modeSubjectIds[mode]
  const currentSubject = useMemo(
    () => subjects.find((s) => s._id === currentSubjectId) || null,
    [subjects, currentSubjectId]
  )

  const syllabusTopics = useMemo(
    () => getSubjectTopics(currentSubject),
    [currentSubject]
  )

  const loadSubjects = useCallback(async () => {
    if (!isAuthenticated) {
      setSubjects([])
      setSubjectsLoading(false)
      return
    }
    setSubjectsLoading(true)
    try {
      const res = await api.get('/subjects')
      setSubjects(res.data.subjects || res.data.courses || [])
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
      priorMessagesRef.current = []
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

    if (!isAuthenticated) return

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
        const latest =
          list.find((s) => s.status === 'active' && (s.context?.messages?.length || 0) > 0) ||
          list.find((s) => s.status === 'active') ||
          list[0] ||
          null
        const prior = list
          .filter((s) => !latest || s._id !== latest._id)
          .slice()
          .reverse()
          .flatMap((s) => s.context?.messages || [])
        priorMessagesRef.current = prior
        setActiveSession(latest)
        setMessages([...prior, ...(latest?.context?.messages || [])])
        setCheatSheet(latest?.summary?.cheatSheet || '')
      } else if (activeMode === 'arena') {
        const [quizzesRes, masteryRes] = await Promise.all([
          api.get('/quizzes', { params: { courseId: subject._id, limit: 20 } }),
          api.get(`/mastery/overview/${subject._id}`).catch(() => ({ data: null })),
        ])
        const list = quizzesRes.data.quizzes || []
        const firstQuiz = list[0] || null
        setQuizzes(list)
        setActiveQuiz(firstQuiz)
        setQuizAnswers(buildQuizAnswersMap(firstQuiz))
        setQuizResults(
          firstQuiz?.results?.length
            ? { results: firstQuiz.results, score: firstQuiz.score }
            : null
        )
        setMasteryOverview(masteryRes.data)

        if (readinessRes.data?.hasPyq) {
          try {
            const prioRes = await api.get(`/mastery/exam-priority/${subject._id}`)
            setPriorityTopics(prioRes.data.rankings || prioRes.data.topics || [])
          } catch {
            setPriorityTopics([])
          }
        } else {
          setPriorityTopics([])
        }
      } else if (activeMode === 'summaries') {
        const summariesRes = await api.get('/summaries', {
          params: { courseId: subject._id, limit: 30 },
        })
        const list = summariesRes.data.summaries || []
        setSummaries(list)
        setActiveSummary(list[0] || null)
        const completedDocIds = (docsRes.data.documents || [])
          .filter((d) => d.status === 'completed')
          .map((d) => d._id)
        setSelectedSummaryDocIds((prev) => {
          const valid = prev.filter((id) => completedDocIds.includes(id))
          return valid.length > 0 ? valid : completedDocIds.slice(0, 1)
        })
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Could not load subject workspace.')
    }
  }, [isAuthenticated, notify])

  useEffect(() => {
    loadSubjectWorkspace(currentSubject, mode)
  }, [currentSubject, mode, loadSubjectWorkspace])

  useEffect(() => {
    if (mode !== 'study' || messages.length === 0) return
    window.requestAnimationFrame(() => {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    })
  }, [mode, messages.length])

  const selectSubjectForCurrentMode = useCallback((subject) => {
    setModeSubjectIds((prev) => ({ ...prev, [mode]: subject._id }))
  }, [mode])

  const clearSubjectForCurrentMode = useCallback(() => {
    setModeSubjectIds((prev) => ({ ...prev, [mode]: null }))
  }, [mode])

  const openCreateSubjectModal = useCallback(() => {
    setEditingSubject(null)
    setSubjectFormError('')
    setSubjectModalOpen(true)
  }, [])

  const openEditSubjectModal = useCallback((subject) => {
    setEditingSubject(subject)
    setSubjectFormError('')
    setSubjectModalOpen(true)
  }, [])

  const closeSubjectModal = useCallback(() => {
    setSubjectModalOpen(false)
    setEditingSubject(null)
    setSubjectFormError('')
  }, [])

  const handleSaveSubject = async ({ name, syllabusText }) => {
    if (!isAuthenticated) {
      setSubjectFormError('You must be signed in to manage subjects.')
      return
    }
    setSavingSubject(true)
    setSubjectFormError('')
    try {
      let saved
      if (editingSubject) {
        const res = await api.patch(`/subjects/${editingSubject._id}`, { name, syllabusText })
        saved = res.data.subject || res.data.course
      } else {
        const res = await api.post('/subjects', { name, syllabusText })
        saved = res.data.subject || res.data.course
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
    if (!isAuthenticated) return
    if (!window.confirm(`Delete subject "${subject.name}"?`)) return
    try {
      await api.delete(`/subjects/${subject._id}`)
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
    if (!currentSubject || !isAuthenticated) return
    const clean = syllabusDraft.trim()
    if (!clean) {
      notify('Syllabus text cannot be empty.')
      return
    }
    setSavingSyllabus(true)
    try {
      const res = await api.patch(`/subjects/${currentSubject._id}`, { syllabusText: clean })
      const updated = res.data.subject || res.data.course
      setSubjects((prev) => prev.map((s) => (s._id === updated._id ? updated : s)))
      if (res.data.readiness) {
        setReadiness(res.data.readiness)
      }
      notify('Saved text syllabus.')
    } catch (err) {
      notify(err.response?.data?.error || 'Could not save syllabus.')
    } finally {
      setSavingSyllabus(false)
    }
  }

  const handleUploadPdf = async (type, file) => {
    if (!currentSubject || !file || !isAuthenticated) return
    if (type === 'syllabus') {
      notify('Syllabus must be entered as text, not PDF.')
      return
    }
    setUploadingType(type)
    try {
      const form = new FormData()
      form.append('files', file)
      form.append('courseId', currentSubject._id)
      form.append('type', type)
      const res = await api.post('/documents/upload', form, { timeout: 180000 })
      setDocuments((prev) => [...(res.data.documents || []), ...prev])
      if (res.data.readiness) setReadiness(res.data.readiness)
      notify(`Uploaded ${file.name} (${type.toUpperCase()}) to ${currentSubject.name}.`)
    } catch (err) {
      notify(err.response?.data?.error || 'Failed to upload PDF.')
    } finally {
      setUploadingType(null)
    }
  }

  const handleDeleteDocument = async (doc) => {
    if (!currentSubject || !isAuthenticated) return
    try {
      await api.delete(`/documents/${doc._id}`)
      setDocuments((prev) => prev.filter((d) => d._id !== doc._id))
      const readinessRes = await api.get(`/documents/readiness/${currentSubject._id}`)
      setReadiness(readinessRes.data)
      notify(`Removed ${doc.originalName}.`)
    } catch (err) {
      notify(err.response?.data?.error || 'Could not remove document.')
    }
  }

  const ensureStudySession = async () => {
    if (activeSession) return activeSession
    const createRes = await api.post('/sessions', {
      courseId: currentSubject._id,
      mode: 'study_room',
      title: `${currentSubject.name} Study Session`,
    })
    const created = createRes.data.session
    setActiveSession(created)
    return created
  }

  const handleSendChat = async (event) => {
    event?.preventDefault()
    if (!currentSubject || !isAuthenticated) return
    const text = chatInput.trim()
    if (!text || sendingChat) return

    setChatInput('')
    setSendingChat(true)

    const userMsg = { role: 'user', content: text, timestamp: new Date().toISOString() }
    setMessages((prev) => [...prev, userMsg])

    try {
      const session = await ensureStudySession()
      const chatRes = await api.post(`/sessions/${session._id}/chat`, { message: text })
      setActiveSession(chatRes.data.session)
      setMessages([
        ...priorMessagesRef.current,
        ...(chatRes.data.session?.context?.messages || []),
      ])
      setLastSuggestions(chatRes.data.reply?.suggestions || [])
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
    if (!currentSubject || !isAuthenticated || wrappingUp) return
    setWrappingUp(true)
    try {
      const session = await ensureStudySession()
      const res = await api.post(`/sessions/${session._id}/wrap-up`)
      if (res.data.session) setActiveSession(res.data.session)
      setCheatSheet(res.data.cheatSheet || res.data.response || '')
      notify(`Generated cheat sheet for ${currentSubject.name}.`)
      window.requestAnimationFrame(() => {
        feedEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      })
    } catch (err) {
      notify(err.response?.data?.error || 'Could not generate wrap-up cheat sheet.')
    } finally {
      setWrappingUp(false)
    }
  }

  const handleGenerateQuiz = async () => {
    if (!currentSubject || !isAuthenticated || generatingQuiz) return
    setGeneratingQuiz(true)
    setQuizResults(null)
    setQuizAnswers({})
    try {
      const res = await api.post('/quizzes', {
        courseId: currentSubject._id,
        topicIds: quizTopic.trim() ? [quizTopic.trim()] : [],
        questionCount: 5,
        difficulty: 'mixed',
        source: 'mixed',
      }, { timeout: 120000 })
      const created = res.data.quiz
      setQuizzes((prev) => [created, ...prev])
      setActiveQuiz(created)
      notify(`Generated 5-question drill for ${currentSubject.name}.`)
    } catch (err) {
      notify(
        err.response?.data?.error ||
          'Could not generate quiz. Add a text syllabus for this subject first.'
      )
    } finally {
      setGeneratingQuiz(false)
    }
  }

  const handleSubmitQuiz = async (event) => {
    event.preventDefault()
    if (!currentSubject || !activeQuiz || !isAuthenticated || submittingQuiz) return
    setSubmittingQuiz(true)
    try {
      const answersPayload = (activeQuiz.questions || []).map((q) => ({
        questionId: q.questionId,
        answer: quizAnswers[q.questionId] || '',
      }))
      const res = await api.post(
        `/quizzes/${activeQuiz._id}/submit`,
        { answers: answersPayload },
        { timeout: 120000 }
      )
      setQuizResults(res.data)
      if (res.data.quiz) {
        setActiveQuiz(res.data.quiz)
        setQuizzes((prev) => prev.map((q) => (q._id === res.data.quiz._id ? res.data.quiz : q)))
        if (res.data.alreadySubmitted) {
          setQuizAnswers(buildQuizAnswersMap(res.data.quiz))
        }
      }
      const [masteryRes, prioRes] = await Promise.all([
        api.get(`/mastery/overview/${currentSubject._id}`).catch(() => ({ data: null })),
        api.get(`/mastery/exam-priority/${currentSubject._id}`).catch(() => ({ data: null })),
      ])
      if (masteryRes.data) {
        setMasteryOverview(masteryRes.data)
      }
      if (prioRes.data) {
        setPriorityTopics(prioRes.data.rankings || prioRes.data.topics || [])
      }
      notify(`Graded ${currentSubject.name} drill.`)
    } catch (err) {
      if (err.response?.status === 409) {
        try {
          const existing = await api.get(`/quizzes/${activeQuiz._id}`)
          const quiz = existing.data.quiz
          if (quiz) {
            setActiveQuiz(quiz)
            setQuizzes((prev) => prev.map((q) => (q._id === quiz._id ? quiz : q)))
            setQuizAnswers(buildQuizAnswersMap(quiz))
            setQuizResults(
              quiz.results?.length ? { results: quiz.results, score: quiz.score ?? 0 } : null
            )
            notify('Loaded previously graded quiz results.')
            return
          }
        } catch {
          // fall through to generic error toast
        }
      }
      notify(err.response?.data?.error || 'Could not grade quiz.')
    } finally {
      setSubmittingQuiz(false)
    }
  }

  const selectPastQuiz = useCallback((quiz) => {
    setActiveQuiz(quiz)
    setQuizAnswers(buildQuizAnswersMap(quiz))
    setQuizResults(
      quiz.results?.length ? { results: quiz.results, score: quiz.score } : null
    )
  }, [])

  const updateQuizAnswer = useCallback((questionId, value) => {
    setQuizAnswers((prev) => ({ ...prev, [questionId]: value }))
  }, [])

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

  const toggleSummaryDocId = (docId) => {
    setSelectedSummaryDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    )
  }

  const selectAllSummaryDocs = (docIds) => {
    setSelectedSummaryDocIds(docIds)
  }

  const clearSummaryDocs = () => {
    setSelectedSummaryDocIds([])
  }

  const handleGenerateSummary = async () => {
    if (!currentSubject || !isAuthenticated || generatingSummary) return
    if (selectedSummaryDocIds.length === 0) {
      notify('Select at least one uploaded PDF first.')
      return
    }
    setGeneratingSummary(true)
    try {
      const res = await api.post(
        '/summaries',
        {
          courseId: currentSubject._id,
          mode: summaryMode,
          documentIds: selectedSummaryDocIds,
        },
        { timeout: 120000 }
      )
      const created = res.data.summary
      setSummaries((prev) => [created, ...prev])
      setActiveSummary(created)
      notify(
        summaryMode === 'formulas'
          ? `Generated formula sheet for ${selectedSummaryDocIds.length} PDF(s).`
          : `Generated summary for ${selectedSummaryDocIds.length} PDF(s).`
      )
    } catch (err) {
      notify(
        err.response?.data?.error ||
          'Could not generate summary. Make sure your selected PDFs finished indexing.'
      )
    } finally {
      setGeneratingSummary(false)
    }
  }

  const handleDeleteSummary = async (summaryId) => {
    if (!isAuthenticated || !summaryId) return
    try {
      await api.delete(`/summaries/${summaryId}`)
      setSummaries((prev) => {
        const next = prev.filter((s) => s._id !== summaryId)
        setActiveSummary((curr) => (curr?._id === summaryId ? next[0] || null : curr))
        return next
      })
      notify('Summary deleted.')
    } catch (err) {
      notify(err.response?.data?.error || 'Could not delete summary.')
    }
  }

  return {
    mode,
    setMode,
    subjects,
    subjectsLoading,
    currentSubject,
    syllabusTopics,
    selectSubjectForCurrentMode,
    clearSubjectForCurrentMode,

    subjectModalOpen,
    editingSubject,
    savingSubject,
    subjectFormError,
    openCreateSubjectModal,
    openEditSubjectModal,
    closeSubjectModal,
    handleSaveSubject,
    handleDeleteSubject,

    documents,
    readiness,
    uploadingType,
    handleUploadPdf,
    handleDeleteDocument,

    messages,
    chatInput,
    setChatInput,
    sendingChat,
    wrappingUp,
    cheatSheet,
    lastSuggestions,
    feedEndRef,
    handleSendChat,
    handleWrapUp,

    quizzes,
    activeQuiz,
    quizAnswers,
    quizResults,
    quizTopic,
    setQuizTopic,
    generatingQuiz,
    submittingQuiz,
    priorityTopics,
    masteryOverview,
    handleGenerateQuiz,
    handleSubmitQuiz,
    selectPastQuiz,
    updateQuizAnswer,
    handoffMistakesToStudyRoom,

    syllabusDraft,
    setSyllabusDraft,
    savingSyllabus,
    handleSaveSyllabusText,

    summaries,
    activeSummary,
    setActiveSummary,
    selectedSummaryDocIds,
    summaryMode,
    setSummaryMode,
    generatingSummary,
    toggleSummaryDocId,
    selectAllSummaryDocs,
    clearSummaryDocs,
    handleGenerateSummary,
    handleDeleteSummary,

    toast,
  }
}
