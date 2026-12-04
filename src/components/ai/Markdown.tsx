import { memo, useMemo } from 'react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'

marked.setOptions({ gfm: true, breaks: false })

// 链接一律新窗口打开，且不带 opener
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer nofollow')
  }
})

/** 渲染模型输出的 Markdown（GFM 表格），经 DOMPurify 清洗；表格包一层横向滚动容器 */
export const Markdown = memo(function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const html = useMemo(() => {
    const raw = marked.parse(text || '', { async: false }) as string
    const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } })
    return clean.replace(/<table>/g, '<div class="fin-md-table"><table>').replace(/<\/table>/g, '</table></div>')
  }, [text])
  return (
    <div className={`fin-md${streaming ? ' fin-md-streaming' : ''}`} dangerouslySetInnerHTML={{ __html: html }} />
  )
})
