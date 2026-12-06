export default function InstantGrader({ result }) {
  if (!result) return null

  return (
    <section className={`rounded-xl border p-4 text-sm ${result.correct ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
      <p className="font-medium">{result.correct ? 'Correct' : 'Review this one'}</p>
      {result.explanation && <p className="mt-2 text-slate-700">{result.explanation}</p>}
    </section>
  )
}
