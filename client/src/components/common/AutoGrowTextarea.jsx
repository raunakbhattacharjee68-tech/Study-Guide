import { useEffect, useRef } from 'react'

export default function AutoGrowTextarea({
  value,
  maxHeight = 240,
  style,
  onChange,
  ...props
}) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = maxHeight ? Math.min(el.scrollHeight, maxHeight) : el.scrollHeight
    el.style.height = `${nextHeight}px`
    el.style.overflowY = maxHeight && el.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [value, maxHeight])

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      style={{ resize: 'none', ...style }}
      {...props}
    />
  )
}
