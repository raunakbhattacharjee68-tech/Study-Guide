export function formatScore(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return `${Math.round(Number(value) * 100)}%`
}

export function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function formatTopicLabel(topic) {
  if (!topic) return ''
  return topic.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}
