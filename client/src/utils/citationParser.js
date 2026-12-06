const CITATION_PATTERN = /\[([A-Za-z0-9_-]+):(\d+)\]/g

export function parseCitations(text = '') {
  const citations = []
  for (const match of text.matchAll(CITATION_PATTERN)) {
    citations.push({
      raw: match[0],
      docId: match[1],
      page: Number(match[2]),
    })
  }
  return citations
}

export function stripCitations(text = '') {
  return text.replace(CITATION_PATTERN, '').replace(/\s{2,}/g, ' ').trim()
}
