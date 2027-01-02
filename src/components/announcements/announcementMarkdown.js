import MarkdownIt from 'markdown-it'

// 不接受原始 HTML。站内链接逐个匹配当前用户的菜单，外部链接仅允许 HTTPS。
const md = new MarkdownIt({ html:false, linkify:false, breaks:true, maxNesting:16 })
const escape = md.utils.escapeHtml
const external = href => /^https:\/\/[^/\\\s]+/i.test(href)
md.renderer.rules.link_open = (tokens,i,opts,env) => {
  const href = tokens[i].attrGet('href') || ''
  const local = /^\/[a-zA-Z0-9_/-]+$/.test(href) && !href.startsWith('//') && env.paths.has(href)
  if (!local && !external(href)) {
    env.close = '</span>'
    if (href === '/finance/shop-finance' && /^查看/.test(tokens[i+1]?.content || '')) {
      env.close = '（需授权）</span>'
      return '<span class="restricted" title="需要店铺财务查看权限和可用菜单">'
    }
    return /^查看/.test(tokens[i+1]?.content || '') ? '<span hidden>' : '<span>'
  }
  env.close = '</a>'
  const attrs = local ? 'data-route="true"' : 'target="_blank" rel="noopener noreferrer nofollow"'
  return '<a href="' + escape(href) + '" ' + attrs + '>'
}
md.renderer.rules.link_close = (tokens,i,opts,env) => env.close || ''
md.renderer.rules.image = (tokens,i) => {
  const src = tokens[i].attrGet('src') || ''
  const label = escape(tokens[i].content || '公告截图')
  if (!external(src)) return label
  return '<img loading="lazy" referrerpolicy="no-referrer" src="' + escape(src) + '" alt="' + label + '">'
}
md.renderer.rules.table_open = () => '<div class="scroll-table"><table>'
md.renderer.rules.table_close = () => '</table></div>'

// 个人中心是登录后固定入口，业务页面只接受本次会话获准的菜单。
export function announcementPaths(menus) {
  return new Set(['/profile', ...(menus || []).map(m => m.path)])
}
export function renderMarkdown(text, menus) {
  return md.render(text || '', { paths:announcementPaths(menus) })
}
