import { useEffect, useRef } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

export function KatexRenderer({ children }) {
  const containerRef = useRef(null)

  useEffect(() => {
    if (!containerRef.current) return

    // Find all math delimiters and render with KaTeX
    const text = containerRef.current.textContent
    if (!text) return

    // Inline math: $...$ or \(...\)
    const inlineRegex = /\$([^$\n]+)\$|\\\(([^)]+)\\\)/g
    // Display math: $$...$$ or \[...\]
    const displayRegex = /\$\$([^$]+)\$\$|\\\[([^\]]+)\\\]/g

    let hasMath = inlineRegex.test(text) || displayRegex.test(text)
    if (!hasMath) return

    // Render math elements
    const walker = document.createTreeWalker(
      containerRef.current,
      NodeFilter.SHOW_TEXT,
      null,
      false
    )

    const textNodes = []
    let node
    while ((node = walker.nextNode())) {
      if (node.textContent.trim()) {
        textNodes.push(node)
      }
    }

    textNodes.forEach((textNode) => {
      const content = textNode.textContent
      const parent = textNode.parentNode

      // Replace inline math
      let html = content
        .replace(/\$\$([^$]+)\$\$/g, (_, expr) => {
          try {
            return katex.renderToString(expr, { displayMode: true, throwOnError: false })
          } catch {
            return `$$${expr}$$`
          }
        })
        .replace(/\\\[([^\]]+)\\\]/g, (_, expr) => {
          try {
            return katex.renderToString(expr, { displayMode: true, throwOnError: false })
          } catch {
            return `\\[${expr}\\]`
          }
        })
        .replace(/\$([^$\n]+)\$/g, (_, expr) => {
          try {
            return katex.renderToString(expr, { displayMode: false, throwOnError: false })
          } catch {
            return `$${expr}$`
          }
        })
        .replace(/\\\(([^)]+)\\\)/g, (_, expr) => {
          try {
            return katex.renderToString(expr, { displayMode: false, throwOnError: false })
          } catch {
            return `\\(${expr}\\)`
          }
        })

      if (html !== content) {
        const span = document.createElement('span')
        span.innerHTML = html
        parent.replaceChild(span, textNode)
      }
    })
  }, [children])

  return <div ref={containerRef} className="katex-renderer">{children}</div>
}

export function InlineKatex({ children }) {
  return <span className="katex-inline">{children}</span>
}

export function DisplayKatex({ children }) {
  return <div className="katex-display">{children}</div>
}