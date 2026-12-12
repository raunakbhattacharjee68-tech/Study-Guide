import { ArrowRight } from 'lucide-react'
import AutoGrowTextarea from '../common/AutoGrowTextarea'

/**
 * Exam & Quiz Arena mode: 5-question drills, instant Verifier grading, mastery & priority topics.
 */
export default function QuizArenaView({
  currentSubject,
  readiness,
  quizTopic,
  onChangeQuizTopic,
  generatingQuiz,
  onGenerateQuiz,
  activeQuiz,
  quizAnswers,
  onChangeAnswer,
  quizResults,
  submittingQuiz,
  onSubmitQuiz,
  onHandoffMistakes,
  masteryOverview,
  priorityTopics,
  syllabusTopics,
  quizzes,
  onSelectQuiz,
}) {
  return (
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
                <b>{currentSubject.name}</b> in Materials &amp; Syllabus to generate AI quizzes.
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="field-input"
              style={{ flex: 1, minWidth: 200 }}
              value={quizTopic}
              onChange={(e) => onChangeQuizTopic(e.target.value)}
              placeholder={`Optional focus topic in ${currentSubject.name}...`}
            />
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={onGenerateQuiz}
              disabled={generatingQuiz}
            >
              {generatingQuiz ? 'Generating...' : 'Generate drill'}
            </button>
          </div>

          {activeQuiz ? (
            <form onSubmit={onSubmitQuiz} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(activeQuiz.questions || []).map((q, idx) => {
                const graded = quizResults?.results?.find((r) => r.questionId === q.questionId)
                return (
                  <div className="quiz-q" key={q.questionId || idx}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <b style={{ fontSize: 15 }}>Q{idx + 1}. {q.question}</b>
                      {q.topicIds?.[0] && <span className="tag-mono">{q.topicIds[0]}</span>}
                    </div>
                    <AutoGrowTextarea
                      className="field-textarea"
                      rows={2}
                      maxHeight={240}
                      placeholder="Write your answer..."
                      value={quizAnswers[q.questionId] || ''}
                      onChange={(e) => onChangeAnswer(q.questionId, e.target.value)}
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
                    onClick={onHandoffMistakes}
                  >
                    Discuss mistakes in Study Room <ArrowRight size={14} className="btn-arrow" />
                  </button>
                ) : (
                  <span />
                )}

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
                  onClick={() => onChangeQuizTopic(item.topic || item.topic_name || '')}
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
                  onClick={() => onChangeQuizTopic(topic)}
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
                  onClick={() => onSelectQuiz(qz)}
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
  )
}
