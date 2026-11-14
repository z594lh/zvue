// 只调整预览地址，提交/打开源图继续使用平台原URL。
export function listingPreviewUrl(source) {
  if (!source) return null
  let url
  try { url = new URL(source) } catch { return null }
  if (url.protocol !== 'https:') return null
  const host = url.hostname.toLowerCase()
  if (host.endsWith('.aliyuncs.com')) {
    if (url.pathname.startsWith('/amazon/listing/images/managed/') && /\/original\.(jpg|png)$/.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\/original\.(jpg|png)$/, '/preview.jpg')
      return url.href
    }
    return /\/preview\.jpg$/.test(url.pathname) ? source : null
  }
  if (host.endsWith('.media-amazon.com') || host.endsWith('.ssl-images-amazon.com')) {
    const image = url.pathname.match(/^(\/images\/I\/[^/]+?)(?:\._[^/]*_)?\.(jpe?g|png|webp)$/i)
    if (image) {
      url.pathname = `${image[1]}._SL320_.${image[2]}`
      return url.href
    }
  }
  return source
}
