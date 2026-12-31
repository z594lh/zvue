<template>
  <div class="grid-scroll" ref="scroller">
    <table class="grid" :style="{minWidth:(visible.reduce((sum,c)=>sum+c.width,0)+526)+'px'}">
      <colgroup>
        <col>
        <col v-for="c in visible" :key="c.key" :style="{width:columnWidth(c)}">
        <col style="width:clamp(196px,11.6vw,242px)">
      </colgroup>
      <thead><tr>
        <th>商品信息</th>
        <th v-for="c in visible" :key="c.key" :class="c.key">{{ c.label }}</th>
        <th class="actions">
          <el-popover trigger="click" width="300" placement="bottom-end">
            <template #reference><button class="setting" title="调整显示列、顺序和宽度">操作 <el-icon><Operation /></el-icon></button></template>
            <div class="heading"><b>显示列</b><el-button link type="primary" @click="columns=initial()">恢复默认</el-button></div>
            <div class="column-prefs">
              <div v-for="(c,i) in columns" :key="c.key">
                <el-checkbox v-model="c.show">{{ c.label }}</el-checkbox>
                <el-input-number v-model="c.width" :min="88" :max="460" size="small" controls-position="right" :step="10" />
                <el-button link aria-label="上移" :disabled="!i" :icon="ArrowUp" @click="move(i,-1)" />
                <el-button link aria-label="下移" :disabled="i===columns.length-1" :icon="ArrowDown" @click="move(i,1)" />
              </div>
            </div>
          </el-popover>
        </th>
      </tr></thead>
      <tbody>
        <template v-for="(row,i) in rows" :key="row.id">
          <tr v-if="grouped && family(row) && family(rows[i-1])!==family(row)" class="group">
            <td :colspan="visible.length+2"><button @click="toggle(family(row))">
              <el-icon><ArrowRight v-if="folded.has(family(row))"/><ArrowDown v-else/></el-icon>
              {{ row.shop_name }} · {{ marketLabel(row.marketplace_id) }} · 父 SKU {{ row.parent_sku || row.sku }} <span>{{ families.get(family(row)) }} 条匹配</span></button></td>
          </tr>
          <tr v-if="!grouped || !folded.has(family(row))" class="entry">
            <td>
              <div class="product">
                <el-image v-if="row.main_image_url" :src="row.main_image_url" fit="contain" :preview-src-list="[row.main_image_url]" preview-teleported loading="lazy">
                  <template #error><el-icon><Picture /></el-icon></template>
                </el-image>
                <div v-else class="placeholder"><el-icon><Goods /></el-icon></div>
                <div class="identity">
                  <div class="title-line">
                    <button class="name" :title="row.product_name || row.item_name" v-bind="indicator(detailKey(row))" @click="go('overview',row)">{{ row.product_name || row.item_name || row.sku }}</button>
                    <span v-if="row.brand" class="brand-chip" :title="row.brand">{{ row.brand }}</span>
                    <span class="market-chip">{{ marketLabel(row.marketplace_id) }}</span>
                    <span v-if="row.shop_name" class="shop-chip" :title="row.shop_name">{{ row.shop_name }}</span>
                  </div>
                  <div class="english" v-if="row.product_name" :title="row.item_name">{{ row.item_name }}</div>
                  <div class="codes">
                    <span v-if="row.kind==='parent'" class="parent">父体</span>
                    <button title="复制 SKU" @click="copy(row.sku)">{{ row.sku }} <el-icon><CopyDocument/></el-icon></button>
                    <template v-if="row.asin">
                      <a v-if="row.amazon_url" v-bind="visit(['asin',row.shop_id,row.marketplace_id,row.asin])" :href="row.amazon_url" target="_blank" rel="noopener">{{ row.asin }}</a>
                      <span v-else>{{ row.asin }}</span>
                      <button @click="copy(row.asin)" aria-label="复制 ASIN"><el-icon><CopyDocument /></el-icon></button>
                    </template>
                  </div>
                </div>
              </div>
            </td>
            <td v-for="c in visible" :key="c.key" :class="c.key">
              <ListingPrices v-if="c.key==='price'" :row="row" :show-cost="access.cost" @action="go($event,row)"/>
              <button v-else-if="c.key==='rank'" class="ranks" @click="go('rank',row)">
                <template v-if="row.bsr_rank">
                  <span :title="row.bsr_category"><b>#{{ row.bsr_rank.toLocaleString() }}</b> {{ row.bsr_category }}</span>
                  <span v-if="row.bsr_sub_rank" :title="row.bsr_sub_category"><b>#{{ row.bsr_sub_rank.toLocaleString() }}</b> {{ row.bsr_sub_category }}</span>
                  <small v-if="row.bsr_change_pct!=null" :class="row.bsr_trend">{{ row.bsr_change_pct>0?'↑':row.bsr_change_pct<0?'↓':'持平' }} {{ Math.abs(row.bsr_change_pct) }}%</small>
                </template>
                <template v-else>—</template>
              </button>
              <template v-else-if="c.key==='state'">
                <span :class="['state-dot', row.kind==='parent'?'neutral':buyable(row)?'active':'inactive']">
                  {{ row.kind==='parent'?'父体':buyable(row)?'可售':'不可售' }}
                </span>
                <button v-if="row.issues.length" class="problem" @click="go('overview',row)">{{ row.issues.length }} 项问题</button>
              </template>
              <template v-else-if="c.key==='sync_time'">{{ stamp(row.sync_time) }}</template>
              <template v-else-if="c.key==='competitor_asins'">
                <div v-if="row.competitor_asins?.length" class="rivals">
                  <template v-for="asin in row.competitor_asins.slice(0,2)" :key="asin">
                    <a v-if="competitorUrl(row,asin)" v-bind="competitorVisit(row,asin)" :href="competitorUrl(row,asin)" target="_blank" rel="noopener noreferrer"
                       :title="marketLabel(row.marketplace_id)+' · 打开竞品 '+asin">{{ asin }} <el-icon><TopRight /></el-icon></a>
                    <span v-else>{{ asin }}</span>
                  </template>
                  <el-popover v-if="row.competitor_asins.length>2" trigger="click" placement="bottom-start" :width="218">
                    <template #reference><button class="rival-count" v-bind="indicator(rivalsKey(row))" type="button">另 {{ row.competitor_asins.length-2 }} 个 <el-icon><ArrowDown /></el-icon></button></template>
                    <div class="rival-title">{{ marketLabel(row.marketplace_id) }} · 全部竞品 ({{ row.competitor_asins.length }})</div>
                    <div class="rivals rival-list">
                      <template v-for="asin in row.competitor_asins" :key="asin">
                        <a v-if="competitorUrl(row,asin)" v-bind="competitorVisit(row,asin)" :href="competitorUrl(row,asin)" target="_blank" rel="noopener noreferrer">{{ asin }} <el-icon><TopRight /></el-icon></a>
                        <span v-else>{{ asin }}</span>
                      </template>
                    </div>
                  </el-popover>
                </div>
                <span v-else>{{ row.competitors_available===false ? '暂不可用' : '—' }}</span>
              </template>
              <span v-else-if="c.key==='kind'">{{ {parent:'父体',child:'子体',single:'独立'}[row.kind] }}</span>
              <span v-else :title="row[c.key]">{{ row[c.key] || '—' }}</span>
            </td>
            <td class="actions">
              <div class="action-strip">
                <button class="detail-btn" v-bind="indicator(detailKey(row))" @click="go('overview',row)">详情</button>
                <button class="edit-price" v-if="canPrice(row)" @click="go('edit-price',row)">改价</button>
                <button class="detail-btn" v-else @click="go('price',row)">报价</button>
              <el-dropdown trigger="click" @command="cmd=>go(cmd,row)">
                <button class="more" v-bind="indicator(keywordKey(row))" aria-label="更多操作">更多 <el-icon><ArrowDown /></el-icon></button>
                <template #dropdown><el-dropdown-menu>
                  <el-dropdown-item command="text">{{ access.edit?'编辑文案':'查看文案' }}</el-dropdown-item>
                  <el-dropdown-item command="images">图片管理</el-dropdown-item>
                  <el-dropdown-item v-if="canPrice(row)" command="edit-price">修改价格</el-dropdown-item>
                  <el-dropdown-item command="price">查看报价与促销</el-dropdown-item>
                  <el-dropdown-item command="variants" v-if="row.kind!=='single'">查看变体</el-dropdown-item>
                  <el-dropdown-item command="competitors" divided v-if="row.asin">竞品管理</el-dropdown-item>
                  <el-dropdown-item command="keyword" v-bind="indicator(keywordKey(row))" v-if="row.asin && access.keyword && row.marketplace_id==='ATVPDKIKX0DER'">关键词反查</el-dropdown-item>
                  <el-dropdown-item command="assistant" v-if="row.asin && access.ai && row.kind!=='parent'">询问个人助手</el-dropdown-item>
                  <el-dropdown-item command="history">修改记录</el-dropdown-item>
                  <el-dropdown-item command="sync" v-if="access.sync" :disabled="!!syncing" divided>从亚马逊同步</el-dropdown-item>
                  <el-dropdown-item command="product" v-if="access.sync" :disabled="!!syncing">同步到产品库</el-dropdown-item>
                </el-dropdown-menu></template>
              </el-dropdown>
              </div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <el-empty v-if="!rows.length && !loading" description="没有匹配的 Listing" :image-size="78"/>
  </div>
</template>
<script setup>
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { marketLabel } from '@/services/amazon/marketplaces'
import { ref, computed, reactive, watch } from 'vue'
import { ArrowDown, ArrowUp, ArrowRight, CopyDocument, Goods, Operation, Picture, TopRight } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import ListingPrices from './ListingPrices.vue'
const { visit, indicator, mark } = useVisitMarks()

const props = defineProps({ rows:Array, grouped:Boolean, access:Object, viewer:Number, syncing:String, loading:Boolean })
const emit = defineEmits(['action'])
const detailKey = row => ['listing',row.shop_id,row.marketplace_id,row.sku]
const keywordKey = row => ['keyword',row.shop_id,row.marketplace_id,row.sku]
const rivalsKey = row => ['competitors',row.shop_id,row.marketplace_id,row.sku]
function competitorVisit(row,asin) {
  const hidden = !row.competitor_asins.slice(0,2).includes(asin)
  return visit([...rivalsKey(row),asin], { group: hidden ? rivalsKey(row) : undefined })
}
function go(action,row) {
  if (action === 'overview') mark(detailKey(row))
  if (action === 'keyword') mark(keywordKey(row))
  emit('action',action,row)
}
const scroller = ref(null)
const folded = reactive(new Set())
const family = r => {
  const parent=r?.parent_sku || (r?.kind==='parent' ? r.sku : '')
  return parent && JSON.stringify([r.shop_id,r.marketplace_id,parent])
}
const families = computed(() => {
  const map = new Map()
  props.rows.forEach(r => map.set(family(r),(map.get(family(r))||0)+1))
  return map
})
function toggle(key) { if(folded.has(key)) folded.delete(key); else folded.add(key) }
watch(() => props.rows, (rows,old) => {
  if(rows.length!==old.length || rows.some((r,i)=>r.id!==old[i].id)) {
    folded.clear()
    scroller.value?.scrollTo(0,0)
  }
})
const initial = () => [
  ['price','价格',222],['rank','BSR 排名',208],['competitor_asins','竞品 ASIN',128],['state','状态',94],['owner_name','负责人',90],['sync_time','同步时间',146],
  ['product_type','商品类型',150],['kind','层级',90],['parent_sku','父 SKU',146],
  ['variation_theme','变体主题',145],['fn_sku','FNSKU',138]
].map(([key,label,width],i)=>({ key,label,width,show:i<6 }))
// 沿用该行的站点域名，未知站点只显示编码，避免误跳美国站。
function competitorUrl(row,asin) {
  const host = row.amazon_url?.match(/^https:\/\/www\.amazon\.[a-z]{2,3}(?:\.[a-z]{2})?(?=\/dp\/)/)?.[0]
  return host && /^[A-Z0-9]{10}$/.test(asin) ? host+'/dp/'+asin : null
}
const canPrice = row => props.access.edit && row.kind!=='parent'
// 默认宽度随视口扩展，用户手工调整的列保留指定宽度。
const defaults = initial()
function columnWidth(c) {
  const base = defaults.find(v=>v.key===c.key)
  if(!base.show || c.width!==base.width) return c.width+'px'
  return 'clamp('+c.width+'px,'+(c.width/15.4)+'vw,'+Math.round(c.width*1.49)+'px)'
}
const columns = ref(initial())
const visible = computed(()=>columns.value.filter(c=>c.show))
const storageKey = ()=>'listing.columns.v2.'+props.viewer
watch(()=>props.viewer, id=>{
  if(!id) return
  try {
    const current = localStorage.getItem(storageKey())
    const saved = JSON.parse(current ?? localStorage.getItem('listing.columns.v1.'+id))?.filter(c=>!['brand','marketplace_id'].includes(c.key))
    if(!Array.isArray(saved)) { columns.value = initial(); return }
    const base = initial()
    const savedKeys = new Set(saved.map(s=>s.key))
    if(savedKeys.size!==base.length || saved.length!==base.length || !base.every(c=>savedKeys.has(c.key))) return
    // 旧版默认隐藏竞品。只升级一次，之后尊重用户手动隐藏、顺序与列宽。
    if (!current) {
      const index = saved.findIndex(s=>s.key==='competitor_asins')
      if (!saved[index].show) {
        saved.splice(index,1)
        saved.splice(saved.findIndex(s=>s.key==='rank')+1,0,base.find(c=>c.key==='competitor_asins'))
      }
    }
    const previousWidths = { price:[156], rank:[290,236], state:[122,100], owner_name:[126,106], sync_time:[166] }
    columns.value = saved.map(s=>{
      const c=base.find(x=>x.key===s.key)
      if(!current && previousWidths[s.key]?.includes(s.width)) s.width=c.width
      return { ...c, show:!!s.show, width:s.width>=88 && s.width<=460 ? Number(s.width) : c.width }
    })
  } catch { columns.value=initial() }
},{ immediate:true })
watch(columns, value=>{
  if(props.viewer) try { localStorage.setItem(storageKey(),JSON.stringify(value)) } catch { /* 禁用存储时仅本次使用 */ }
},{deep:true})
function move(i,by) { columns.value.splice(i+by,0,columns.value.splice(i,1)[0]) }
function buyable(r){return (r.status||'').split(',').includes('BUYABLE')}
function stamp(v){
  if(!v)return '—'
  // 接口返回数据库同步时间，与详情及按日期筛选保持一致。
  return String(v).replace('T',' ').slice(0,16)
}
async function copy(text){
  try { await navigator.clipboard.writeText(text); ElMessage.success('已复制') }
  catch { ElMessage.warning('浏览器不允许复制，请手动选择编码') }
}
</script>
<style scoped>
.grid-scroll{flex:1;overflow:auto;min-height:240px;scrollbar-gutter:stable}
.grid{width:100%;border-spacing:0;table-layout:fixed;color:#42516b;font-size:13px;font-variant-numeric:tabular-nums}
.grid th,.grid td{text-align:left;padding:13px 14px;border-bottom:1px solid #e9edf4;overflow-wrap:anywhere}
.grid th{position:sticky;top:0;background:#f5f7fb;z-index:2;color:#54637a;font-weight:600}
.grid td{background:white}
.grid tr:hover td{background:#f7faff}
.grid .price{text-align:left;padding-left:18px}
.grid .actions,.grid .state,.grid .owner_name{text-align:center}
@media(max-width:1450px){.grid .actions{padding-inline:6px}}
.grid .actions{position:sticky;box-shadow:-1px 0 #eef1f6;right:0;z-index:1;white-space:nowrap}
.grid th.actions{z-index:3}
button,a{font:inherit;cursor:pointer;color:inherit;background:none;border:none;padding:0;text-align:inherit}
button:hover,a,.link{color:#345ce0}
.setting,.more,.group button{display:inline-flex;gap:8px;align-items:center}
.action-strip{display:inline-flex;align-items:center;gap:clamp(4px,.45vw,10px);font-size:13px}
.action-strip button{border-radius:6px;padding:0 10px;height:30px;font-weight:500;color:#315ad4;white-space:nowrap}
.action-strip .edit-price{background:#edf3ff}
.action-strip .more{color:#364863;border:1px solid #dce4f0;gap:4px;background:white}
.action-strip button:hover{background:#e2ebff;color:#1447bf}
.action-strip .detail-btn{padding:0 6px}
.more:hover{background:#e9efff}
.grid .group td{background:#eef3fb;padding:8px 16px;font-weight:600}
.group span{color:#75849b;font-weight:400}
.product{display:flex;align-items:center;gap:15px}
.identity{flex:1;min-width:0}
.product .el-image,.placeholder{height:clamp(64px,3.8vw,78px);aspect-ratio:1;background:white;border:1px solid #edf0f5;border-radius:9px;display:grid;place-items:center;flex:none;color:#91a0b6}
.name,.english,.ranks span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%}
.title-line{display:flex;align-items:center;gap:7px;min-width:0}
.title-line .name{width:auto;min-width:0}
.brand-chip,.market-chip,.shop-chip{padding:1px 6px;font-size:11px;line-height:17px;border-radius:5px;white-space:nowrap;flex:none}
.shop-chip{background:#e9f7f4;color:#187460;max-width:22%;overflow:hidden;text-overflow:ellipsis}
.brand-chip{color:#56647a;background:#f0f3f7;max-width:24%;overflow:hidden;text-overflow:ellipsis}
.market-chip{color:#315eb2;background:#edf4ff}
.name{font-size:15px;font-weight:600;color:#1b2a42;line-height:23px}
.name:hover{color:#3157d5}
.english,.codes,.sync_time{color:#718199;font-size:12px;line-height:21px}
.codes{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:4px}
.codes button{display:inline-flex;align-items:center;gap:4px;overflow-wrap:anywhere}
.codes a{margin-left:6px;text-decoration:none}
.parent{color:#375ac8;background:#eef3ff;padding:1px 6px;border-radius:5px;font-size:12px}
.grid .competitor_asins{padding-inline:9px}
.rivals{display:flex;flex-direction:column;align-items:flex-start;gap:3px;line-height:19px;font-size:12px}
.rivals a,.rival-count{display:inline-flex;align-items:center;gap:4px;text-decoration:none;max-width:100%}
.rivals a:hover{text-decoration:underline}
.rivals .el-icon{flex:none;font-size:11px}
.rival-count{color:#556c96;font-weight:500}
.rival-title{font-weight:600;color:#233653;padding:2px 6px 9px}
.rival-list{max-height:min(340px,50vh);overflow-y:auto;font-size:13px;align-items:stretch}
.rival-list a,.rival-list span{padding:5px 7px;justify-content:space-between;border-radius:5px}
.rival-list a:hover{background:#f1f5ff}
.ranks{width:100%;line-height:21px;font-size:12px}
.ranks b{font-weight:600;color:#243d65}
.ranks small,.problem{font-size:12px}
.up,.active{color:#008266}
.down,.inactive,.problem{color:#c4522d}
.problem{display:block;margin:4px auto 0}
.state-dot:before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin:0 6px 2px 0}
.heading,.column-prefs>div{display:flex;align-items:center;justify-content:space-between;gap:6px}
.column-prefs{max-height:56vh;overflow:auto}
.column-prefs .el-checkbox{flex:1}
.column-prefs .el-input-number{width:84px}
.column-prefs .el-button{margin:0}
@media(min-width:2200px){
  .grid{font-size:14px}.english,.codes,.sync_time,.ranks{font-size:13px}
  .brand-chip,.market-chip,.shop-chip{font-size:12px}.name{font-size:16px}
}
</style>
