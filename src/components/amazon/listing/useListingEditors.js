import { computed, reactive, ref, onBeforeUnmount } from 'vue'
import { getAmazonListingText } from '@/services/api'
export function useListingEditors(listingDetail, selectedShopId, emit) {
  const textBusyFields=reactive({})
  const textWriteBusy=computed(()=>Object.values(textBusyFields).some(Boolean))
  let textSnapshot=null, textSnapshotRequest=null, textSnapshotAt=0, textSnapshotRevision=0
  const listingLanguageTag=ref('en_US')
  const invalidateTextSnapshot = () => {
    textSnapshotRevision++
    textSnapshot = null; textSnapshotRequest = null; textSnapshotAt = 0
    for (const field of Object.keys(textBusyFields)) delete textBusyFields[field]
  }
  const onTextBusy = (field, value) => { textBusyFields[field] = value }
  const loadTextSnapshot = (force = false) => {
    const shopId = selectedShopId.value, sku = listingDetail.value?.sku
    if (!shopId || !sku) return Promise.reject(new Error('请重新打开Listing详情'))
    if (!force && textSnapshot && Date.now() - textSnapshotAt < 60000) return Promise.resolve(textSnapshot)
    if (textSnapshotRequest) return textSnapshotRequest
    const revision = textSnapshotRevision
    const pending = getAmazonListingText(sku, shopId).then(response => {
      if (revision !== textSnapshotRevision || shopId !== selectedShopId.value || sku !== listingDetail.value?.sku) throw new Error('当前Listing已切换，请重新编辑')
      textSnapshot = response.data.data; textSnapshotAt = Date.now()
      onTextUpdated(textSnapshot)
      return textSnapshot
    }).finally(() => { if (textSnapshotRequest === pending) textSnapshotRequest = null })
    textSnapshotRequest = pending
    return pending
  }
  const textEditorProps = (field, label) => {
    let attrs = {}
    try { attrs = JSON.parse(listingDetail.value.attributes_json || '{}') } catch { /* 空缓存由实时读取补全 */ }
    let rows = (Array.isArray(attrs[field]) ? attrs[field] : []).filter(row => row.marketplace_id === listingDetail.value.marketplace_id)
    if (!rows.length) {
      const fallback = { item_name: listingDetail.value.item_name, title_differentiation: listingDetail.value.title_differentiation, product_description: listingDetail.value.product_description, generic_keyword: getGenericKeyword() }[field]
      if (field === 'bullet_point') rows = (listingDetail.value.bullets || []).map(row => ({ value: row.content, language_tag: row.language_tag, marketplace_id: listingDetail.value.marketplace_id }))
      else if (fallback) rows = [{ value: fallback, language_tag: listingLanguageTag.value, marketplace_id: listingDetail.value.marketplace_id }]
    }
    return { shopId: selectedShopId.value, sku: listingDetail.value.sku, field, label, initialRows: rows, loadSnapshot: loadTextSnapshot, writeBusy: textWriteBusy.value }
  }

  const onTextUpdated = (snapshot) => {
    if (!listingDetail.value || String(snapshot.shop_id) !== String(selectedShopId.value) || snapshot.sku !== listingDetail.value.sku) return
    textSnapshot = snapshot; textSnapshotAt = Date.now()
    const values = name => snapshot.fields[name].rows
    let attrs = {}
    try { attrs = JSON.parse(listingDetail.value.attributes_json || '{}') } catch { /* 兼容空缓存 */ }
    for (const name of Object.keys(snapshot.fields)) {
      if (values(name).length) attrs[name] = values(name)
      else delete attrs[name]
    }
    const updated = { ...listingDetail.value, attributes_json: JSON.stringify(attrs),
      item_name: values('item_name')[0]?.value || '', title_differentiation: values('title_differentiation')[0]?.value || '',
      product_description: values('product_description')[0]?.value || '',
      generic_keyword: values('generic_keyword'),
      bullets: values('bullet_point').map((row, index) => ({ content: row.value, language_tag: row.language_tag, sort_order: index })) }
    listingDetail.value = updated
    emit('update', {item_name:updated.item_name})
    updateListingLanguageTag()
  }

  const onImagesUpdated = (snapshot) => {
    if (!listingDetail.value || String(snapshot.shop_id) !== String(selectedShopId.value) || snapshot.sku !== listingDetail.value.sku) return
    let attrs = {}
    try { attrs = JSON.parse(listingDetail.value.attributes_json || '{}') } catch { /* 兼容空属性 */ }
    const images = []
    snapshot.slots.forEach((slot, index) => {
      const name = index ? `other_product_image_locator_${index}` : 'main_product_image_locator'
      if (slot.rows.length) attrs[name] = slot.rows
      else delete attrs[name]
      if (slot.url) images.push({ image_type: index ? `other_${index}` : 'main', media_location: slot.url, sort_order: index })
    })
    listingDetail.value = { ...listingDetail.value, images, attributes_json: JSON.stringify(attrs) }
    if (snapshot.main_image?.link) {
      listingDetail.value.main_image_url = snapshot.main_image.link
      emit('update',{main_image_url:snapshot.main_image.link})
    }
  }

  const updateListingLanguageTag = () => {
    const detail = listingDetail.value
    if (detail?.bullets?.length > 0) {
      listingLanguageTag.value = detail.bullets[0].language_tag || 'en_US'
    }
    return listingLanguageTag.value
  }
  const getGenericKeyword = () => {
    const detail = listingDetail.value
    if (!detail) return ''
    if (detail.generic_keyword) {
      return typeof detail.generic_keyword === 'string'
        ? detail.generic_keyword
        : (detail.generic_keyword[0]?.value || '')
    }
    try {
      const attrs = JSON.parse(detail.attributes_json || '{}')
      const gk = attrs.generic_keyword
      if (gk) {
        return typeof gk === 'string' ? gk : (gk[0]?.value || '')
      }
    } catch {
      /* ignore parse error */
    }
    return ''
  }
  onBeforeUnmount(invalidateTextSnapshot)
  return { onTextBusy, textWriteBusy, textEditorProps, onTextUpdated, onImagesUpdated, updateListingLanguageTag }
}
