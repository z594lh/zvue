<template>
  <el-drawer :model-value="true" append-to-body :size="wide?'100%':'min(95vw, max(1000px, 76vw))'" :before-close="close" :close-on-click-modal="false" class="listing-detail-drawer">
    <template #header>
      <div class="bar">
        <b>{{ row.product_name || row.sku }}</b>
        <span>{{ row.shop_name }} · {{ row.sku }} {{ row.asin }}</span>
        <div class="spacer"/>
        <el-button text :icon="FullScreen" @click="wide=!wide">{{ wide?'还原':'最大化' }}</el-button>
      </div>
    </template>
    <div class="drawer-content" v-loading="loading">
      <el-alert v-if="error" :title="error" type="error" :closable="false"/>
      <template v-if="detail">
        <div class="hero">
          <el-image v-if="detail.main_image_url" :src="detail.main_image_url" fit="contain" :preview-src-list="[detail.main_image_url]" preview-teleported/>
          <div><h2>{{ detail.item_name || detail.sku }}</h2>
            <div class="meta">{{ [detail.brand,detail.product_type,marketLabel(detail.marketplace_id)].filter(Boolean).join(' · ') }}
              <a v-if="row.amazon_url" v-bind="visit(['asin',row.shop_id,row.marketplace_id,row.asin])" :href="row.amazon_url" target="_blank" rel="noopener">在亚马逊查看 ↗</a>
            </div>
          </div>
        </div>
        <el-tabs v-model="active" :before-leave="canLeave">
          <el-tab-pane v-for="(name,key) in tabs" :key="key" :name="key" :label="name"/>
        </el-tabs>
        <section v-if="active==='overview'">
          <h3>刊登信息</h3>
          <dl>
            <div v-for="(name,k) in fields" :key="k">
              <dt>
                {{ name }}
                <el-tooltip v-if="k==='list_price'" placement="top" :trigger="['hover','focus']"
                  content="这是刊登商品时填写的参考零售价（List Price），不代表亚马逊的定价建议或实际成交价。">
                  <button type="button" class="price-help" aria-label="建议零售价说明"><el-icon><QuestionFilled /></el-icon></button>
                </el-tooltip>
              </dt>
              <dd>{{ detail[k] ?? '—' }}</dd>
            </div>
          </dl>
          <h3>平台问题 · {{ detail.issues.length }}</h3>
          <div v-for="(issue,i) in detail.issues" :key="i" class="issue"><strong>{{ issue.severity }} · {{ issue.issue_code }}</strong> {{ issue.message }}</div>
          <p v-if="!detail.issues.length">本次同步未返回问题。</p>
          <el-button v-if="row.asin" @click="action('rank')">BSR 趋势</el-button>
          <el-button v-if="row.asin" @click="action('competitors')">竞品管理</el-button>
          <el-button @click="action('history')">修改记录</el-button>
          <details @toggle="raw=$event.target.open"><summary>原始属性 JSON</summary><pre v-if="raw">{{ pretty }}</pre></details>
        </section>
        <section v-else-if="active==='text'">
          <article v-for="(label,key) in copyFields" :key="key">
            <h3>{{ label }}</h3>
            <ListingTextEditor v-if="access.edit" ref="textEditors" v-bind="textEditorProps(key,label)" @updated="onTextUpdated" @busy="onTextBusy(key,$event)">
              <div class="copy">{{ content(key) }}</div>
            </ListingTextEditor>
            <div v-else class="copy">{{ content(key) }}</div>
          </article>
        </section>
        <section v-else-if="active==='images'">
          <ListingImageEditor v-if="access.edit" ref="imageEditor" :allow-upload="access.upload" :shop-id="row.shop_id" :sku="row.sku" :initial-images="detail.images" @updated="onImagesUpdated" @busy="onTextBusy('images',$event)"/>
          <div v-else class="gallery">
            <el-image v-for="(image,i) in detail.images" :key="i" :src="image.media_location" :preview-src-list="detail.images.map(x=>x.media_location)" :initial-index="i" preview-teleported fit="contain" loading="lazy"/>
            <el-empty v-if="!detail.images.length" description="暂无图片"/>
          </div>
        </section>
        <section v-else-if="active==='price'">
          <div class="bar"><h3>同步报价</h3><b>{{ current.discounted_price ?? current.our_price ?? '—' }} {{ current.currency }}</b>
            <del v-if="current.discounted_price!=null">{{ current.our_price }}</del><div class="spacer"/>
            <el-button @click="action('promo')">查看促销与优惠券</el-button>
            <el-button v-if="access.edit && row.kind!=='parent'" type="primary" @click="pricing=true">编辑价格</el-button>
          </div>
          <p>下表显示同步时的报价配置。限时售价有单独的生效时段。优惠券、活动和实际成交价以订单为准。</p>
          <el-table :data="detail.offers" empty-text="暂无报价">
            <el-table-column prop="audience" label="受众"/><el-table-column prop="currency" label="币种"/>
            <el-table-column prop="our_price" label="售价" align="right"/>
            <el-table-column prop="discounted_price" label="限时售价配置" align="right"/>
            <el-table-column prop="start_at" label="报价开始（UTC）" min-width="184"/>
            <el-table-column prop="end_at" label="报价结束（UTC）" min-width="184"/>
          </el-table>
          <ListingPriceEditor v-if="pricing && access.edit" :shop-name="row.shop_name" :shop-id="row.shop_id" :sku="row.sku" @updated="priceUpdated" @close="pricing=false"/>
        </section>
        <ListingVariants v-else-if="active==='variants'" ref="variants" :row="row" :editable="access.edit" @refresh="emit('refresh')"/>
      </template>
    </div>
  </el-drawer>
</template>
<script setup>
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { marketLabel } from '@/services/amazon/marketplaces'
import { computed, ref, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { FullScreen, QuestionFilled } from '@element-plus/icons-vue'
import { getAmazonListing } from '@/services/api'
import { useListingEditors } from './useListingEditors'
import ListingTextEditor from '@/components/ListingTextEditor.vue'
import ListingVariants from './ListingVariants.vue'
const { visit } = useVisitMarks()
const ListingPriceEditor=defineAsyncComponent(()=>import('@/components/ListingPriceEditor.vue'))
const ListingImageEditor=defineAsyncComponent(()=>import('@/components/ListingImageEditor.vue'))
const props=defineProps({ row:Object, rows:Array, tab:String, access:Object, maximized:Boolean })
const emit=defineEmits(['action','close','refresh','update','resize'])
const wide=computed({get:()=>props.maximized,set:v=>emit('resize',v)})
const detail=ref(null), loading=ref(true), error=ref(''), raw=ref(false), pricing=ref(false)
const textEditors=ref([]), imageEditor=ref(null), variants=ref(null)
const active=ref(props.tab)
const current=computed(()=>props.rows.find(r=>r.id===props.row.id) || props.row)
const tabs=computed(()=>({overview:'概览',text:'文案',images:'图片',price:'价格与促销',...(props.row.kind==='single'?{}:{variants:'变体'})}))
const fields={sku:'SKU',asin:'ASIN',fn_sku:'FNSKU',status:'平台状态',condition_type:'商品状况',number_of_items:'包装数量',parent_sku:'父 SKU',variation_theme:'变体主题',manufacturer:'制造商',country_of_origin:'原产地',created_date:'创建日期',last_updated_date:'平台更新日期',sync_time:'同步时间',list_price:'建议零售价',list_price_currency:'建议零售价币种'}
const copyFields={ item_name:'商品标题',title_differentiation:'商品亮点',bullet_point:'五点描述',product_description:'商品描述',generic_keyword:'搜索关键词' }
const {onTextBusy,textWriteBusy,textEditorProps,onTextUpdated,onImagesUpdated,updateListingLanguageTag}=useListingEditors(detail,computed(()=>props.row.shop_id),emit)
const pretty=computed(()=>{try{return JSON.stringify(JSON.parse(detail.value.attributes_json),null,2)}catch{return detail.value.attributes_json}})
function content(k){return textEditorProps(k,copyFields[k]).initialRows.map((r,i)=>(k==='bullet_point'?i+1+'. ':'')+r.value).join('\n') || '—'}
function action(key){emit('action',key,current.value)}
async function canLeave(){
  const editors=[...textEditors.value,imageEditor.value,variants.value].filter(Boolean)
  if(pricing.value || textWriteBusy.value || editors.some(e=>e.busy)){ElMessage.warning('请先完成当前操作');return false}
  if(editors.some(e=>e.dirty)){
    try{await ElMessageBox.confirm('还有未保存的内容，确认放弃修改？','切换内容',{confirmButtonText:'放弃修改',cancelButtonText:'继续编辑'})}
    catch{return false}
  }
  return true
}
async function close(){if(await canLeave())emit('close')}
onBeforeRouteLeave(canLeave)
let revision=0
async function read(){
  const id=++revision
  try{
    const {data}=await getAmazonListing(props.row.sku,props.row.shop_id)
    if(revision!==id)return
    const d=data.data
    if(d?.id!==props.row.id || d.shop_id!==props.row.shop_id || d.marketplace_id!==props.row.marketplace_id || d.sku!==props.row.sku)throw new Error('刊登身份已变化，请刷新列表')
    detail.value=d
    updateListingLanguageTag()
  }catch(e){error.value=e.response?.data?.message || e.message}
  finally{loading.value=false}
}
function priceUpdated(){emit('refresh');read()}
onMounted(read)
onBeforeUnmount(()=>{revision++})
</script>
<style scoped>
.bar,.hero{display:flex;align-items:center;gap:14px;min-width:0}
.spacer{flex:1}
.bar b{max-width:42%;color:#182a48;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar span,.meta,p,dt{font-size:13px;color:#687993}
.bar .el-button{margin:0}
.drawer-content{min-height:340px;margin:auto;max-width:1950px;padding:0 clamp(6px,2vw,40px) 28px}
.hero{margin-bottom:18px}
.hero .el-image{width:85px;height:85px;flex:none}
h2{font-size:17px;font-weight:600;line-height:1.55;margin:0 0 9px;color:#152642;overflow-wrap:anywhere}
a{margin-left:14px;text-decoration:none;color:#345add}
h3{font-size:15px;margin:22px 0 15px;color:#172c48}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;padding:20px;background:#f6f8fc;border-radius:10px}
.price-help{display:inline-flex;vertical-align:middle;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;background:none;color:#71839e;cursor:help}
.price-help:hover,.price-help:focus-visible{color:#345add}
dd{margin:6px 0 0;overflow-wrap:anywhere;font-size:14px}
.copy,pre,.issue{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.85}
.copy{padding:12px 16px;background:#f7f9fc;border-radius:9px;color:#2f4159}
.issue{padding:12px;margin-bottom:12px;background:#fff6e8;color:#935418}
details{margin-top:28px;color:#64748b}
summary{cursor:pointer}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:14px}
.gallery .el-image{aspect-ratio:1}
</style>
