export default function CitationDrawer({ open, citations = [], onClose }) {
  if (!open) return null

  return (
    <aside className="w-80 border-l border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Citations</h2>
        <button type="button" onClick={onClose} className="text-sm text-slate-500">
          Close
        </button>
      </div>
      <ul className="space-y-2 text-sm text-slate-700">
        {citations.map((citation) => (
          <li key={`${citation.docId}-${citation.page}`} className="rounded-md border border-slate-200 p-2">
            <span className="font-medium">{citation.docId}</span>
            <span className="text-slate-500"> · p.{citation.page}</span>
            {citation.excerpt && <p className="mt-1 text-slate-600">{citation.excerpt}</p>}
          </li>
        ))}
      </ul>
    </aside>
  )
}
