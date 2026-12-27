<template>
  <section class="business-section">
    <header class="section-heading"><div><h2>{{ module.title }}</h2><p>{{ state }}<span v-if="data?.report_end"> · 报表截至 {{ data.report_end }}</span></p></div><el-tag type="info" effect="plain">{{ mode==='actual'?'原调用返回':'只读试查' }}</el-tag></header>
    <el-alert v-if="!data || failed" :title="readableNote(String(data?.message || data?.error || data?.reason || state))" type="warning" :closable="false"/>
    <template v-if="data">
      <details v-if="data.note" class="source-note"><summary>工具返回的口径说明</summary><p>{{ readableNote(data.note) }}</p></details>
      <p v-if="data.detail_note" class="warning-note">{{ readableNote(data.detail_note) }}</p>
      <div v-if="Array.isArray(data.rows)" class="coverage-strip"><span>本次返回 <b>{{ data.rows.length }}</b> 条</span><span>归档总量 <b>{{ data.total_in_archive ?? data.total ?? '未记录' }}</b></span><span>还有未返回 <b>{{ data.has_more==null?'未记录':data.has_more?'是':'否' }}</b></span><span v-if="data.byte_limited">受到字节预算限制</span></div>
      <el-alert v-if="data.has_more || data.byte_limited" title="这是部分返回，不代表AI已看过其余资料；需要更多时请另作只读试查。" type="warning" :closable="false"/>
      <details v-if="data.source_coverage?.length" class="source-coverage"><summary>查看各类报告的来源 / 归档覆盖（不能跨报告相加）</summary><AiToolTable :rows="data.source_coverage" :columns="['kind','scope','total_objects','selected_objects','omitted_objects']"/></details>

      <template v-if="detailFields[module.tool]">
        <p v-if="data.source_limited" class="warning-note">超过本次归档条数，当前只展示已保留的记录。</p>
        <p v-if="data.read_at" class="source-note">读取时间 {{ data.read_at }} · {{data.currency}}</p>
        <p v-if="rows[0]?.source==='promotion_snapshot'" class="source-note">
          {{rows[0].status==='missing'?'暂无促销快照，不能据此判断没有促销。':'促销快照（UTC） '+rows[0].captured_at+' · 匹配 '+rows[0].matches+' 项商品级优惠。'}}
          日报均价可能包含估算，活动不代表每一单都享受优惠。
        </p>
        <el-table v-if="previewColumns.length" :data="pageRows.filter(r=>r.source!=='promotion_snapshot')" stripe scrollbar-always-on>
          <el-table-column v-for="(key,i) in previewColumns" :key="key" :fixed="i===0?'left':false"
            :label="labels[key]" :min-width="key==='age_buckets'?340:key.endsWith('_id')?185:135">
            <template #default="{row}">{{displayValue(row,key)}}</template>
          </el-table-column>
        </el-table>
      </template>
      <template v-else-if="module.tool==='get_asin_overview'">
        <div class="identity-card"><span class="eyebrow">工具实际返回的商品范围</span><h3>{{ data.identity?.asin || 'ASIN未提供' }}</h3><AiToolValue :value="pick(data.identity,['shop_name','skus','currency','region'])"/></div>
        <h3>库存</h3><AiToolTable v-if="data.inventory?.length" :rows="data.inventory" :columns="['seller_sku','fulfillable_quantity','inbound_working_quantity','inbound_shipped_quantity','inbound_receiving_quantity','sync_time']"/><p v-else class="empty-note">本次未提供库存记录。</p>
        <h3 v-if="data.products?.length">商品资料</h3><AiToolTable v-if="data.products?.length" :rows="data.products" :columns="['product_name','sku','product_type']"/>
        <h3>报告日期与缺口说明</h3><AiToolValue v-if="data.time" :value="pick(data.time,['report_end','read_start','business_timezone','ads_timezone','notice'])"/><p class="empty-note">{{ gapText }}</p><AiToolValue v-if="gaps?.length" :value="gaps"/>
      </template>

      <template v-else-if="module.tool==='read_listing'">
        <div v-for="(row,index) in pageRows" :key="index" class="listing-card">
          <div class="record-heading"><h3>{{ row.sku || 'SKU未提供' }}</h3><span>{{ row.asin }} · {{ row.brand || '品牌未提供' }}</span></div>
          <p v-if="row.key_fields" class="warning-note">此回包只有文案摘要。未返回的完整文案不会从当前库补入，不能认为AI已经读过。</p>
          <section v-for="field in listingFields" :key="field" class="listing-field"><h4>{{ fieldLabel(field) }}</h4><p v-if="row.content_policy?.fields?.[field]" class="field-policy">本次返回的限制：{{ policyText(row.content_policy.fields[field]) }}</p>
            <AiToolValue v-if="hasField(row,field)" :value="listingValue(row,field)"/>
            <p v-else class="empty-note">本次未提供{{ row.other_field_counts?.[field]!=null?`完整内容（只记录数量 ${row.other_field_counts[field]}）`:'' }}</p>
          </section>
          <details><summary>此SKU的其他返回字段与原文</summary><AiToolValue :value="row"/><pre>{{ pretty(row) }}</pre></details>
        </div>
      </template>

      <template v-else-if="module.tool==='read_business'">
        <div class="metric-toolbar"><el-select v-model="selectedSku" placeholder="选择SKU" aria-label="经营SKU"><el-option v-for="(r,i) in rows" :key="i" :value="i" :label="r.sku || `第${i+1}条`"/></el-select><el-select v-model="window" placeholder="本次未返回窗口" aria-label="经营统计窗口"><el-option v-for="w in windows" :key="w" :value="w" :label="windowLabel(w)"/></el-select></div>
        <p class="window-note">{{ windowNotice }} · 仅显示实际返回的窗口；未返回指标保持未知。</p>
        <div class="metric-cards"><div v-for="key in ['sales_qty','sales_amount','net_profit','ad_cost','tacos']" :key="key"><span>{{ fieldLabel(key) }}</span><strong>{{ formatValue(key,businessPeriod[key],rowCurrency(businessRow,currency)) }}</strong></div></div>
        <h3>该SKU已返回的窗口对比</h3><AiToolTable :rows="businessPeriods" :columns="['window','sales_qty','sales_amount','ad_cost','net_profit','acos','tacos','profit_margin','coverage']" :currency="rowCurrency(businessRow,currency)"/>
        <h3>逐日明细</h3><AiToolTable v-if="businessRow?.daily" :rows="matrixRows(businessRow.daily)" :columns="businessRow.daily.columns || []" :currency="rowCurrency(businessRow,currency)"/><p v-else class="empty-note">此回包没有逐日明细，不能从滚动汇总推算每天数据。</p>
      </template>

      <template v-else-if="module.tool==='read_advertising'">
        <p class="warning-note">活动 / 广告组 / 广告位可能包含其他SKU。不同报告口径不能互相累加；窗口为空不等于没有花费。</p>
        <div class="metric-toolbar"><el-select v-model="adKind" aria-label="广告报告类型" placeholder="全部已返回报告类型"><el-option value="" label="全部已返回报告类型"/><el-option v-for="k in adKinds" :key="k" :value="k" :label="reportLabel(k)"/></el-select><el-select v-model="window" aria-label="广告统计窗口" placeholder="本次未返回窗口"><el-option v-for="w in windows" :key="w" :value="w" :label="windowLabel(w)"/></el-select><el-radio-group v-model="metricGroup" size="small"><el-radio-button value="effect">花费与成交</el-radio-button><el-radio-button value="traffic">曝光与点击</el-radio-button></el-radio-group></div>
        <p class="window-note">{{ windowNotice }} · 某条记录缺此窗口时显示“未提供”，不挪用其他窗口。</p>
        <AiToolTable :rows="adsRows" :columns="adColumns" :window="window" :currency="currency"/>
        <p v-if="rows.some(r=>r.total_objects!=null)" class="empty-note">上表为各报告汇总；对象总数与归档数量见每条“完整记录”，并非所有投放 / 搜索词明细。</p>
      </template>

      <template v-else-if="module.tool==='read_storage_fees' && data.result_type === 'native_estimate'">
        <p class="source-note">亚马逊原生滚动估算 · {{ data.scope === 'shop' ? '店铺报告覆盖小计' : '当前ASIN' }}，不是指定自然月账单。</p>
        <el-table :data="pageRows" border><el-table-column v-if="data.scope !== 'shop'" prop="seller_sku" label="SKU" min-width="160" /><el-table-column prop="snapshot_date" label="报告日期" min-width="120" /><el-table-column prop="currency" label="币种" width="90" /><el-table-column prop="amount" label="原生估算" min-width="130" /><el-table-column prop="reason" label="资料状态" min-width="160"><template #default="{row}">{{ row.reason || (row.stale ? '已过期，仅供参考' : '已提供') }}</template></el-table-column></el-table>
      </template>
      <template v-else-if="module.tool==='read_storage_fees'">
        <p class="source-note">{{ data.scope === 'shop' ? '当前店铺汇总' : '当前ASIN' }} · 冻结于 {{ data.as_of || '未提供' }}；下表只展示本次返回月份。</p>
        <el-table :data="pageRows" border>
          <el-table-column prop="month" label="月份" width="105" />
          <el-table-column label="月均库存" min-width="115" align="right"><template #default="{row}">{{ row.average_quantity == null ? '—' : Number(row.average_quantity).toLocaleString() }}</template></el-table-column>
          <el-table-column label="仓储费" min-width="135" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="storage_fee" /></template></el-table-column>
          <el-table-column label="抵扣" min-width="120" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="incentive_fee" /></template></el-table-column>
          <el-table-column label="净仓储费" min-width="135" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" /></template></el-table-column>
          <el-table-column label="超龄费" min-width="120" align="right"><template #default="{row}"><FeeAmounts :fees="row.aged_fees" field="amount" /></template></el-table-column>
        </el-table>
      </template>
      <template v-else-if="module.tool==='read_competitors'">
        <p class="warning-note">仅显示本次工具返回的绑定竞品；销量是父体所有跟卖的预测量，不是本店销量。报告采集日与经营报表截止日分别查看，缺失不补0。</p>
        <p v-if="!rows.length && !failed" class="empty-note">本次冻结资料中没有绑定竞品记录。</p>
        <article v-for="(row,index) in pageRows" :key="index" class="listing-card">
          <div class="record-heading"><h3>绑定竞品 {{ row.query_asin }}</h3><span>绑定SKU：{{ (row.bound_skus || []).join(' / ') }}</span></div>
          <p v-if="row.latest_attempt">最近采集 {{ row.latest_attempt.record_date }} · {{ spriteStates[row.latest_attempt.status] || row.latest_attempt.status }} {{ row.latest_attempt.error_message || '' }}</p>
          <p v-if="!row.product" class="warning-note">{{ row.reason || '未提供成功报告' }}</p>
          <template v-else>
            <p>实际导出商品 {{ row.product.asin }} · 采集 {{ row.product.record_date }} · 近30天 · {{ row.product.currency }}</p>
            <p v-if="row.product.asin!==row.query_asin" class="warning-note">实际导出的是另一变体，指标不能冒充查询ASIN的子体销量。</p>
            <AiToolTable :rows="[row.product.report_fields]" :columns="['ASIN','Product Title','Brand','Sales','Monthly Revenue($)','Price($)','Category BSR','Ratings','Rating']"/>
            <details><summary>查看全部来源字段与证据编号</summary><p>证据：{{ row.evidence_id }} · 任务 {{ row.product.task_id }} · 文件 {{ row.product.file_id }}</p><AiToolTable :rows="[row.product.report_fields]" :columns="Object.keys(row.product.report_fields || {})"/></details>
          </template>
        </article>
      </template>

      <template v-else-if="['read_keywords','read_keyword_history'].includes(module.tool)">
        <p class="warning-note">关键词流量为卖家精灵返回的快照口径，不是ERP单日销量；词组保留原文。日期与排名缺失时不推测。</p>
        <AiToolValue v-if="data.snapshot || module.meta?.snapshot" :value="{snapshot:data.snapshot || module.meta.snapshot}"/>
        <p v-if="module.meta?.total_keywords!=null" class="source-note">源关键词 {{ module.meta.total_keywords }} 个，本模块仅返回 {{ rows.length }} 个；未返回的词不能视为AI已读。</p>
        <div class="metric-toolbar"><el-radio-group v-model="metricGroup" size="small"><el-radio-button value="effect">排名与流量占比</el-radio-button><el-radio-button value="traffic">搜索规模与竞价</el-radio-button></el-radio-group></div>
        <AiToolTable :rows="rows" :columns="keywordColumns" :currency="currency"/>
        <template v-if="module.meta?.recent_history?.length"><h3>概览附带的历史快照</h3><p class="source-note">{{ module.meta.history_note }}</p><details v-for="(version,i) in module.meta.recent_history" :key="i"><summary>查看第 {{ i+1 }} 份历史快照（仅本次返回的词）</summary><AiToolValue :value="{snapshot:version.snapshot}"/><AiToolTable :rows="matrixRows(version)" :columns="['keyword','organic_rank','sponsored_rank','traffic_share','organic_share','sponsored_share']"/></details></template>
      </template>

      <template v-else-if="['read_pricing','simulate_price'].includes(module.tool)">
        <p class="warning-note">下列利润场景是公式测算，不是实际历史利润或销量预测；这里只读，不修改售价。</p>
        <article v-for="(row,index) in priceRows" :key="index" class="pricing-card"><h3>{{ row.sku || 'SKU未提供' }} <small>{{ row.currency || '币种未提供' }}</small></h3><p v-if="row.note" class="source-note">{{ row.note }}</p>
          <template v-if="row.offers"><h4>当前报价（回包记录）</h4><AiToolTable :rows="row.offers" :columns="['audience','our_price','discounted_price','currency','updated_at']" :currency="rowCurrency(row)"/></template>
          <template v-if="row.unit_costs"><h4>单位成本</h4><AiToolValue :value="pick(row.unit_costs,['fba','purchase','headway','fixed_total','commission_rate','exchange_rate'])" :currency="rowCurrency(row)"/><details><summary>成本取值来源</summary><AiToolValue :value="row.unit_costs.sources"/></details></template>
          <template v-if="row.assumptions"><h4>本次测算假设</h4><AiToolValue :value="row.assumptions" :currency="rowCurrency(row)"/></template>
          <h4>{{ row.scenarios?'售价 / 费用假设对应的利润':'测算结果' }}</h4><AiToolTable v-if="row.scenarios" :rows="row.scenarios" :columns="['price','assumed_ad_rate','assumed_refund_rate','profit_amount','profit_rate','total_cost']" :currency="rowCurrency(row)"/><AiToolValue v-else :value="row.result" :currency="rowCurrency(row)"/>
          <template v-if="row.target_price_examples"><h4>目标利润率对应的售价示例</h4><AiToolTable :rows="row.target_price_examples" :columns="['target_profit_rate','suggested_price','actual_profit_rate','profit_amount']" :currency="rowCurrency(row)"/></template>
          <details><summary>本条完整数据、来源与警告</summary><AiToolValue :value="row"/><pre>{{ pretty(row) }}</pre></details>
        </article>
      </template>

      <template v-else>
        <p v-if="module.tool==='read_observations'" class="warning-note">观察计划不代表已经执行；未发送 / 待核实与平台已确认分开记录，尚未到期不下效果结论。</p>
        <article v-for="(row,index) in pageRows" :key="index" class="history-card">
          <template v-if="module.tool==='read_chat_history'"><p class="record-time">{{ row.created_at || '记录时间未提供' }}（原返回时间）</p><h4>提问</h4><p class="chat-question">{{ row.question ?? '未提供' }}</p><h4>AI回答</h4><p class="chat-answer">{{ row.answer ?? '未提供' }}</p></template>
          <template v-else><h3>{{ row.label || row.summary || row.ref || '业务记录' }}</h3><AiToolValue :value="mainRecord(row)" :currency="rowCurrency(row,currency)"/><template v-if="row.baseline || row.post_evidence"><details><summary>修改前基线与修改后资料（工具实际返回）</summary><AiToolValue :value="pick(row,['baseline','post_evidence'])" :currency="rowCurrency(row,currency)"/></details></template><details><summary>完整业务记录与技术原文</summary><AiToolValue :value="row"/><pre>{{ pretty(row) }}</pre></details></template>
        </article>
        <p v-if="!rows.length" class="empty-note">{{ state }}。这不代表没有历史改动，也不能据此认定数据完整。</p>
        <template v-if="data.execution_facts?.length"><h3>另附的实际执行状态</h3><AiToolTable :rows="data.execution_facts" :columns="['label','status','accepted','submitted_at','verified_at','note']" :currency="currency"/></template>
      </template>
      <el-pagination v-if="cardMode && rows.length>10" v-model:current-page="page" :page-size="10" :total="rows.length" layout="prev, pager, next, total"/>
      <details class="module-original"><summary>本模块查询条件、所有返回字段与原始 JSON</summary><p>原始位置：{{ module.path }}。未适配字段仍完整保留在此，不会因阅读模板省略而丢失。</p><pre v-if="module.query">{{ pretty(module.query) }}</pre><pre>{{ pretty(data) }}</pre></details>
    </template>
  </section>
</template>
<script setup>
import { computed,ref,watch } from 'vue'
import { dictionaryLabel } from '@/utils/businessDictionary'
import { spriteStates } from '@/utils/sellersprite'
import { actualWindows,fieldLabel,formatValue,matrixRows,moduleState,periodAt,pretty,readableNote,reportKind,rowCurrency } from '@/utils/aiToolData'
import AiToolValue from './AiToolValue.vue'
import AiToolTable from './AiToolTable.vue'
import FeeAmounts from './reports/storage-fees/FeeAmounts.vue'
const props=defineProps({module:{type:Object,required:true},currency:{type:String,default:''},time:{type:Object,default:()=>({})},mode:{type:String,default:''}})
const window=ref(''),selectedSku=ref(0),adKind=ref(''),metricGroup=ref('effect'),page=ref(1)
const data=computed(()=>props.module.data),rows=computed(()=>Array.isArray(data.value?.rows)?data.value.rows:[])
const state=computed(()=>data.value?.status==='empty'?'当前范围没有匹配记录':moduleState(data.value)),failed=computed(()=>!data.value || !!data.value.error || ['error','failed','too_large','budget_exceeded','empty','unavailable','disabled'].includes(data.value.status))
const windows=computed(()=>actualWindows(rows.value)),businessRow=computed(()=>rows.value[selectedSku.value]),businessPeriod=computed(()=>periodAt(businessRow.value || {},window.value))
const businessPeriods=computed(()=>matrixRows(businessRow.value?.periods).map(r=>({...r,coverage:businessRow.value.periods.coverage?.[r.window]})))
const adKinds=computed(()=>[...new Set(rows.value.map(reportKind).filter(Boolean))]),adsRows=computed(()=>rows.value.filter(r=>!adKind.value || reportKind(r)===adKind.value))
const adColumns=computed(()=>[...(!adKind.value && adKinds.value.length>1?['kind']:[]),'campaign_name','label',...(metricGroup.value==='effect'?['cost','purchases_7d','sales_7d','acos']:['impressions','clicks','ctr','cpc'])])
const keywordColumns=computed(()=>['keyword',...(props.module.tool==='read_keyword_history'?['snapshot']:[]),...(metricGroup.value==='effect'?['organic_rank','sponsored_rank','traffic_share','organic_share','sponsored_share']:['weekly_impressions','monthly_searches','monthly_purchases','purchase_rate','ppc'])])
const listingFields=['item_name','title_differentiation','bullet_point','product_description','generic_keyword']
const priceRows=computed(()=>props.module.tool==='simulate_price'?[data.value]:rows.value.slice((page.value-1)*10,page.value*10))
const detailFields={
  read_inbound_plans:['name','sku','status','plan_quantity','allocated_quantity','packed_quantity','pending_quantity','inbound_plan_id','created_at','sync_time'],
  read_shipments:['shipment_confirmation_id','sku','status','destination_warehouse_id','quantity','allocated_quantity','packed_quantity','shipment_id','inbound_plan_id','sync_time'],
  read_headway:['report_date','sku','sales_qty','headway_cost'],
  read_ad_groups:['campaign','name','state','default_bid','group_id','campaign_id','synced_at'],
  read_inventory_history:['snapshot_date','sku','available','inbound','age_buckets','fnsku','data_at'],
  read_competitor_prices:['record_date','bound_asin','sampled_asin','price','prime_price'],
  read_sku_profit:['report_date','sku','sales_qty','sales_amount','avg_selling_price','net_profit','profit_margin','gross_profit','product_cost','fba_fees','platform_fees','ad_cost','headway_cost','refund_amount','other_fees'],
  read_promotions:['sku','report_date','sales_qty','avg_selling_price','sales_amount','promotionTitle','promotionType','benefit','schedule','status','customerSegments','purchaseRequirements']
}
const labels={
  name:'名称',sku:'SKU',status:'状态',plan_quantity:'计划数量',allocated_quantity:'分配数量',packed_quantity:'装箱数量',pending_quantity:'待分配数量',
  inbound_plan_id:'入库计划编号',created_at:'创建时间',sync_time:'同步时间',shipment_confirmation_id:'货件编号',destination_warehouse_id:'目的仓',quantity:'数量',shipment_id:'货件 ID',
  report_date:'日报日期',sales_qty:'销量',headway_cost:'分摊头程费用',campaign:'广告活动',state:'状态',default_bid:'默认竞价',group_id:'广告组编号',campaign_id:'广告活动编号',
  synced_at:'同步时间',snapshot_date:'快照日期',available:'可售',inbound:'在途',age_buckets:'库龄分布（区间有重叠）',fnsku:'FNSKU',data_at:'数据时间',
  record_date:'采集日期',bound_asin:'绑定 ASIN',sampled_asin:'采集 ASIN',price:'售价',prime_price:'会员价',sales_amount:'销售额',avg_selling_price:'日报成交均价',
  net_profit:'净利润',profit_margin:'利润率（原值）',gross_profit:'毛利润',product_cost:'商品成本',fba_fees:'配送费',platform_fees:'平台费',ad_cost:'广告费',refund_amount:'退款',other_fees:'其他费用',
  promotionTitle:'促销名称',promotionType:'促销类型',benefit:'促销权益',schedule:'活动时间',customerSegments:'适用人群',purchaseRequirements:'购买条件'
}
const previewColumns=computed(()=>detailFields[props.module.tool]?.filter(k=>rows.value.some(row=>row[k]!=null)) || [])
function displayValue(row,key){
  const value=row[key]
  if(key==='age_buckets' && Array.isArray(value))return value.map(r=>r.tier+' 天 · '+r.quantity+' 件').join(' / ')
  if(typeof value==='object' && value!=null)return JSON.stringify(value)
  return value??'—'
}
const pageRows=computed(()=>rows.value.slice((page.value-1)*10,page.value*10))
const cardMode=computed(()=>!['read_business','read_advertising','read_keywords','read_keyword_history','get_asin_overview'].includes(props.module.tool))
const gaps=computed(()=>data.value?.gaps ?? data.value?.data_gaps)
const gapText=computed(()=>gaps.value==null?'本次未提供缺口信息。':gaps.value.length?'本次记录了以下资料缺口。':'本次未报告缺口，但这不证明数据完整。')
const windowNotice=computed(()=>{const actual=props.time.windows?.find(w=>w.key===window.value);return actual?`${windowLabel(window.value)}：${actual.start} ～ ${actual.end}`:`${window.value?windowLabel(window.value):'统计窗口未提供'}：起止日期未提供`})
/** 仅挑选原对象确实存在的字段，不产生不存在的零或业务说明值。 */
function pick(object,keys){return Object.fromEntries(keys.filter(k=>object && Object.prototype.hasOwnProperty.call(object,k)).map(k=>[k,object[k]]))}
/** 统计窗口名称统一复用字典，原始日期仅使用回包time.windows。 */
function windowLabel(key){return dictionaryLabel('data.window',key,key)}
/** 广告报告中文名称取共享字典，未知分类明确保留原代码供核对。 */
function reportLabel(key){return dictionaryLabel('ads.report',key,`未配置报告类型（${key}）`)}
/** 判断完整文案或摘要是否真的提供了字段；空数组与缺字段不同。 */
function hasField(row,field){return Object.prototype.hasOwnProperty.call(row.fields || row.key_fields || {},field)}
/** 原值直接供全文阅读；不能从其他记录补全概览省略的文案。 */
function listingValue(row,field){return (row.fields || row.key_fields || {})[field]}
/** 限制只读本次返回的规则，不推断或更新实际亚马逊规范。 */
function policyText(policy){return Object.entries(policy).filter(([k])=>['min_chars','max_chars','min_items','max_items','max_utf8_bytes','help'].includes(k)).map(([k,v])=>`${fieldLabel(k)}：${v}`).join('；')}
/** 历史主区只提取真实行动/状态/观察字段；完整对象另行折叠保存。 */
function mainRecord(row){
  if(row.record){const record={...row.record};for(const key of ['previous_value','new_value']){if(typeof record[key]==='string'){try{record[key]=JSON.parse(record[key])}catch{/* 非JSON前后值保持原文，不能误解任意业务文本。 */}}}return record}
  return pick(row,['kind','status','phase','report_date','changed_at','confirmed_at','submitted_at','verified_at','accepted','before','after','proposed_after','subject','unit','constraints','started_on','due_on','duration_days','elapsed_days','remaining_days','observation_plan','original_reason','progress_note','question','summary','actions','note'])
}
/** 切换数据从真实窗口中优先选近7日；没有近7日只选真实第一项。 */
function reset(){window.value=windows.value.includes('d7')?'d7':windows.value[0] || '';selectedSku.value=0;adKind.value='';metricGroup.value='effect';page.value=1}
watch(()=>props.module,reset,{immediate:true})
</script>
<style scoped>
.business-section :deep(.table-cell){color:#344d6b}.business-section :deep(.value-item>b){flex-shrink:0;min-width:20px}.business-section :deep(.readable-value){font-size:14px}.business-section :deep(.el-alert){margin:14px 0}
.business-section>.source-note{margin:6px 0}.section-heading{padding-bottom:10px!important;margin-bottom:12px!important}.coverage-strip{margin:12px 0!important}
.business-section{min-width:0}.section-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;border-bottom:1px solid #e9eef5;padding-bottom:14px;margin-bottom:18px}.section-heading h2{font-size:22px;margin:0 0 8px;color:#233e60}.section-heading p,.source-note,.window-note{font-size:12px;color:#7d8fa7;line-height:1.9;margin:5px 0}.source-note{white-space:pre-wrap}.coverage-strip{display:flex;gap:24px;flex-wrap:wrap;border:1px solid #e2eaf3;border-radius:8px;padding:13px 16px;color:#71849d;font-size:12px;margin:16px 0}.coverage-strip b{color:#344f70;margin-left:6px}.identity-card{background:#f2f7ff;border:1px solid #dce8f9;border-radius:12px;padding:22px;margin:20px 0}.eyebrow{font-size:11px;color:#7894b7}.identity-card h3{font-size:24px;margin:8px 0 18px}h3{font-size:16px;color:#314e70;margin:28px 0 12px}h4{font-size:14px;color:#405d80;margin:18px 0 10px}.metric-toolbar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:20px 0 10px}.metric-toolbar .el-select{width:230px}.metric-cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin:22px 0}.metric-cards>div{background:#f5f8fd;border:1px solid #e6edf7;border-radius:10px;padding:18px 14px}.metric-cards span{display:block;font-size:12px;color:#7890ae;margin-bottom:12px}.metric-cards strong{font-size:20px;font-variant-numeric:tabular-nums;color:#243f62;overflow-wrap:anywhere}.empty-note,.record-time{font-size:12px;color:#8999ae;line-height:1.9;padding:10px 0}.warning-note{font-size:12px;line-height:1.9;background:#fff8ea;border-left:3px solid #efc06a;padding:12px 16px;color:#927244;margin:16px 0}.listing-card,.pricing-card,.history-card{border:1px solid #e1e9f3;border-radius:12px;padding:22px;margin:18px 0;background:#fff}.record-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.record-heading h3{margin:0}.record-heading span{color:#8699b3;font-size:12px}.listing-field{padding:8px 0 18px;border-bottom:1px solid #edf1f7}.listing-field:last-of-type{border:0}.field-policy{font-size:12px;line-height:1.8;color:#8798ae}.chat-question,.chat-answer{white-space:pre-wrap;line-height:1.9;font-size:14px;padding:16px;border-radius:8px;overflow-wrap:anywhere}.chat-question{background:#f3f0ff}.chat-answer{background:#f4f8fc}.history-card h3{margin:0 0 16px}.source-coverage,.module-original,details{margin:20px 0;font-size:12px;color:#7890ad}summary{cursor:pointer;line-height:1.8}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto;background:#f5f8fc;padding:16px;line-height:1.8}.el-pagination{justify-content:flex-end;margin:18px 0}@media(max-width:1000px){.metric-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){.listing-card,.pricing-card,.history-card{padding:14px}.section-heading h2{font-size:19px}.metric-toolbar .el-select{width:100%}.coverage-strip{gap:12px}.metric-cards strong{font-size:17px}}
</style>
