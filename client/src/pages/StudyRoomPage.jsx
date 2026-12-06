import { useState } from 'react'
import ModeSwitcher from '../components/layout/ModeSwitcher'
import ChatFeed from '../components/study-room/ChatFeed'
import CitationDrawer from '../components/study-room/CitationDrawer'
import SummaryModal from '../components/study-room/SummaryModal'
import { streamStudyRoom } from '../api/aiStreamClient'
import { parseCitations } from '../utils/citationParser'

export default function StudyRoomPage() {
  const [mode, setMode] = useState('tutor')
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [citations, setCitations] = useState([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [summary, setSummary] = useState('')

  async function handleSend(event) {
    event.preventDefault()
    const content = draft.trim()
    if (!content) return
    const userMessage = { id: crypto.randomUUID(), role: 'user', content }
    const assistant = { id: crypto.randomUUID(), role: 'assistant', content: '' }
    setMessages((prev) => [...prev, userMessage, assistant])
    setDraft('')

    const stream = await streamStudyRoom({ mode, message: content })
    for await (const eventData of stream) {
      if (eventData.token) {
        assistant.content += eventData.token
        setMessages((prev) => prev.map((item) => (item.id === assistant.id ? { ...assistant } : item)))
      }
      if (eventData.summary) setSummary(eventData.summary)
      if (eventData.citations) setCitations(eventData.citations)
    }
    const parsed = parseCitations(assistant.content)
    if (parsed.length) {
      setCitations(parsed)
      setDrawerOpen(true)
    }
  }

  return (
    <main className="flex h-full min-h-[70vh] flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <ModeSwitcher mode={mode} onChange={setMode} />
        <button type="button" onClick={() => setSummaryOpen(true)} className="text-sm text-slate-600">
          Summary
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <ChatFeed messages={messages} />
          <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-200 p-3">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Ask the study room" />
            <button type="submit" className="rounded-md bg-slate-900 px-3 py-2 text-sm text-white">Send</button>
          </form>
        </div>
        <CitationDrawer open={drawerOpen} citations={citations} onClose={() => setDrawerOpen(false)} />
      </div>
      <SummaryModal open={summaryOpen} summary={summary} onClose={() => setSummaryOpen(false)} />
    </main>
  )
}
