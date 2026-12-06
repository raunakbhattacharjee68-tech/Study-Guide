export default function PrerequisiteGraphView({ nodes = [], edges = [] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-slate-900">Prerequisite graph</h2>
      <ul className="mt-3 space-y-2 text-sm text-slate-700">
        {nodes.map((node) => (
          <li key={node.id}>
            <span className="font-medium">{node.label}</span>
            <span className="text-slate-500"> · mastery {node.mastery ?? '—'}</span>
          </li>
        ))}
      </ul>
      {edges.length > 0 && (
        <p className="mt-3 text-xs text-slate-500">{edges.length} prerequisite links</p>
      )}
    </section>
  )
}
