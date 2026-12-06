import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import api from '../../services/api'
import pythonApi from '../../services/api'
import {
  Loader2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flag,
  Clock,
  Target,
  RefreshCw,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { KatexRenderer } from '../../components/ui/KatexRenderer'
import clsx from 'clsx'

const QUESTION_TYPES = {
  mcq: 'Multiple Choice',
  true_false: 'True/False',
  short_answer: 'Short Answer',
  numerical: 'Numerical',
  proof: 'Proof',
  code: 'Code',
}

export default function QuizArena() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const courseId = searchParams.get('courseId')
  const sessionId = searchParams.get('sessionId')
  const quizId = searchParams.get('quizId')

  const [quiz, setQuiz] = useState(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [timeRemaining, setTimeRemaining] = useState(null)
  const [showResults, setShowResults] = useState(false)

  const currentQuestion = quiz?.questions?.[currentQuestionIndex]
  const progress = quiz?.questions ? ((currentQuestionIndex + 1) / quiz.questions.length) * 100 : 0

  useEffect(() => {
    if (quizId) {
      loadQuiz(quizId)
    } else if (courseId && !sessionId) {
      generateQuiz()
    } else if (sessionId) {
      loadSessionQuiz(sessionId)
    }
  }, [quizId, courseId, sessionId])

  useEffect(() => {
    if (quiz?.timeLimit && !submitted && !showResults) {
      const timer = setInterval(() => {
        setTimeRemaining(prev => {
          if (prev <= 1) {
            clearInterval(timer)
            handleSubmit()
            return 0
          }
          return prev - 1
        })
      }, 1000)
      return () => clearInterval(timer)
    }
  }, [quiz?.timeLimit, submitted, showResults])

  const loadQuiz = async (id) => {
    setLoading(true)
    try {
      const res = await api.get(`/quizzes/${id}`)
      setQuiz(res.data.quiz)
      if (res.data.quiz.timeLimit) {
        setTimeRemaining(res.data.quiz.timeLimit * 60)
      }
    } catch (error) {
      console.error('Failed to load quiz:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadSessionQuiz = async (id) => {
    setLoading(true)
    try {
      const res = await api.get(`/sessions/${id}`)
      if (res.data.session.context?.quizId) {
        await loadQuiz(res.data.session.context.quizId)
      }
    } catch (error) {
      console.error('Failed to load session quiz:', error)
    } finally {
      setLoading(false)
    }
  }

  const generateQuiz = async () => {
    setGenerating(true)
    try {
      const res = await api.post('/quizzes', {
        courseId,
        questionCount: 10,
        difficulty: 'mixed',
        source: 'mixed',
      })
      const newQuizId = res.data.quiz._id
      navigate(`/quiz-arena?courseId=${courseId}&quizId=${newQuizId}`, { replace: true })
    } catch (error) {
      console.error('Failed to generate quiz:', error)
    } finally {
      setGenerating(false)
    }
  }

  const handleAnswerChange = (questionId, answer) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }))
  }

  const handleSubmit = useCallback(async () => {
    if (!quiz?._id) return

    setLoading(true)
    try {
      const res = await api.post(`/quizzes/${quiz._id}/submit`, {
        answers: Object.entries(answers).map(([questionId, answer]) => ({
          questionId,
          answer,
        })),
      })

      setResults(res.data)
      setSubmitted(true)
      setShowResults(true)
    } catch (error) {
      console.error('Failed to submit quiz:', error)
    } finally {
      setLoading(false)
    }
  }, [quiz?._id, answers])

  const handleNext = () => {
    if (currentQuestionIndex < quiz.questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1)
    }
  }

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1)
    }
  }

  const handleRetake = () => {
    setAnswers({})
    setSubmitted(false)
    setResults(null)
    setShowResults(false)
    setCurrentQuestionIndex(0)
    if (quiz?.timeLimit) {
      setTimeRemaining(quiz.timeLimit * 60)
    }
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const renderQuestionContent = (content) => (
    <KatexRenderer>
      <ReactMarkdown>{content}</ReactMarkdown>
    </KatexRenderer>
  )

  if (loading || generating) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-primary-500 mx-auto mb-4" />
          <p className="text-secondary-600 dark:text-secondary-400">
            {generating ? 'Generating your quiz...' : 'Loading quiz...'}
          </p>
        </div>
      </div>
    )
  }

  if (!quiz) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)] text-center">
        <div>
          <Sparkles className="w-16 h-16 text-secondary-300 dark:text-secondary-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-secondary-900 dark:text-white">No quiz found</h3>
          <p className="text-secondary-500 dark:text-secondary-400 mt-2">Select a course to generate a quiz</p>
        </div>
      </div>
    )
  }

  if (showResults && results) {
    return (
      <div className="h-[calc(100vh-8rem)] overflow-y-auto">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Score header */}
          <div className="text-center">
            <div className={clsx(
              'inline-flex items-center justify-center w-24 h-24 rounded-full mb-4',
              results.score >= 0.7 ? 'bg-green-100 dark:bg-green-900/30' :
              results.score >= 0.5 ? 'bg-yellow-100 dark:bg-yellow-900/30' :
              'bg-red-100 dark:bg-red-900/30'
            )}>
              <span className={clsx(
                'text-3xl font-bold',
                results.score >= 0.7 ? 'text-green-600 dark:text-green-400' :
                results.score >= 0.5 ? 'text-yellow-600 dark:text-yellow-400' :
                'text-red-600 dark:text-red-400'
              )}>
                {Math.round(results.score * 100)}%
              </span>
            </div>
            <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
              {results.score >= 0.7 ? 'Great job!' : results.score >= 0.5 ? 'Good effort!' : 'Keep practicing!'}
            </h2>
            <p className="text-secondary-500 dark:text-secondary-400 mt-1">
              {results.results?.filter(r => r.isCorrect).length || 0} out of {quiz.questions.length} correct
            </p>
          </div>

          {/* Question review */}
          <div className="space-y-4">
            {quiz.questions.map((question, index) => {
              const result = results.results?.find(r => r.questionId === question.questionId)
              const isCorrect = result?.isCorrect

              return (
                <div
                  key={question.questionId}
                  className={clsx(
                    'bg-white dark:bg-secondary-800 rounded-xl border p-5',
                    isCorrect ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800'
                  )}
                >
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-sm font-medium text-secondary-500 dark:text-secondary-400">
                      Question {index + 1} · {QUESTION_TYPES[question.type] || question.type}
                    </span>
                    <div className="flex items-center gap-2">
                      {isCorrect ? (
                        <CheckCircle className="w-5 h-5 text-green-500" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  </div>

                  <div className="prose prose-sm dark:prose-invert max-w-none mb-3">
                    {renderQuestionContent(question.question)}
                  </div>

                  {/* Options for MCQ */}
                  {question.type === 'mcq' && question.options && (
                    <div className="space-y-2 mb-3">
                      {question.options.map((option, optIndex) => {
                        const isUserAnswer = answers[question.questionId] === optIndex
                        const isCorrectAnswer = question.correctAnswer === optIndex

                        return (
                          <div
                            key={optIndex}
                            className={clsx(
                              'flex items-center gap-2 p-3 rounded-lg border',
                              isCorrectAnswer ? 'bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-800' :
                              isUserAnswer && !isCorrectAnswer ? 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800' :
                              'border-secondary-200 dark:border-secondary-700'
                            )}
                          >
                            <span className="w-6 h-6 rounded-full border flex items-center justify-center text-sm font-medium">
                              {isCorrectAnswer ? (
                                <CheckCircle className="w-4 h-4 text-green-500" />
                              ) : isUserAnswer ? (
                                <XCircle className="w-4 h-4 text-red-500" />
                              ) : (
                                String.fromCharCode(65 + optIndex)
                              )}
                            </span>
                            <span className="text-secondary-700 dark:text-secondary-300">{option}</span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Explanation */}
                  {(result?.explanation || question.explanation) && (
                    <details className="group">
                      <summary className="flex items-center gap-2 text-sm font-medium text-secondary-600 dark:text-secondary-400 cursor-pointer">
                        <AlertTriangle className="w-4 h-4" />
                        Explanation
                        <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-3 p-3 bg-secondary-50 dark:bg-secondary-900/50 rounded-lg text-sm text-secondary-700 dark:text-secondary-300">
                        {renderQuestionContent(result?.explanation || question.explanation)}
                      </div>
                    </details>
                  )}

                  {/* Citation */}
                  {result?.citation && (
                    <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg">
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Source Citation</p>
                      <p className="text-xs text-blue-600 dark:text-blue-300 mt-1">
                        Document: {result.citation.documentId} · Page: {result.citation.pageNumber}
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4 border-t border-secondary-200 dark:border-secondary-700">
            <button
              onClick={handleRetake}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Retake Quiz
            </button>
            <button
              onClick={() => navigate('/study-room', { state: { quizResults: results } })}
              className="flex items-center justify-center gap-2 px-6 py-3 border border-secondary-300 dark:border-secondary-600 text-secondary-700 dark:text-secondary-300 rounded-lg hover:bg-secondary-50 dark:hover:bg-secondary-800 font-medium transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Discuss Mistakes
            </button>
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center justify-center gap-2 px-6 py-3 border border-secondary-300 dark:border-secondary-600 text-secondary-700 dark:text-secondary-300 rounded-lg hover:bg-secondary-50 dark:hover:bg-secondary-800 font-medium transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4 pb-4 border-b border-secondary-200 dark:border-secondary-700">
        <div>
          <h1 className="text-xl font-bold text-secondary-900 dark:text-white">Quiz Arena</h1>
          <p className="text-sm text-secondary-500 dark:text-secondary-400">
            Question {currentQuestionIndex + 1} of {quiz.questions.length}
          </p>
        </div>
        <div className="flex items-center gap-4">
          {quiz.timeLimit && (
            <div className={clsx(
              'flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-lg',
              timeRemaining <= 60 ? 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400' :
              'bg-secondary-100 dark:bg-secondary-800 text-secondary-700 dark:text-secondary-300'
            )}>
              <Clock className="w-5 h-5" />
              {formatTime(timeRemaining)}
            </div>
          )}
          <div className="w-48 h-2 bg-secondary-200 dark:bg-secondary-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Question */}
      {currentQuestion && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-3xl mx-auto">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2 py-1 text-xs font-medium bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 rounded">
                  {QUESTION_TYPES[currentQuestion.type] || currentQuestion.type}
                </span>
                {currentQuestion.difficulty && (
                  <span className={clsx(
                    'px-2 py-1 text-xs font-medium rounded',
                    currentQuestion.difficulty === 'easy' ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400' :
                    currentQuestion.difficulty === 'medium' ? 'bg-yellow-50 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400' :
                    'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                  )}>
                    {currentQuestion.difficulty}
                  </span>
                )}
              </div>

              <div className="prose prose-lg dark:prose-invert max-w-none">
                {renderQuestionContent(currentQuestion.question)}
              </div>
            </div>

            {/* Answer input based on type */}
            <div className="space-y-4">
              {currentQuestion.type === 'mcq' && currentQuestion.options && (
                <div className="space-y-2">
                  {currentQuestion.options.map((option, index) => {
                    const isSelected = answers[currentQuestion.questionId] === index
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleAnswerChange(currentQuestion.questionId, index)}
                        className={clsx(
                          'w-full flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all',
                          isSelected
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                            : 'border-secondary-200 dark:border-secondary-700 hover:border-primary-300 dark:hover:border-primary-700'
                        )}
                      >
                        <div className={clsx(
                          'w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                          isSelected ? 'border-primary-500 bg-primary-500 text-white' : 'border-secondary-300 dark:border-secondary-600'
                        )}>
                          {isSelected && <CheckCircle className="w-5 h-5" />}
                          {!isSelected && String.fromCharCode(65 + index)}
                        </div>
                        <span className="text-secondary-700 dark:text-secondary-300">{option}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {['short_answer', 'numerical', 'proof'].includes(currentQuestion.type) && (
                <textarea
                  value={answers[currentQuestion.questionId] || ''}
                  onChange={(e) => handleAnswerChange(currentQuestion.questionId, e.target.value)}
                  placeholder={
                    currentQuestion.type === 'proof'
                      ? 'Write your proof here...'
                      : currentQuestion.type === 'numerical'
                      ? 'Enter your numerical answer...'
                      : 'Type your answer here...'
                  }
                  className="w-full min-h-[120px] p-4 border border-secondary-300 dark:border-secondary-600 rounded-xl bg-white dark:bg-secondary-900 text-secondary-900 dark:text-white placeholder-secondary-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-y font-mono"
                />
              )}

              {currentQuestion.type === 'true_false' && (
                <div className="flex gap-4">
                  {['True', 'False'].map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleAnswerChange(currentQuestion.questionId, option)}
                      className={clsx(
                        'flex-1 py-4 px-6 rounded-xl border-2 font-medium text-lg transition-all',
                        answers[currentQuestion.questionId] === option
                          ? 'border-primary-500 bg-primary-500 text-white'
                          : 'border-secondary-200 dark:border-secondary-700 hover:border-primary-300 dark:hover:border-primary-700'
                      )}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <div className="border-t border-secondary-200 dark:border-secondary-700 p-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button
            onClick={handlePrevious}
            disabled={currentQuestionIndex === 0}
            className="flex items-center gap-2 px-4 py-2 border border-secondary-300 dark:border-secondary-600 text-secondary-700 dark:text-secondary-300 rounded-lg hover:bg-secondary-50 dark:hover:bg-secondary-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex items-center gap-2">
            {quiz.questions.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentQuestionIndex(index)}
                className={clsx(
                  'w-8 h-8 rounded-lg text-sm font-medium transition-colors',
                  index === currentQuestionIndex
                    ? 'bg-primary-500 text-white'
                    : answers[quiz.questions[index]?.questionId] !== undefined
                    ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                    : 'bg-secondary-100 dark:bg-secondary-800 text-secondary-600 dark:text-secondary-400 hover:bg-secondary-200 dark:hover:bg-secondary-700'
                )}
              >
                {index + 1}
              </button>
            ))}
          </div>

          {currentQuestionIndex === quiz.questions.length - 1 ? (
            <button
              onClick={handleSubmit}
              disabled={loading || Object.keys(answers).length === 0}
              className="flex items-center gap-2 px-6 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Submit Quiz
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleNext}
              className="flex items-center gap-2 px-6 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium transition-colors"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}