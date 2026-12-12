import { FileText } from 'lucide-react'

/**
 * Renders a single document/page citation badge with optional quote tooltip.
 */
export default function CitationPill({ citation }) {
  return (
    <span className="chat-citation-pill" title={citation.quote || undefined}>
      <FileText size={12} />
      <span className="chat-citation-doc">
        {citation.documentId || 'Course Notes'}
      </span>
      {citation.pageNumber != null && (
        <span className="chat-citation-page">
          Page {citation.pageNumber}
        </span>
      )}
      {citation.section && (
        <span className="chat-citation-section">
          · {citation.section}
        </span>
      )}
    </span>
  )
}
