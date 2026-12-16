export const MODE_META = {
  study: {
    title: 'Study Room',
    subtitle: 'Cited explanations from your notes, Socratic probes, and one-page wrap-up cheat sheets.',
    number: '01',
  },
  arena: {
    title: 'Exam & Quiz Arena',
    subtitle: 'PYQ-ranked priority topics, five-question exam drills, and instant Verifier grading.',
    number: '02',
  },
  materials: {
    title: 'Materials & Syllabus',
    subtitle: 'Edit this subject’s plain-text syllabus and upload Lecture Notes and PYQ PDFs separately.',
    number: '03',
  },
  summaries: {
    title: 'Summaries & Formulas',
    subtitle: 'Select uploaded PDFs to generate structured per-PDF summaries or LaTeX formula sheets.',
    number: '04',
  },
}

/**
 * Extracts up to 8 clean topic labels from a plain-text syllabus string.
 */
export function extractTopicsFromSyllabus(syllabusText = '') {
  return syllabusText
    .split(/\r?\n|;|•/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 3)
    .slice(0, 8)
}

/**
 * Resolves the topic list for a subject, preferring structured syllabus entries
 * and falling back to line-parsed plain-text syllabus topics.
 */
export function getSubjectTopics(subject) {
  const structured = Array.isArray(subject?.syllabus)
    ? subject.syllabus.map((item) => item?.topic).filter(Boolean)
    : []
  return structured.length > 0
    ? structured
    : extractTopicsFromSyllabus(subject?.syllabusText || '')
}

/**
 * Hydrates a `{ [questionId]: userAnswer }` map from a quiz's saved results.
 */
export function buildQuizAnswersMap(quiz) {
  return Object.fromEntries(
    (quiz?.results || []).map((r) => [r.questionId, r.userAnswer || ''])
  )
}

function parseCitationBracket(bracketContent) {
  const found = []
  const regex = /([^,;]+?)\s*(?::|,\s*p\.?\s*)(\d+)(?=\s*(?:,|;|$))/gi
  let match
  while ((match = regex.exec(bracketContent)) !== null) {
    found.push({
      documentId: match[1].trim(),
      pageNumber: Number(match[2]),
    })
  }
  return found
}

function splitLongProseBlock(block) {
  const trimmed = block.trim()
  if (
    !trimmed ||
    /^(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/.test(trimmed) ||
    trimmed.includes('\n')
  ) {
    return [trimmed]
  }

  // Split into sentences only when followed by a space + capital letter, avoiding "p. 1" / "e.g."
  const sentences = trimmed
    .split(/(?<!\bp)(?<!\be\.g)(?<!\bi\.e)(?<!\bFig)(?<!\bEq)(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (sentences.length < 4) return [trimmed]

  const paragraphs = []
  for (let i = 0; i < sentences.length; i += 2) {
    paragraphs.push(sentences.slice(i, i + 2).join(' '))
  }
  return paragraphs
}

/**
 * Splits an assistant message into display blocks with inline citations extracted,
 * plus any remaining citations not matched inline.
 */
export function formatMessageBlocks(msg) {
  const rawCitations = (Array.isArray(msg?.citations) ? msg.citations : [])
    .map((c) => ({
      documentId: c?.documentId || c?.document_id || '',
      pageNumber: c?.pageNumber ?? c?.page_number ?? null,
      section: c?.section && c.section !== 'General' ? c.section : '',
      quote: c?.quote || c?.snippet || '',
    }))
    .filter((c) => c.documentId || c.pageNumber != null)

  const citationMetaMap = new Map()
  for (const c of rawCitations) {
    citationMetaMap.set(`${c.documentId}::${c.pageNumber ?? ''}`, c)
  }

  const content = String(msg?.content || '').trim()
  const rawBlocks = content.split(/\n{2,}/).flatMap(splitLongProseBlock)
  const usedKeys = new Set()

  const blocks = rawBlocks.map((block) => {
    const blockCitations = []
    const blockSeen = new Set()

    const extractCitations = (full, inner) => {
      const parsed = parseCitationBracket(inner)
      if (parsed.length === 0) return full
      for (const item of parsed) {
        const key = `${item.documentId}::${item.pageNumber}`
        usedKeys.add(key)
        if (!blockSeen.has(key)) {
          blockSeen.add(key)
          const meta = citationMetaMap.get(key)
          blockCitations.push({
            documentId: item.documentId,
            pageNumber: item.pageNumber,
            section: meta?.section || '',
            quote: meta?.quote || '',
          })
        }
      }
      return ''
    }

    const cleanedText = block
      .replace(/\s*\[([^\]]+)\](?!\()/g, extractCitations)
      .replace(/\s*\(([^)]+)\)/g, extractCitations)
      .replace(/\(\s*\)/g, '')
      .replace(/\s+([.,;!?])/g, '$1')
      .trim()

    return { text: cleanedText, citations: blockCitations }
  })

  const trailingCitations = []
  const trailingSeen = new Set()
  for (const c of rawCitations) {
    const key = `${c.documentId}::${c.pageNumber ?? ''}`
    if (!usedKeys.has(key) && !trailingSeen.has(key)) {
      trailingSeen.add(key)
      trailingCitations.push(c)
    }
  }

  return { blocks, trailingCitations }
}
