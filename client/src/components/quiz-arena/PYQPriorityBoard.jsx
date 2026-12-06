export default function PYQPriorityBoard({ items = [] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-slate-900">PYQ priority</h2>
      <ol className="mt-3 space-y-2">
        {items.map((item, index) => (
          <li key={item.topicId || item.topic} className="flex items-center justify-between text-sm">
            <span>
              {index + 1}. {item.topic}
            </span>
            <span className="text-slate-500">{item.score}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
