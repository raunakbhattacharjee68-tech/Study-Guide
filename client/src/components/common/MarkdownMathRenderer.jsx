import { Children, cloneElement, isValidElement, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import 'katex/dist/katex.min.css'
import { InlineMath, BlockMath } from 'react-katex'

const TOKEN_SPLIT_RE = /(MATH(?:INLINE|BLOCK)TOKEN\d+END)/g
const TOKEN_MATCH_RE = /^MATH(INLINE|BLOCK)TOKEN(\d+)END$/

/**
 * Extracts LaTeX math expressions outside of fenced/inline code blocks and replaces
 * them with Markdown-safe sentinel tokens so a single ReactMarkdown pass preserves
 * paragraphs, headings, and lists without splitting inline math onto new lines.
 */
function extractMathTokens(rawContent) {
  const text = String(rawContent ?? '')
  const tokens = []

  const pushToken = (kind, math) => {
    const idx = tokens.length
    tokens.push({ kind, math: math.trim() })
    return kind === 'BLOCK' ? `MATHBLOCKTOKEN${idx}END` : `MATHINLINETOKEN${idx}END`
  }

  // Split out fenced code blocks and inline code spans so `$` inside code stays untouched
  const codeSegments = text.split(/(```[\s\S]*?```|`[^`\n]+`)/g)
  const processed = codeSegments
    .map((segment, index) => {
      // Odd indices are code blocks / inline code spans
      if (index % 2 === 1) return segment

      return segment
        // Display math: $$...$$
        .replace(/\$\$([\s\S]+?)\$\$/g, (_, math) => pushToken('BLOCK', math))
        // Display math: \[...\]
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, math) => pushToken('BLOCK', math))
        // Inline math: \(...\)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, math) => pushToken('INLINE', math))
        // Inline math: $...$ (single line, not escaped, not empty)
        .replace(/(?<!\\)\$(?!\$)([^$\n]+?)(?<!\\)\$/g, (_, math) => pushToken('INLINE', math))
    })
    .join('')

  return { processed, tokens }
}

function renderMathNode(token, key) {
  const fallback = () => <code>{token.math}</code>
  if (token.kind === 'BLOCK') {
    return <BlockMath key={key} math={token.math} renderError={fallback} />
  }
  return <InlineMath key={key} math={token.math} renderError={fallback} />
}

function hydrateMathChildren(children, tokens) {
  return Children.map(children, (child, idx) => {
    if (typeof child === 'string') {
      if (!child.includes('MATH')) return child
      const parts = child.split(TOKEN_SPLIT_RE)
      if (parts.length === 1) return child
      return parts.map((part, partIdx) => {
        const match = part.match(TOKEN_MATCH_RE)
        if (!match) return part
        const token = tokens[Number(match[2])]
        return token ? renderMathNode(token, `m-${idx}-${partIdx}`) : part
      })
    }

    if (isValidElement(child) && child.props?.children !== undefined) {
      // Don't touch code blocks
      if (child.type === 'code' || child.type === 'pre') return child
      return cloneElement(child, {
        children: hydrateMathChildren(child.props.children, tokens),
      })
    }

    return child
  })
}

function isSingleBlockMathParagraph(children, tokens) {
  const flat = Children.toArray(children).filter(
    (c) => !(typeof c === 'string' && c.trim() === '')
  )
  if (flat.length !== 1 || typeof flat[0] !== 'string') return null
  const match = flat[0].trim().match(TOKEN_MATCH_RE)
  if (!match || match[1] !== 'BLOCK') return null
  return tokens[Number(match[2])] || null
}

export default function MarkdownMathRenderer({ content = '', className = 'chat-markdown' }) {
  const { processed, tokens } = useMemo(() => extractMathTokens(content), [content])

  const components = useMemo(() => {
    const wrap = (Tag) => {
      function HydratedTag({ children, ...props }) {
        return <Tag {...props}>{hydrateMathChildren(children, tokens)}</Tag>
      }
      return HydratedTag
    }

    return {
      p({ children, ...props }) {
        const blockToken = isSingleBlockMathParagraph(children, tokens)
        if (blockToken) {
          return <div className="math-block-wrap">{renderMathNode(blockToken, 'block')}</div>
        }
        return <p {...props}>{hydrateMathChildren(children, tokens)}</p>
      },
      li: wrap('li'),
      h1: wrap('h1'),
      h2: wrap('h2'),
      h3: wrap('h3'),
      h4: wrap('h4'),
      h5: wrap('h5'),
      h6: wrap('h6'),
      strong: wrap('strong'),
      em: wrap('em'),
      blockquote: wrap('blockquote'),
      td: wrap('td'),
      th: wrap('th'),
      a: wrap('a'),
      del: wrap('del'),
      span: wrap('span'),
    }
  }, [tokens])

  return (
    <div className={className}>
      <ReactMarkdown components={components}>{processed}</ReactMarkdown>
    </div>
  )
}
