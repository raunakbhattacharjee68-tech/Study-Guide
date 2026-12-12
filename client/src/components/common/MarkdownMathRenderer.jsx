import ReactMarkdown from 'react-markdown'
import 'katex/dist/katex.min.css'
import { InlineMath, BlockMath } from 'react-katex'

function renderMath(text) {
  const parts = String(text).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g)
  return parts.map((part, index) => {
    if (part.startsWith('$$') && part.endsWith('$$')) {
      return <BlockMath key={index} math={part.slice(2, -2)} />
    }
    if (part.startsWith('$') && part.endsWith('$')) {
      return <InlineMath key={index} math={part.slice(1, -1)} />
    }
    return <ReactMarkdown key={index}>{part}</ReactMarkdown>
  })
}

export default function MarkdownMathRenderer({ content = '', className = 'chat-markdown' }) {
  return <div className={className}>{renderMath(content)}</div>
}
