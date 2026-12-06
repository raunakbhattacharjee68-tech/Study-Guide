const modes = [
  { id: 'tutor', label: 'Tutor' },
  { id: 'skeptic', label: 'Skeptic' },
  { id: 'summarizer', label: 'Summarizer' },
]

export default function ModeSwitcher({ mode, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1" role="tablist">
      {modes.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={mode === item.id}
          onClick={() => onChange?.(item.id)}
          className={`rounded-md px-3 py-1.5 text-sm ${mode === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
