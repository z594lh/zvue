import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import { marketLabel } from '@/services/amazon/marketplaces'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useListQuerySync } from '@/composables/useListQuerySync'
import { useShopCache } from '@/composables/useShopCache'
import {
  getAmazonListings, startListingJob, readListingJob, syncAmazonListing, syncListingToProduct
} from '@/services/api'

const defaults = {
  keyword: '', listing_id: '', sku: '', asin: '', product_type: '', parent_sku: '', status: '', has_issues: false,
  tab: 'all', group: 'sku', owner: '', kind: '', severity: '', promo: '',
  min_price: '', max_price: '', sync_from: '', sync_to: ''
}
export function useListingWorkspace() {
  const { shopList, fetchShopList, getShopName } = useShopCache()
  const route = useRoute()
  const shop = ref(null), loading = ref(false), result = ref({}), error = ref('')
  const page = ref(1), size = ref(20), filters = reactive({ ...defaults })
  const rows = computed(() => result.value.list || [])
  const dates = computed({
    get: () => filters.sync_from ? [filters.sync_from, filters.sync_to] : [],
    set: pair => { [filters.sync_from, filters.sync_to] = pair || ['', ''] }
  })
  let revision = 0, disposed = false, poll, lastFilters = '', lastShop
  const fields = Object.fromEntries(Object.keys(filters).map(k => [k, {
    get: () => filters[k], set: val => { filters[k] = val },
    type: typeof defaults[k], default: defaults[k]
  }]))
  const { initFromQuery, syncQuery, watchQuery } = useListQuerySync({
    ...fields,
    shop_id: { get: () => shop.value==='all' ? null : shop.value, set: v => { if (shopList.value.some(s => Number(s.id) === v)) shop.value = v }, type: 'number' },
    page: { get: () => page.value, set: v => { page.value = v }, type: 'number', default: 1 },
    page_size: { get: () => size.value, set: v => { size.value = v }, type: 'number', default: 20 }
  })
  async function load() {
    const id = ++revision, shopId = shop.value
    if (!shopId) return
    if (route.path === '/amazon-listings') syncQuery()
    lastShop = shopId
    lastFilters = JSON.stringify(filters)
    loading.value = true
    error.value = ''
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([,v]) => v !== '' && v != null && v !== false))
      const { data } = await getAmazonListings({ ...params, shop_id: shopId, workspace: 1, page: page.value, page_size: size.value })
      if (id !== revision || shop.value !== shopId) return
      if (data.status !== 'success') throw new Error(data.message)
      if (!data.data.list.length && page.value > 1) return search()
      result.value = data.data
      page.value = result.value.page
      size.value = result.value.page_size
    } catch (e) {
      if (id === revision) {
        result.value = {}
        error.value = e.response?.data?.message || e.message
      }
    } finally {
      if (id === revision) loading.value = false
    }
  }
  function search() { page.value = 1; return load() }
  function reset() {
    shop.value = 'all'
    Object.assign(filters, defaults)
    return search()
  }
  function changeShop() {
    result.value = {}
    filters.owner = filters.listing_id = ''
    return search()
  }
  const syncing = ref(''), syncLabel = ref(''), job = ref(null)
  const jobKey = id => 'listing.run.' + result.value.viewer_id + '.' + id
  async function checkJob(current, key) {
    if (disposed) return
    job.value = current
    const p = current.progress || {}
    if (['pending','running'].includes(current.status)) {
      syncLabel.value = current.status === 'pending' ? '等待启动' :
        p.page ? '已读取 ' + p.total_fetched + (p.expected ? ' / ' + p.expected : '') + ' 条' : '正在同步'
      sessionStorage.setItem(key, String(current.id))
      poll = setTimeout(() => resume(current.id, key, current.shop_id), 2500)
      return
    }
    sessionStorage.removeItem(key)
    syncing.value = ''
    job.value = null
    if (current.status === 'finished' && p.synced_count != null) {
      if (p.product_failures) ElMessage.warning('Listing 已入库，有 ' + p.product_failures + ' 个商品未同步到产品库，请核对')
      else ElMessage.success('已同步 ' + p.synced_count + ' 条，新增 ' + p.new_listings + ' 条，移除 ' + p.deleted_listings + ' 条')
      if (shop.value === 'all' || Number(shop.value) === current.shop_id) load()
    } else ElMessage.warning(current.status === 'unknown'
      ? '同步状态待核实，请查看计划任务记录，勿重复提交'
      : current.summary || '同步未完成，请核对任务记录')
  }
  async function resume(id, key, shopId = shop.value) {
    syncing.value = 'shop'
    try {
      const response = await readListingJob(id, shopId)
      await checkJob(response.data.data, key)
    } catch (e) {
      if ([403,404,409].includes(e.response?.status)) sessionStorage.removeItem(key)
      syncing.value = ''
      job.value = null
      ElMessage.warning('无法确认同步状态，请刷新页面核对，勿重复提交')
    }
  }
  async function sync(row, product = false, scopeId) {
    const id = Number(row?.shop_id ?? scopeId)
    const target = shopList.value.find(s => Number(s.id) === id)
    if (syncing.value || !target || (row && target.marketplace_id !== row.marketplace_id)) {
      if (!syncing.value) ElMessage.warning('店铺或站点已变化，请刷新后再同步')
      return
    }
    const key = jobKey(id)
    if (!row || product) {
      try {
        await ElMessageBox.confirm(product
          ? '将「' + row.shop_name + '」的 ' + row.sku + (row.kind === 'parent' ? ' 的所有有效子体' : '') + ' 同步到本地产品，保留已有内容，仅调用 AI 补齐空缺的名称和申报资料，可能产生费用。'
          : '从亚马逊重新读取「' + target.shop_name + ' · ' + marketLabel(target.marketplace_id) + '」的全部刊登。新旧商品均可能调用 AI 补齐缺失资料，已有内容保留，可能产生费用。',
        product ? '同步到产品库' : '同步全店 Listing', { confirmButtonText: '确认同步', cancelButtonText: '取消' })
      } catch { return }
    }
    if (syncing.value || disposed) return
    syncing.value = row ? String(row.id) : 'shop'
    syncLabel.value = '正在同步'
    try {
      if (!row) {
        const res = await startListingJob({ shop_id: id, request_id: crypto.randomUUID() })
        return await checkJob(res.data.data, key)
      }
      const { data } = await (product ? syncListingToProduct : syncAmazonListing)(row.sku, id)
      if (data.status !== 'success') throw new Error(data.message)
      const failed = data.data?.results?.filter(r => r.status === 'error') || []
      if (failed.length) ElMessage.warning('有 ' + failed.length + ' 个子体同步失败，请核对产品库')
      else ElMessage.success(data.message || '已同步')
      if (!disposed && (shop.value === 'all' || Number(shop.value) === id)) await load()
    } catch (e) {
      ElMessage.error(e.response?.data?.message || e.message)
    } finally {
      if (!job.value) syncing.value = ''
    }
  }
  function resumeLast() {
    if (!result.value.viewer_id || syncing.value) return
    for (const s of shopList.value) {
      const key = jobKey(s.id), id = sessionStorage.getItem(key)
      if (id) return resume(id, key, s.id)
    }
  }
  onMounted(async () => {
    await fetchShopList()
    if (disposed) return
    shop.value = 'all'
    initFromQuery()
    await load()
    resumeLast()
  })
  watchQuery(() => {
    if (!shop.value) return
    Object.assign(filters, defaults)
    shop.value = 'all'
    page.value = 1
    size.value = 20
    initFromQuery()
    if (lastShop !== shop.value ||
        result.value.page !== page.value || result.value.page_size !== size.value || lastFilters !== JSON.stringify(filters)) {
      result.value = {}
      load().then(resumeLast)
    }
  })
  onBeforeUnmount(() => { disposed = true; revision++; clearTimeout(poll) })
  return { shopList, shop, getShopName, changeShop, filters, dates, rows, result, loading, error,
    page, size, search, load, reset, syncing, syncLabel, sync }
}
