import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import useStudyWorkspace from '../hooks/useStudyWorkspace'
import SubjectSelector, { SubjectFormModal } from '../components/common/SubjectSelector'
import WorkspaceSidebar from '../components/study-app/WorkspaceSidebar'
import WorkspaceHeader from '../components/study-app/WorkspaceHeader'
import StudyRoomView from '../components/study-app/StudyRoomView'
import QuizArenaView from '../components/study-app/QuizArenaView'
import MaterialsView from '../components/study-app/MaterialsView'
import SummariesView from '../components/study-app/SummariesView'
import { MODE_META } from '../components/study-app/studyUtils'

export default function StudyApp() {
  const { user, isAuthenticated, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const ws = useStudyWorkspace(isAuthenticated)

  const renderActiveMode = () => {
    if (!ws.currentSubject) {
      return (
        <SubjectSelector
          modeTitle={MODE_META[ws.mode].title}
          modeDescription={`Select a subject first to enter ${MODE_META[ws.mode].title}. Syllabi, notes, chats, quizzes, and mastery are stored separately per subject.`}
          subjects={ws.subjects}
          loading={ws.subjectsLoading}
          onSelect={ws.selectSubjectForCurrentMode}
          onCreateClick={ws.openCreateSubjectModal}
          onEditSubject={ws.openEditSubjectModal}
          onDeleteSubject={ws.handleDeleteSubject}
        />
      )
    }

    if (ws.mode === 'study') {
      return (
        <StudyRoomView
          currentSubject={ws.currentSubject}
          readiness={ws.readiness}
          messages={ws.messages}
          syllabusTopics={ws.syllabusTopics}
          lastSuggestions={ws.lastSuggestions}
          cheatSheet={ws.cheatSheet}
          chatInput={ws.chatInput}
          sendingChat={ws.sendingChat}
          feedEndRef={ws.feedEndRef}
          documents={ws.documents}
          uploadingType={ws.uploadingType}
          onChangeChatInput={ws.setChatInput}
          onSendChat={ws.handleSendChat}
          onOpenMaterials={() => ws.setMode('materials')}
          onEditSubject={() => ws.openEditSubjectModal(ws.currentSubject)}
          onUploadPdf={ws.handleUploadPdf}
        />
      )
    }

    if (ws.mode === 'arena') {
      return (
        <QuizArenaView
          currentSubject={ws.currentSubject}
          readiness={ws.readiness}
          quizTopic={ws.quizTopic}
          onChangeQuizTopic={ws.setQuizTopic}
          generatingQuiz={ws.generatingQuiz}
          onGenerateQuiz={ws.handleGenerateQuiz}
          activeQuiz={ws.activeQuiz}
          quizAnswers={ws.quizAnswers}
          onChangeAnswer={ws.updateQuizAnswer}
          quizResults={ws.quizResults}
          submittingQuiz={ws.submittingQuiz}
          onSubmitQuiz={ws.handleSubmitQuiz}
          onHandoffMistakes={ws.handoffMistakesToStudyRoom}
          masteryOverview={ws.masteryOverview}
          priorityTopics={ws.priorityTopics}
          syllabusTopics={ws.syllabusTopics}
          quizzes={ws.quizzes}
          onSelectQuiz={ws.selectPastQuiz}
        />
      )
    }

    if (ws.mode === 'summaries') {
      return (
        <SummariesView
          currentSubject={ws.currentSubject}
          documents={ws.documents}
          summaries={ws.summaries}
          activeSummary={ws.activeSummary}
          onSelectSummary={ws.setActiveSummary}
          selectedDocIds={ws.selectedSummaryDocIds}
          onToggleDocId={ws.toggleSummaryDocId}
          onSelectAllDocs={ws.selectAllSummaryDocs}
          onClearDocs={ws.clearSummaryDocs}
          summaryMode={ws.summaryMode}
          onChangeSummaryMode={ws.setSummaryMode}
          generatingSummary={ws.generatingSummary}
          onGenerateSummary={ws.handleGenerateSummary}
          onDeleteSummary={ws.handleDeleteSummary}
          onOpenMaterials={() => ws.setMode('materials')}
        />
      )
    }

    return (
      <MaterialsView
        currentSubject={ws.currentSubject}
        syllabusDraft={ws.syllabusDraft}
        onChangeSyllabusDraft={ws.setSyllabusDraft}
        savingSyllabus={ws.savingSyllabus}
        onSaveSyllabus={ws.handleSaveSyllabusText}
        uploadingType={ws.uploadingType}
        onUploadPdf={ws.handleUploadPdf}
        readiness={ws.readiness}
        documents={ws.documents}
        onDeleteDocument={ws.handleDeleteDocument}
      />
    )
  }

  return (
    <div className="ws-shell">
      <WorkspaceSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        subjects={ws.subjects}
        currentSubject={ws.currentSubject}
        mode={ws.mode}
        onSelectSubject={ws.selectSubjectForCurrentMode}
        onSelectMode={ws.setMode}
        onAddSubject={ws.openCreateSubjectModal}
        user={user}
        onLogout={logout}
      />

      <main className="ws-main">
        <WorkspaceHeader
          currentSubject={ws.currentSubject}
          mode={ws.mode}
          onSelectMode={ws.setMode}
          onOpenSidebar={() => setSidebarOpen(true)}
          onChangeSubject={ws.clearSubjectForCurrentMode}
          onWrapUp={ws.handleWrapUp}
          wrappingUp={ws.wrappingUp}
          onGenerateQuiz={ws.handleGenerateQuiz}
          generatingQuiz={ws.generatingQuiz}
        >
          {renderActiveMode()}
        </WorkspaceHeader>
      </main>

      {ws.subjectModalOpen && (
        <SubjectFormModal
          initialSubject={ws.editingSubject}
          saving={ws.savingSubject}
          error={ws.subjectFormError}
          onSave={ws.handleSaveSubject}
          onClose={ws.closeSubjectModal}
        />
      )}

      {ws.toast && <div className="ws-toast" role="status">{ws.toast}</div>}
    </div>
  )
}
