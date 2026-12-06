export default function SummaryModal({ open, summary, onClose }) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-lg">
        <h2 className="text-base font-semibold text-slate-900">Session summary</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{summary || 'No summary yet.'}</p>
        <button type="button" onClick={onClose} className="mt-4 rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white">
          Close
        </button>
      </div>
    </div>
  )
}
