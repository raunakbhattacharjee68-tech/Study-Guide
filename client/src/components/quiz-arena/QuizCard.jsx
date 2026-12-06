export default function QuizCard({ question, choices = [], selected, onSelect }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-900">{question}</p>
      <ul className="mt-3 space-y-2">
        {choices.map((choice) => (
          <li key={choice.id}>
            <button
              type="button"
              onClick={() => onSelect?.(choice.id)}
              className={`w-full rounded-md border px-3 py-2 text-left text-sm ${selected === choice.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200'}`}
            >
              {choice.label}
            </button>
          </li>
        ))}
      </ul>
    </article>
  )
}
