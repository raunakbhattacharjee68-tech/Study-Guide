import { useState } from 'react'
import PYQPriorityBoard from '../components/quiz-arena/PYQPriorityBoard'
import QuizCard from '../components/quiz-arena/QuizCard'
import InstantGrader from '../components/quiz-arena/InstantGrader'
import { masteryApi } from '../api/gatewayClient'
import { streamQuiz } from '../api/aiStreamClient'

export default function QuizArenaPage({ courseId }) {
  const [priority, setPriority] = useState([])
  const [question, setQuestion] = useState(null)
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState(null)

  async function loadPriority() {
    if (!courseId) return
    const { data } = await masteryApi.pyqPriority(courseId)
    setPriority(data.items || data || [])
  }

  async function startDrill() {
    setResult(null)
    setSelected(null)
    let next = null
    const stream = await streamQuiz({ courseId, mode: 'drill' })
    for await (const eventData of stream) {
      if (eventData.question) next = eventData.question
      if (eventData.grade) setResult(eventData.grade)
    }
    if (next) setQuestion(next)
  }

  return (
    <main className="grid gap-4 p-6 lg:grid-cols-[280px_1fr]">
      <div className="space-y-3">
        <button type="button" onClick={loadPriority} className="text-sm text-slate-700 underline">Refresh PYQ board</button>
        <PYQPriorityBoard items={priority} />
      </div>
      <div className="space-y-4">
        <button type="button" onClick={startDrill} className="rounded-md bg-slate-900 px-3 py-2 text-sm text-white">Start drill</button>
        {question && (
          <QuizCard question={question.prompt} choices={question.choices} selected={selected} onSelect={setSelected} />
        )}
        <InstantGrader result={result} />
      </div>
    </main>
  )
}
