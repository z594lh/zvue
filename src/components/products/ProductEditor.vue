<template>
  <el-dialog v-model="visible" align-center width="min(930px,94vw)" :fullscreen="full" append-to-body
    class="product-editor" :close-on-click-modal="false" :before-close="beforeClose" @closed="emit('close')">
    <template #header>
      <div class="heading">
        <b>{{record.id ? record.product_name || '待确认产品' : '新增产品档案'}}</b>
        <span v-if="record.id">#{{record.id}}</span>
        <el-button text :icon="FullScreen" @click="full=!full">{{full?'还原':'最大化'}}</el-button>
      </div>
    </template>
    <el-tabs v-model="tab" @tab-change="onTab">
      <el-tab-pane label="产品资料" name="profile">
        <div class="scroll">
          <el-alert v-if="record.draft" type="warning" title="这是自动生成的草稿。请核对资料，确认前不能用于发票导出。" :closable="false"/>
          <button v-if="diffCount && listings" class="hint" @click="tab='compare'">
            Listing 有 {{diffCount}} 项资料差异 <b>查看差异 →</b>
          </button>
          <el-form label-position="top" :disabled="!editable || busy" @submit.prevent>
            <div class="profile-heading">
              <h3>基础资料</h3>
              <el-button v-if="canGenerate" class="ai-open" type="primary" plain size="small"
                :disabled="!available.length" @click="showAI=true">AI 重新生成</el-button>
              <small v-if="canGenerate && !available.length">关联有效 Listing 后可生成</small>
            </div>
            <div class="grid">
              <template v-if="!record.id">
                <el-form-item label="归属店铺" required>
                  <el-select v-model="form.shop_id" :disabled="!!record.listing_id">
                    <el-option v-for="s in shops" :key="s.id" :label="s.shop_name+' · '+marketLabel(s.marketplace_id)" :value="s.id"/>
                  </el-select>
                </el-form-item>
                <el-form-item class="double" label="Seller SKU" required>
                  <el-input v-model.trim="form.seller_sku" :disabled="!!record.listing_id" maxlength="255"/>
                </el-form-item>
              </template>
              <el-form-item class="double" label="产品中文名" required>
                <el-input v-model="form.product_name" maxlength="200" placeholder="便于运营、采购和仓库识别的名称"/>
              </el-form-item>
              <el-form-item label="品牌"><el-input v-model="form.brand" maxlength="100"/></el-form-item>
              <el-form-item label="型号"><el-input v-model="form.model" maxlength="100"/></el-form-item>
              <el-form-item label="单件重量（kg）"><el-input v-model="form.weight_kg" placeholder="最多三位小数"/></el-form-item>
              <el-form-item label="包装尺寸（cm）"><el-input v-model="form.dimensions_cm" placeholder="长 × 宽 × 高"/></el-form-item>
            </div>
            <p v-if="volume">体积 {{volume.toLocaleString()}} cm³ · 体积重参考 {{(volume/5000).toFixed(3)}} kg（按 5,000 计算，实际以物流商为准）</p>
            <h3>申报资料 <small>已保存的货值不会跟随 Listing 调价</small></h3>
            <section v-if="estimates.length" class="valuation">
              <strong>单件货值参考</strong>
              <span>最近同步的普通价 ÷ 3，向上取整，最低为 1</span>
              <div v-for="item in estimates" :key="item.listing_id" class="valuation-line">
                <span>{{item.shop_name}} · {{marketLabel(item.marketplace_id)}} · {{item.sku}}</span>
                <span>{{item.value_estimate.price}} {{item.value_estimate.currency}} ÷ 3 ≈
                  <b>{{item.value_estimate.amount}} {{item.value_estimate.currency}}</b>
                </span>
                <el-button size="small" plain type="primary" :disabled="!!form.declare_value"
                  @click="useEstimate(item)">核对后填入</el-button>
              </div>
              <small>仅供内部估算。请按实际交易凭证和目的国适用的估价规则核实，保存后才用于发票。</small>
            </section>
            <p v-else-if="!record.declare_value && listings && (record.listing_id || links.length)">
              暂无可用的普通价试算，请根据实际申报依据填写货值和币种。
            </p>
            <div class="grid">
              <el-form-item v-for="key in declaration" :key="key" :label="labels[key]">
                <el-input v-model="form[key]" :maxlength="key==='hs_code'?20:key==='currency'?3:200" :placeholder="key==='declare_value'?'最多两位小数':''"/>
              </el-form-item>
              <el-form-item label="运输属性">
                <el-checkbox v-model="form.is_electric" :true-value="1" :false-value="0">带电</el-checkbox>
                <el-checkbox v-model="form.is_magnetic" :true-value="1" :false-value="0">带磁</el-checkbox>
              </el-form-item>
              <el-form-item class="wide" label="备注"><el-input v-model="form.remark" type="textarea" :rows="2"/></el-form-item>
            </div>
            <h3>产品图片 <small v-if="record.id">{{imageSource}}</small></h3>
            <p v-if="record.id">上传主图后优先展示档案主图。恢复引用后，使用最近同步的 Listing 主图。附图单独保存。</p>
            <div class="images">
              <el-image v-if="record.image_url && !removeMain" :src="record.image_url" fit="contain" :preview-src-list="[record.image_url]"/>
              <template v-if="upload">
                <el-upload :auto-upload="false" accept="image/*" :limit="1" v-model:file-list="main">
                  <el-button>选择主图</el-button>
                </el-upload>
                <el-checkbox v-if="record.has_saved_image" v-model="removeMain" :disabled="!!main.length">恢复引用 Listing 主图</el-checkbox>
              </template>
            </div>
            <div class="images">
              <div v-for="(url,index) in kept" :key="index">
                <el-image :src="url" :preview-src-list="kept" :initial-index="index" fit="contain"/>
                <el-button v-if="upload" link @click="kept.splice(index,1)">移除</el-button>
              </div>
              <el-upload v-if="upload" :auto-upload="false" multiple accept="image/*" v-model:file-list="extras">
                <el-button>添加附图</el-button>
              </el-upload>
            </div>
          </el-form>
        </div>
      </el-tab-pane>
      <el-tab-pane v-if="record.id && listings" name="compare" :label="'资料差异 · '+diffCount">
        <div class="scroll">
          <p>建议来自最近同步的 Listing。采用后请回到产品资料核对并保存，重量和尺寸会影响成本试算。共享产品修改会作用于所有关联。</p>
          <el-empty v-if="!diffCount" description="没有可比较的差异"/>
          <article v-for="link in different" :key="link.binding_id">
            <strong>{{link.shop_name}} · {{marketLabel(link.marketplace_id)}} {{link.sku}}</strong>
            <div class="comparison legend"><span>字段</span><span>当前表单</span><span>Listing 建议</span></div>
            <div class="comparison" v-for="(val,key) in link.differences" :key="key">
              <b>{{labels[key]}}</b><span>{{display(form[key])}}</span><span>{{val}}</span>
              <el-button v-if="editable" type="primary" link :disabled="busy || form[key]===val" @click="form[key]=val">{{form[key]===val?'已采用':'采用'}}</el-button>
            </div>
          </article>
          <el-button v-if="different.length" plain type="primary" @click="tab='profile'">返回产品资料核对</el-button>
        </div>
      </el-tab-pane>
      <el-tab-pane v-if="record.id" :label="'销售关联 · '+links.length" name="links">
        <div class="scroll">
          <p>每条销售身份单独核算采购成本。新增关联会共用本档案的名称、规格和申报资料，请确认是同一实物。</p>
          <section v-for="link in links" :key="link.binding_id" class="identity">
          <div class="line">
            <div><strong>{{link.shop_name}} · {{marketLabel(link.marketplace_id)}}</strong>
              <p>{{link.sku}} · ASIN {{link.asin || '—'}} · FNSKU {{link.fnsku || '—'}}</p>
            </div>
            <el-button v-if="link.is_primary && releasable" text type="danger" :disabled="busy" @click="associate(link,'release')">归档草稿并释放 SKU</el-button>
            <el-tag v-else-if="link.is_primary" type="info">初始关联</el-tag>
            <el-button v-else-if="editable && listings" text type="danger" :disabled="busy" @click="associate(link,'unlink')">解除关联</el-button>
          </div>
          <div class="meta">
            <small>内部编号 {{link.amazon_internal_id || '未填写'}}</small>
            <a v-if="/^https?:\/\//i.test(link.sales_url)" :href="link.sales_url" target="_blank" rel="noopener noreferrer">销售链接 ↗</a>
            <el-button v-if="editable && listings" link type="primary" :disabled="busy || !!editing" @click="editing={...link}">编辑销售资料</el-button>
          </div>
          <el-form v-if="editing && editing.binding_id===link.binding_id" label-position="top" :disabled="busy">
            <el-form-item label="亚马逊内部编号"><el-input v-model.trim="editing.amazon_internal_id" maxlength="50"/></el-form-item>
            <el-form-item label="销售链接"><el-input v-model.trim="editing.sales_url" maxlength="500" placeholder="https://"/></el-form-item>
            <el-button @click="editing=null">取消</el-button>
            <el-button type="primary" @click="associate(editing,'metadata')">保存销售资料</el-button>
          </el-form>
          </section>
          <template v-if="editable && listings">
            <h3>关联已有 Listing</h3>
            <el-input v-model="keyword" clearable placeholder="搜索店铺、SKU、ASIN 或商品名" @keyup.enter="candidates(1)" @clear="candidates(1)">
              <template #append><el-button @click="candidates(1)">查询</el-button></template>
            </el-input>
            <div v-loading="loading">
              <div v-for="item in choices.list" :key="item.listing_id" class="line">
                <div><strong>{{item.shop_name}} · {{marketLabel(item.marketplace_id)}} · {{item.sku}} · {{item.asin}}</strong><p>{{item.item_name}}</p></div>
                <el-button type="primary" plain :disabled="busy" @click="associate(item,'link')">关联</el-button>
              </div>
              <el-empty v-if="!choices.total" description="没有待关联的 Listing" :image-size="65"/>
              <el-pagination v-else layout="prev,pager,next" :total="choices.total" :page-size="10" :current-page="choices.page" @current-change="candidates"/>
            </div>
          </template>
        </div>
      </el-tab-pane>
      <el-tab-pane v-if="record.id" label="修改记录" name="history">
        <div v-loading="loading" class="scroll">
          <el-empty v-if="!history.length" description="暂无变更记录，历史从本次升级开始记录"/>
          <article v-for="(h,i) in history" :key="i">
            <strong>{{actions[h.action]}} · {{h.actor || '系统'}}</strong> <small>{{h.created_at}} UTC</small>
            <p v-for="(val,key) in h.changes" :key="key">{{labels[key] || key}} · {{Array.isArray(val)?display(val[0])+' → '+display(val[1]):val}}</p>
          </article>
          <el-button v-if="more" text type="primary" @click="readHistory(historyPage+1)">加载更早记录</el-button>
        </div>
      </el-tab-pane>
    </el-tabs>
    <ProductAiPreview v-if="showAI" :record="record" :links="available" :form="form" :labels="labels"
      @close="showAI=false" @apply="applyPreview"/>
    <template #footer>
      <div class="foot">
        <el-checkbox v-if="record.draft && editable && tab==='profile'" v-model="confirmed">已核对申报资料和货值</el-checkbox>
        <el-button :disabled="busy" @click="beforeClose(()=>visible=false)">关闭</el-button>
        <el-button v-if="editable && tab==='profile'" type="primary" :loading="busy" @click="save">{{record.draft && !confirmed?'保存草稿':'保存档案'}}</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<script setup>
import { computed, ref, reactive } from 'vue'
import ProductAiPreview from './ProductAiPreview.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { FullScreen } from '@element-plus/icons-vue'
import { hasPermission } from '@/composables/usePermission'
import { marketLabel } from '@/services/amazon/marketplaces'
import { createProductWithFiles, updateProductWithFiles, getProducts, getProductHistory, setProductBinding } from '@/services/api'
const props=defineProps({record:{type:Object,required:true},shops:{type:Array,required:true}})
const emit=defineEmits(['close','changed'])
const record={...props.record}
const editable=record.id?!!record.status && hasPermission('products:edit'):hasPermission('products:create')
const upload=editable && hasPermission('products:upload_image'), listings=hasPermission('amazon_listings:page')
const visible=ref(true),full=ref(false),tab=ref('profile'),busy=ref(false),confirmed=ref(false)
const main=ref([]),extras=ref([]),removeMain=ref(false)
const imageSource=computed(()=>{
  if(main.value.length)return '保存后使用新上传的图片'
  if(removeMain.value)return '保存后恢复引用 Listing'
  if(!record.image_url)return '暂无主图'
  if(!record.has_saved_image)return '引用 Listing 主图'
  return record.image_url.includes('/static/products/')?'ERP 上传主图':'档案保存的图片链接'
})
const links=record.bindings || [], choices=ref({}),keyword=ref(''),loading=ref(false)
const history=ref([]),historyPage=ref(0),more=ref(false)
const editing=ref(null),showAI=ref(false)
const canGenerate=!!record.id && editable && listings && hasPermission('amazon_listings:sync')
const available=links.filter(item=>item.listing_id && !item.is_deleted)
function applyPreview(values){
  Object.assign(form,values)
  confirmed.value=false
  showAI.value=false
  ElMessage.success('已填入表单，请核对后保存')
}
const different=links.filter(link=>Object.keys(link.differences || {}).length)
const diffCount=different.reduce((sum,item)=>sum+Object.keys(item.differences).length,0)
const releasable=editable && listings && record.draft && record.releasable && links.length===1 && hasPermission('products:delete')
const actions={ai_fill:'AI 补全空项',initial:'AI 首次生成',metadata:'编辑销售资料',release:'释放草稿关联',sync:'同步建档',edit:'编辑资料',create:'手工建档',link:'新增关联',unlink:'解除关联',archive:'归档',restore:'恢复'}
const labels={product_name:'中文名',brand:'品牌',model:'型号',seller_sku:'销售 SKU',asin:'ASIN',sku:'SKU',shop_id:'店铺编号',
  declare_name_cn:'中文申报名',declare_name_en:'英文申报名',declare_value:'单件申报货值',currency:'币种',
  material_cn:'中文材质',material_en:'英文材质',purpose:'用途',hs_code:'HS 编码',weight_kg:'重量',dimensions_cm:'包装尺寸',
  amazon_internal_id:'亚马逊内部编号',sales_url:'销售链接',remark:'备注',is_electric:'带电',is_magnetic:'带磁',
  draft:'待确认',status:'启用',image_url:'主图',image_urls:'附图'}
const declaration=['declare_name_cn','declare_name_en','hs_code','material_cn','material_en','purpose','declare_value','currency']
const form=reactive({is_electric:0,is_magnetic:0,...record})
const estimates=listings && !record.declare_value
  ? (record.id?links:[{...record,sku:record.seller_sku}]).filter(item=>item.value_estimate)
  : []
async function useEstimate(item){
  if(form.declare_value || busy.value)return
  const {amount,currency}=item.value_estimate
  const shared=links.length>1?'这份档案的所有关联 SKU 共用该货值。':''
  try{
    await ElMessageBox.confirm(
      item.shop_name+' · '+item.sku+' 的试算值为 '+amount+' '+currency+'。'+shared+
      '请确认已核实该金额符合实际申报依据。填入时将一并设置币种，仍需保存。',
      '核对单件申报货值',{type:'warning',confirmButtonText:'已核实，填入表单',cancelButtonText:'取消'})
    form.declare_value=amount
    form.currency=currency
    confirmed.value=false
  }catch{ /* 取消时保留原表单 */ }
}
const initial=JSON.stringify(form)
function parseImages(raw){
  try{const value=JSON.parse(raw || '[]');return Array.isArray(value)?value:[]}catch{return []}
}
const kept=ref(parseImages(record.image_urls)),originalImages=JSON.stringify(kept.value)
const dirty=()=>initial!==JSON.stringify(form) || main.value.length || extras.value.length || removeMain.value || JSON.stringify(kept.value)!==originalImages
const volume=computed(()=>{
  const dims=(form.dimensions_cm || '').trim().split(/[xX×*\s]+/).map(Number)
  return dims.length===3 && dims.every(v=>v>0)?dims.reduce((a,b)=>a*b,1):0
})
const display=v=>v==null || v===''?'—':String(v)
function feedback(e){if(e!=='cancel' && e!=='close')ElMessage.error(e.response?.data?.message || e.message || '操作失败')}
async function beforeClose(done){
  if(busy.value || showAI.value)return
  if(dirty() || editing.value){
    try{await ElMessageBox.confirm('关闭后未保存的修改会丢失。','放弃修改？',{confirmButtonText:'放弃修改',cancelButtonText:'继续编辑'})}
    catch{return}
  }
  done()
}
function finish(){emit('changed');visible.value=false}
async function save(){
  if(busy.value)return
  if(editing.value)return ElMessage.warning('请先保存或取消销售资料编辑')
  if(!form.product_name?.trim() || (!record.id && (!form.seller_sku || !form.shop_id)))return ElMessage.warning('请填写中文名、店铺与 SKU')
  busy.value=true
  try{
    const fd=new FormData()
    for(const key of Object.keys(labels)){
      if(['image_url','image_urls','draft','status','sku','sales_url','amazon_internal_id'].includes(key))continue
      if(record.id && (['seller_sku','asin','shop_id'].includes(key) || form[key]===record[key]))continue
      if(form[key]!==undefined)fd.append(key,form[key]??'')
    }
    if(form.listing_id)fd.append('listing_id',form.listing_id)
    if(record.id)fd.append('revision',record.revision)
    if(confirmed.value)fd.append('confirm','1')
    if(main.value.length)fd.append('main_image',main.value[0].raw)
    if(removeMain.value)fd.append('remove_image','1')
    if(JSON.stringify(kept.value)!==originalImages)fd.append('keep_images',JSON.stringify(kept.value))
    extras.value.forEach(f=>fd.append('images',f.raw))
    if(record.id)await updateProductWithFiles(record.id,fd)
    else await createProductWithFiles(fd)
    ElMessage.success('档案已保存')
    finish()
  }catch(e){feedback(e)}finally{busy.value=false}
}
let seq=0
async function candidates(page){
  const token=++seq
  loading.value=true
  try{
    const {data}=await getProducts({tab:'pending',keyword:keyword.value,page,page_size:10})
    if(seq===token)choices.value=data.data
  }catch(e){if(seq===token){choices.value={};feedback(e)}}finally{if(seq===token)loading.value=false}
}
async function associate(item,action){
  if(editing.value && action!=='metadata')return ElMessage.warning('请先取消销售资料编辑')
  if(dirty())return ElMessage.warning('请先保存产品资料，再调整关联')
  try{
    await ElMessageBox.confirm(item.shop_name+' · '+item.sku+' 与 '+record.product_name,
      action==='metadata'?'确认修改该 SKU 的销售资料？':action==='release'?'归档后请从目标产品的销售关联中重新关联该 SKU。确认继续？':action==='link'?'确认共用此产品的申报资料？':'确认解除销售关联？',{confirmButtonText:'确认',cancelButtonText:'取消'})
    busy.value=true
    const {shop_id,sku,listing_id,asin,binding_id,amazon_internal_id,sales_url}=item
    await setProductBinding(record.id,{revision:record.revision,action,shop_id,sku,listing_id,asin,binding_id,amazon_internal_id,sales_url})
    ElMessage.success(action==='release'?'草稿已归档，请在目标产品中关联此 SKU':'关联已更新')
    finish()
  }catch(e){feedback(e)}finally{busy.value=false}
}
async function readHistory(page){
  const token=++seq
  loading.value=true
  try{
    const {data}=await getProductHistory(record.id,page)
    if(seq!==token)return
    history.value=page===1?data.data.list:history.value.concat(data.data.list)
    historyPage.value=page
    more.value=data.data.more
  }catch(e){feedback(e)}finally{if(seq===token)loading.value=false}
}
function onTab(name){
  if(name==='links' && editable && listings)candidates(1)
  if(name==='history')readHistory(1)
}
</script>
<style scoped>
.hint{display:flex;justify-content:space-between;width:100%;padding:12px 16px;color:#2b54b7;background:#eff5ff;border:0;border-radius:9px;cursor:pointer;margin:10px 0}
.comparison{display:grid;grid-template-columns:100px 1fr 1fr 60px;gap:12px;align-items:center;padding:12px 8px;overflow-wrap:anywhere}
.legend{background:#f4f7fb;color:#6a7e9e;margin-top:12px;border-radius:6px;font-size:13px}
.identity{padding:0 14px;border:1px solid #dfe7f3;border-radius:12px;margin:12px 0}
.meta{display:flex;align-items:center;gap:14px;padding:12px 4px;flex-wrap:wrap;overflow-wrap:anywhere}
.meta a{color:#345add;font-size:13px}.meta .el-button{margin-left:auto}.identity .el-form{padding:12px 4px}
@media(max-width:640px){.comparison{grid-template-columns:64px 1fr 1fr 40px;gap:6px;font-size:12px}}

.heading,.foot,.line,.images{display:flex;gap:12px;align-items:center;color:#18314c}
.heading{padding:4px 16px 0 6px;font-size:17px}.heading .el-button{margin-left:auto}
.heading span,small,p{color:#73839a;font-size:13px;font-weight:400}
.foot{justify-content:flex-end}.foot .el-checkbox{margin-right:auto}.foot .el-button{margin:0}
.scroll{max-height:calc(100dvh - 260px);min-height:320px;overflow:auto;padding:0 16px 0 5px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:20px}
.double{grid-column:span 2}.wide{grid-column:1/-1}
h3{font-size:15px;color:#152d49;margin:20px 0 16px;border-left:3px solid #345add;padding-left:9px}h3 small{margin-left:10px}
.line,article{padding:16px 4px;border-bottom:1px solid #e4eaf4;justify-content:space-between;overflow-wrap:anywhere}
p{line-height:1.6;margin:6px 0}.images{flex-wrap:wrap;margin:12px 0}.images .el-image{width:62px;height:62px;border:1px solid #e6eaf2;border-radius:9px;vertical-align:middle}
:deep(.el-form-item){margin-bottom:14px}:deep(.el-form-item__label){font-weight:500;margin-bottom:5px}
@media(max-width:760px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.foot{flex-wrap:wrap}}
</style>

<style scoped>
.valuation{background:var(--el-color-primary-light-9);border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:13px}
.valuation>span{margin-left:12px;color:var(--el-text-color-secondary)}
.valuation-line{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;margin:9px 0;overflow-wrap:anywhere}
.valuation-line span:first-child{flex:1 1 200px}
.valuation-line b{color:var(--el-color-primary);font-size:15px}
.valuation small{color:var(--el-text-color-regular)}
.profile-heading{display:flex;align-items:center;gap:12px;margin:10px 0}
.profile-heading h3{margin:0;flex:1}
.profile-heading small{color:var(--el-text-color-secondary)}
</style>
