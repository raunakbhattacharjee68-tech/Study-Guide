export default function WeakSpotBadges({ topics = [] }) {
  if (topics.length === 0) return null

  return (
    <ul className="flex flex-wrap gap-2">
      {topics.map((topic) => (
        <li key={topic.id || topic.label} className="rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900">
          {topic.label}
        </li>
      ))}
    </ul>
  )
}
