import { Check, Loader2, Pencil, Send, Upload, X } from 'lucide-react'
import MarkdownMathRenderer from '../common/MarkdownMathRenderer'
import AutoGrowTextarea from '../common/AutoGrowTextarea'
import CitationPill from './CitationPill'
import { formatMessageBlocks } from './studyUtils'

const CHECK_UNDERSTANDING_RE = /^\*{0,2}Check your understanding:\*{0,2}\s*/i

function ChatMessageItem({ msg }) {
  const isUser = msg.role === 'user'
  const agentLabel = msg.agent || 'tutor'
  const showMode = msg.metadata?.mode && msg.metadata.mode !== agentLabel
  const { blocks, trailingCitations } = isUser
    ? { blocks: [{ text: msg.content, citations: [] }], trailingCitations: [] }
    : formatMessageBlocks(msg)

  const contentBlocks = []
  let checkQuestionBlock = null
  for (const block of blocks) {
    if (!isUser && CHECK_UNDERSTANDING_RE.test(block.text)) {
      checkQuestionBlock = {
        ...block,
        text: block.text.replace(CHECK_UNDERSTANDING_RE, '').trim(),
      }
    } else {
      contentBlocks.push(block)
    }
  }

  return (
    <div className={`chat-msg ${isUser ? 'chat-msg--user' : 'chat-msg--assistant'}`}>
      {!isUser && (
        <div className="chat-agent-tag">
          {agentLabel}
          {showMode ? ` · ${msg.metadata.mode}` : ''}
        </div>
      )}
      <div className="chat-blocks">
        {contentBlocks.map((block, bIdx) => (
          <div className="chat-block" key={bIdx}>
            <MarkdownMathRenderer content={block.text} />
            {block.citations.length > 0 && (
              <div className="chat-block-citations">
                {block.citations.map((c, cIdx) => (
                  <CitationPill key={cIdx} citation={c} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {checkQuestionBlock && (
        <div className="chat-check-understanding">
          <div className="chat-check-understanding-label">Check your understanding</div>
          <div className="chat-check-understanding-body">
            <MarkdownMathRenderer content={checkQuestionBlock.text} />
          </div>
        </div>
      )}
      {trailingCitations.length > 0 && (
        <div className="chat-citations">
          <span className="chat-citations-label">Sources</span>
          <div className="chat-citations-list">
            {trailingCitations.map((c, cIdx) => (
              <CitationPill key={cIdx} citation={c} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function DocumentStatusIcon({ status }) {
  if (status === 'completed') {
    return <Check size={15} style={{ color: 'var(--p-ok)' }} />
  }
  if (status === 'failed') {
    return <X size={15} style={{ color: 'var(--p-err)' }} />
  }
  return <Loader2 size={15} className="spin" style={{ color: 'var(--p-muted)' }} />
}

/**
 * Study Room mode: cited AI chat feed, cheat-sheet wrap-up, and subject notes sidebar.
 */
export default function StudyRoomView({
  currentSubject,
  readiness,
  messages,
  syllabusTopics,
  lastSuggestions,
  cheatSheet,
  chatInput,
  sendingChat,
  feedEndRef,
  documents,
  uploadingType,
  onChangeChatInput,
  onSendChat,
  onOpenMaterials,
  onEditSubject,
  onUploadPdf,
}) {
  const notesDocs = documents.filter((d) => d.type === 'notes')

  return (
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
            onClick={onOpenMaterials}
          >
            Manage notes
          </button>
        </div>

        {readiness && !readiness.mode1Ready && (
          <div className="alert-box alert-box--warn" style={{ margin: '14px 20px 0' }}>
            <span>
              Upload at least one Lecture Notes PDF for <b>{currentSubject.name}</b> in
              Materials &amp; Syllabus to unlock grounded AI responses.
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
                      onClick={() => onChangeChatInput(`Explain ${topic} in ${currentSubject.name}`)}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg, idx) => (
              <ChatMessageItem key={`${msg.timestamp || idx}-${idx}`} msg={msg} />
            ))
          )}

          {lastSuggestions.length > 0 && (
            <div className="chat-suggestions-wrap">
              <div className="chat-suggestions-label">You might wonder</div>
              <div className="chat-suggestions">
                {lastSuggestions.map((s, i) => (
                  <button
                    type="button"
                    key={i}
                    className="chip-btn"
                    onClick={() => onChangeChatInput(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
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

        <form className="chat-composer" onSubmit={onSendChat}>
          <AutoGrowTextarea
            rows={1}
            maxHeight={200}
            placeholder={`Ask about ${currentSubject.name}...`}
            value={chatInput}
            onChange={(e) => onChangeChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onSendChat(e)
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
              onClick={onEditSubject}
            >
              <Pencil size={14} />
            </button>
          </div>
          <div
            style={{
              padding: 16,
              fontSize: 14,
              color: 'var(--p-muted)',
              whiteSpace: 'pre-wrap',
              maxHeight: 220,
              overflowY: 'auto',
            }}
          >
            {currentSubject.syllabusText || 'No syllabus text entered.'}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head">
            <h3>Notes ({notesDocs.length})</h3>
            <label className="btn btn--secondary btn--sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {uploadingType === 'notes' ? '...' : 'Upload PDF'}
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
          </div>
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {notesDocs.length === 0 ? (
              <span style={{ fontSize: 14, color: 'var(--p-muted)' }}>
                No lecture notes uploaded for this subject yet.
              </span>
            ) : (
              notesDocs.map((doc) => (
                <div className="doc-row" key={doc._id}>
                  <div>
                    <b>{doc.originalName}</b>
                    <small>{doc.status}</small>
                  </div>
                  <DocumentStatusIcon status={doc.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
