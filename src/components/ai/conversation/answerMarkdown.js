import MarkdownIt from 'markdown-it'

// 仅排版模型回复。禁用原始 HTML、链接和图片，避免模型文本触发外部请求。
const markdown = new MarkdownIt({
  html: false, linkify: false, breaks: true, maxNesting: 20
}).disable(['image', 'link', 'autolink', 'reference'])

// 宽表单独滚动，保留原生表格语义和键盘操作。
markdown.renderer.rules.table_open = () =>
  '<div class="answer-table" role="region" aria-label="回答中的表格" tabindex="0"><table>'
markdown.renderer.rules.table_close = () => '</table></div>'

export function renderAnswer(text) {
  return markdown.render(text)
}
