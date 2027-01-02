<template>
  <main class="shops">
    <header class="heading">
      <div class="intro">
        <div class="badge"><el-icon><Shop /></el-icon></div>
        <div><h1>店铺管理</h1><p>管理 Amazon 站点、卖家授权和广告账户</p></div>
      </div>
      <div class="actions">
        <el-button :icon="Refresh" :loading="loading" @click="load()">刷新</el-button>
        <el-button v-if="can('create') && section === 'shops'" type="primary" :icon="Plus"  :disabled="!setup" @click="open()">添加店铺</el-button>
      </div>
    </header>
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
    <el-tabs v-model="section">
      <el-tab-pane label="店铺列表" name="shops" />
      <el-tab-pane v-if="can('credentials')" label="开发者应用" name="apps" />
      <el-tab-pane label="接入指南" name="guide" />
    </el-tabs>
    <ShopApplications v-if="section === 'apps' && can('credentials')" :key="revision" :networks="setup?.networks || []" @updated="load()" />
    <section v-else-if="section === 'guide'" class="directory guide">
      <h2>接入一个卖家站点</h2>
      <p>同一卖家的美国站和加拿大站分别添加。每个店铺对应一个卖家和一个站点。</p>
      <article v-for="(step,i) in steps" :key="step[0]"><b>{{ i + 1 }}</b><div><strong>{{ step[0] }}</strong><p>{{ step[1] }}</p></div></article>
    </section>
    <section v-else class="directory" v-loading="loading">
      <div class="tools">
        <nav aria-label="店铺状态">
          <button v-for="tab in tabs" :key="tab.title" :class="{chosen: tab.title === status}" :aria-pressed="tab.title === status" @click="status = tab.title">
            {{ tab.title }} <span>{{ tab.rows.length }}</span>
          </button>
        </nav>
        <div class="filters">
          <el-input v-model="search" :prefix-icon="Search" clearable placeholder="搜索店铺、卖家 ID 或站点" />
          <el-select v-model="market" clearable placeholder="全部站点">
            <el-option v-for="id in sites" :key="id" :label="marketName(id)" :value="id" />
          </el-select>
        </div>
      </div>
      <div class="grid columns">
        <span>店铺 / 卖家 ID</span><span>站点 / 应用组</span><span>卖家授权 · SP-API</span><span>广告授权 · Ads API</span><span>操作</span>
      </div>
      <article v-for="row in visible" :key="row.id" class="grid entry" :class="{ muted: !row.status }">
        <div class="identity">
          <div class="logo">{{ Array.from(row.shop_name)[0] }}</div>
          <div class="description">
            <strong :title="row.shop_name">{{ row.shop_name }}</strong>
            <span class="tag" v-if="row.is_default">默认</span>
            <span class="tag off" v-if="!row.status">已停用</span>
            <small v-if="row.shop_roles?.length" class="team">{{ row.shop_roles.join('、') }}</small>
            <p class="seller" :title="row.seller_id">{{ row.seller_id }}
              <button @click="copy(row.seller_id)" aria-label="复制卖家 ID" title="复制卖家 ID"><el-icon><CopyDocument /></el-icon></button>
            </p>
          </div>
        </div>
        <div class="market">
          <b :title="row.marketplace_id">{{ marketName(row.marketplace_id) }}</b>
          <small>{{ row.region.toUpperCase() }}</small>
          <p>{{ row.group_name || '未关联应用组' }}</p>
          <p v-if="row.status && !row.site?.accounting_ready" class="warn">待配置时区与币种</p>
        </div>
        <div v-for="api in ['sp', 'ads']" :key="api" class="channel">
          <span class="compact">{{ api === 'sp' ? '卖家授权' : '广告授权' }}</span>
          <div class="signal" :class="row[api].state">
            <i></i>
            <button v-if="can('edit') && row.status && row[api].state === 'warn'" class="fix" @click="open(row, api)">{{ row[api].title }} ›</button>
            <span v-else>{{ row[api].title }}</span>
          </div>
          <p v-if="api === 'ads' && row.ads_profile_id">ID {{ row.ads_profile_id }}</p>
          <p v-else>{{ api === 'sp' ? '订单、商品与库存' : '广告投放与报表' }}</p>
        </div>
        <div class="operations">
          <el-button v-if="can('edit') && row.status" type="primary" plain @click="open(row, 'sp')">管理授权</el-button>
          <el-button v-else-if="can('edit')" type="primary" plain @click="change(row, 'enable')">重新启用</el-button>
          <el-dropdown v-if="options(row).length" trigger="click" @command="key => change(row, key)">
            <el-button>更多<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="o in options(row)" :key="o.key" :command="o.key" :class="{danger: o.key === 'disable'}">{{ o.text }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <small v-else-if="!can('edit')">仅查看</small>
        </div>
      </article>
      <el-empty v-if="!visible.length && !loading && !error" :description="shops.length ? '没有符合条件的店铺' : can('create') ? '添加第一家店铺，开始连接亚马逊' : '暂无可访问的店铺，请联系管理员分配店铺权限'">
        <el-button v-if="shops.length" @click="reset">清空筛选</el-button>
        <el-button v-else-if="can('create')" type="primary" @click="open()">添加店铺</el-button>
      </el-empty>
      <footer v-if="shops.length">
        <span><el-icon><InfoFilled /></el-icon>已配置表示 ERP 已保存授权，可在「管理授权」中检查实际访问情况。</span>
        <el-pagination v-if="filtered.length > 20" v-model:current-page="page" small background layout="prev,pager,next" :total="filtered.length" :page-size="20" />
      </footer>
    </section>
    <ShopCustoms v-if="taxShop" :shop="taxShop" @close="taxShop=null"/>
    <ShopAccess v-if="panel" v-bind="panel" :setup="setup" @close="panel = null" @changed="changed" />
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Shop, Search, ArrowDown, Refresh, InfoFilled, CopyDocument } from '@element-plus/icons-vue'
import { getAllShops, deleteShop, setDefaultShop, updateShop } from '@/services/api'
import { hasPermission } from '@/composables/usePermission'
import { useShopCache } from '@/composables/useShopCache'
import ShopApplications from '@/components/shops/ShopApplications.vue'
import ShopAccess from '@/components/shops/ShopAccess.vue'
import { failure, marketName, withStatus } from '@/components/shops/access'

const section = ref('shops')
const revision = ref(0)
const steps = [
  ['准备开发者应用', '管理员在「开发者应用」登记已获授权的 SP-API 私有应用和 Ads 直接广告主应用。两项权限分别申请，广告可稍后接入。'],
  ['添加店铺', '填写卖家 ID，选择站点和对应应用。独立出口由服务器预设，未单独指定时沿用应用配置。'],
  ['验证卖家授权', '粘贴该卖家的自授权刷新令牌。系统只读检查 Listing，验证成功才保存。请勿通过聊天发送密钥。'],
  ['连接广告账户', '在管理授权中发起授权，由对应卖家登录确认。回调时核对卖家、站点和广告账户。'],
  ['分配店铺范围', '在权限管理中创建店铺角色、勾选站点，再为成员同时分配店铺角色和功能角色。SKU 负责人需单独交接。']
]
const can = action => hasPermission('shops:' + action) && (!['create', 'set_default', 'credentials'].includes(action) || setup.value?.admin)
const { notifyShopChanged } = useShopCache()
import ShopCustoms from '@/components/shops/ShopCustoms.vue'
const taxShop=ref(null)
const panel = ref(null)
const shops = ref([])
const setup = ref(null)
const loading = ref(false)
const error = ref('')
const page = ref(1)
const search = ref('')
const market = ref('')
const status = ref('全部店铺')
const tabs = computed(() => [
  { title: '全部店铺', rows: shops.value },
  { title: '已启用', rows: shops.value.filter(s => s.status) },
  { title: '待完善', rows: shops.value.filter(s => s.attention) },
  { title: '已停用', rows: shops.value.filter(s => !s.status) }
])
const sites = computed(() => [...new Set(shops.value.map(s => s.marketplace_id))])
const filtered = computed(() => tabs.value.find(t => t.title === status.value).rows.filter(s =>
  (!market.value || s.marketplace_id === market.value) &&
  [s.shop_name, s.seller_id, marketName(s.marketplace_id), s.marketplace_id].some(x => x.toLowerCase().includes(search.value.trim().toLowerCase()))
))
const visible = computed(() => filtered.value.slice((page.value - 1) * 20, page.value * 20))
watch([search, market, status], () => { page.value = 1 })
function reset () {
  search.value = market.value = ''
  status.value = '全部店铺'
  page.value = 1
}
let version = 0
async function load () {
  const current = ++version
  loading.value = true
  error.value = ''
  try {
    const { data } = await getAllShops()
    if (current !== version) return
    revision.value++
    setup.value = data.setup
    shops.value = data.data.map(row => withStatus(row, data.setup.markets))
    page.value = Math.min(page.value, Math.ceil(filtered.value.length / 20) || 1)
  } catch (e) {
    if (current === version) error.value = failure(e)
  } finally {
    if (current === version) loading.value = false
  }
}
function changed (created) {
  if (created) reset()
  notifyShopChanged()
  return load()
}
function open (shop = null, initial = 'basic') {
  panel.value = { shop, initial }
}
async function copy (id) {
  try {
    await navigator.clipboard.writeText(id)
    ElMessage.success('卖家 ID 已复制')
  } catch { ElMessage.info('请选中卖家 ID 手动复制') }
}
function options (row) {
  const items = []
  if (can('customs')) items.push({ key:'tax',text:'税务与清关资料' })
  if (can('edit')) items.push({ key: 'edit', text: '编辑店铺' })
  if (row.status && !row.is_default) {
    if (can('set_default')) items.push({ key: 'default', text: '设为默认' })
    if (can('delete')) items.push({ key: 'disable', text: '停用店铺' })
  }
  return items
}
async function change (row, key) {
  if (key === 'tax') { taxShop.value=row; return }
  if (key === 'edit') return open(row)
  const tasks = {
    enable: ['重新启用', '将检查已保存的卖家授权，成功后恢复同步。', () => updateShop(row.id, { status: 1 })],
    disable: ['停用店铺', '后续同步将跳过该店铺，保留历史数据和授权。', () => deleteShop(row.id)],
    default: ['设为默认', '支持默认店铺的页面将优先选择该店铺。', () => setDefaultShop(row.id)]
  }
  const [title, text, submit] = tasks[key]
  try {
    await ElMessageBox.confirm(row.shop_name + ' · ' + marketName(row.marketplace_id) + '。' + text, title, { confirmButtonText: title, cancelButtonText: '取消' })
  } catch { return }
  loading.value = true
  try {
    const result = await submit()
    ElMessage.success(result.data.message)
    await changed()
  } catch (e) {
    ElMessage.error(failure(e))
  } finally { loading.value = false }
}
onMounted(load)
</script>

<style scoped>
.shops{max-width:1640px;margin:auto;padding:26px 32px;color:#162943;--muted:#697d96}
.heading,.intro,.actions,.tools,.filters,.identity,.operations,footer,footer span,nav,.signal,.seller{display:flex;align-items:center}
.heading,.tools,footer{justify-content:space-between;gap:16px;flex-wrap:wrap}
.heading{margin-bottom:23px}
.intro{gap:14px}
.badge,.logo{display:grid;place-items:center;color:#3459db;background:#eaf0ff;border-radius:13px;flex:none}
.badge{font-size:25px;width:48px;height:48px}
.logo{width:44px;height:44px;font-size:19px;font-weight:600}
h1{font-size:23px;letter-spacing:.4px;margin:0}
p{font-size:13px;color:var(--muted);margin:5px 0 0;line-height:1.55;overflow-wrap:anywhere}
.directory{border:1px solid #dfe7f2;border-radius:15px;background:white;overflow:hidden;box-shadow:0 4px 14px #22325a04}
.tools{padding:16px 24px}
.filters{gap:10px}
.filters .el-input{width:264px}
.filters .el-select{width:138px}
button{cursor:pointer}
nav button,.seller button{border:none;background:transparent;color:var(--muted);font:inherit}
nav button{font-size:14px;padding:9px 14px;border-radius:8px}
nav button span{font-size:12px;margin-left:4px}
nav button.chosen{color:#2552d8;background:#edf2ff;font-weight:600}
.grid{display:grid;grid-template-columns:minmax(200px,1.4fr) minmax(140px,1fr) minmax(145px,1fr) minmax(180px,1.2fr) 180px;align-items:center;gap:16px;padding:22px 26px;border-top:1px solid #edf1f7}
.columns{background:#f6f8fc;font-size:13px;font-weight:600;color:#566b87;padding-block:13px}
.columns span:last-child{text-align:right;padding-right:8px}
.entry{font-size:14px}
.entry:hover{background:#fbfcff}
.identity{gap:12px;min-width:0}
.description{min-width:0;overflow-wrap:anywhere}
strong{font-size:16px}
.tag,small{font-size:12px;color:#355cd0;background:#edf3ff;border-radius:5px;padding:2px 6px;white-space:nowrap;margin-left:7px}
small,.tag.off,.muted .logo{color:var(--muted);background:#f1f4f8}
.seller{font-family:Consolas,monospace}
.seller button{display:flex;padding:4px 6px}
.seller button:hover{color:#3459db}
.signal{gap:8px;font-weight:500}
.fix{font:inherit;color:inherit;padding:0;border:0;background:none}
.fix:hover{text-decoration:underline}
.signal i{height:7px;width:7px;background:currentColor;border-radius:50%}
.ok{color:#078565}.warn{color:#b66209}.off,.muted{color:var(--muted)}
.operations{gap:10px;justify-content:flex-end}
.danger{color:#c24040}
footer{padding:15px 26px;border-top:1px solid #edf1f7;font-size:13px;color:var(--muted);line-height:1.6}
footer span{gap:7px}
.compact{display:none}
@media(max-width:1250px){.shops{padding:20px 14px}.grid{padding-inline:16px;gap:8px}}
@media(max-width:1050px){
.columns{display:none}.entry{grid-template-columns:1.2fr 1fr;gap:16px}.operations{grid-column:1/-1;justify-content:flex-start}
.channel p{display:none}.compact{display:block;color:var(--muted);font-size:12px;margin-bottom:5px}
.tools,footer{padding:14px}.filters{flex:1;min-width:0}.filters .el-input{width:auto;flex:1}.tools{display:grid;grid-template-columns:1fr}
nav{overflow:auto}nav button{white-space:nowrap;padding:8px 6px}
}
.guide{padding:28px 36px}.guide article{display:flex;gap:16px;margin:28px 0}.guide article b{display:grid;place-items:center;width:32px;height:32px;flex:none;background:#edf3ff;border-radius:10px;color:#3459dc}.guide p{color:#637693;line-height:1.8;font-size:14px}.team{display:block;color:#257769;margin:5px 0}
</style>
