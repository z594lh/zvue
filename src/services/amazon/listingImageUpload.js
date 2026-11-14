import axios from 'axios'
import { prepareAmazonListingImageUpload, completeAmazonListingImageUpload } from '@/services/api'

// OSS使用独立客户端，不携带ERP的Authorization或Cookie。
const storageClient = axios.create({ timeout: 60000, withCredentials: false })

export async function uploadListingImage(file, context, progress = () => {}) {
  progress('正在计算图片指纹')
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('')
  progress('正在核对已有图片')
  const prepared = (await prepareAmazonListingImageUpload({ ...context, sha256, size: file.size, mime: file.type, filename: file.name })).data.data
  if (prepared.ready) return prepared.asset
  const confirm = async () => {
    progress('正在校验图片，原图无需重传')
    return (await completeAmazonListingImageUpload({ shop_id: context.shop_id, sku: context.sku, ticket: prepared.ticket })).data.data
  }
  if (!prepared.uploaded) {
    if (!prepared.upload?.url?.startsWith('https://')) throw new Error('图片直传地址无效')
    const form = new FormData()
    for (const [key, value] of Object.entries(prepared.upload.fields)) form.append(key, value)
    form.append('file', file)
    try {
      progress('正在上传原图 0%')
      await storageClient.post(prepared.upload.url, form, {
        onUploadProgress: event => progress(event.total && event.loaded < event.total
          ? `正在上传原图 ${Math.min(99, Math.round(event.loaded * 100 / event.total))}%` : '正在等待OSS确认')
      })
    } catch (error) {
      // 同图并发上传409，或上传成功但回执丢失，都先核对，不新增版本重传。
      if (!error.response || error.response.status === 409) return confirm()
      throw new Error('图片直传未完成，请检查网络或OSS跨域配置后重试')
    }
  }
  return confirm()
}
