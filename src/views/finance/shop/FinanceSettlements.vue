<template>
  <section class="payouts">
    <div class="totals">
      <article class="paid">
        <div class="transfer-title">
          <span>所选期间 · 亚马逊已转出</span>
          <el-tooltip placement="bottom-start" effect="light">
            <template #content>
              <div class="transfer-help">
                <b>转账成功，银行卡就到账了吗？</b>
                <p>{{ transferTip }}</p>
                <div>直接绑定银行卡，查银行流水。</div>
                <div>绑定第三方收款平台，先查平台收款记录。提现到银行卡后，再查银行流水。</div>
              </div>
            </template>
            <button type="button" aria-label="查看转账成功和到账的区别"><el-icon><QuestionFilled/></el-icon>钱到哪了？</button>
          </el-tooltip>
        </div>
        <strong>{{ money(data.paid) }} <em>{{ params.currency }}</em></strong>
        <small>{{ params.start }} 至 {{ params.end }} · {{ data.paid == null ? '暂无可核对数据' : paid.length+' 笔成功转账' }}</small>
        <small>亚马逊已打款，银行卡可能还没到账。请查收款账户流水。</small>
      </article>
      <article>
        <span>最近一次同步 · 结算中余额</span>
        <strong>{{ money(data.balance?.amount) }} <em>{{ params.currency }}</em></strong>
        <small>{{ data.balance ? data.balance.group_count+' 个未结束的结算批次 · '+stamp(data.balance.observed_at) : '暂无可核对的余额记录' }}</small>
        <small>这笔钱还在结算。期间如有退款或扣费，最终打款金额会变。</small>
      </article>
      <article>
        <span>最近一次同步 · 待释放净额</span>
        <strong>{{ hasEvents ? money(data.pending.amount ?? 0) : '—' }} <em>{{ params.currency }}</em></strong>
        <small>{{ hasEvents ? data.pending.n+' 笔暂缓交易 · '+stamp(data.progress.events?.updated_at || data.progress.history?.updated_at) : '暂无同步记录' }}</small>
        <small>亚马逊暂缓处理的销售款和退款。按交易日期看收入时已算过，不要再加一次。</small>
      </article>
    </div>
    <p class="scope">这里汇总标准订单和发票订单。日期只筛选转账、结算批次及余额记录。三项金额不能相加计算利润。</p>
    <div class="records">
      <header>
        <el-radio-group v-model="view" aria-label="资金记录">
          <el-radio-button label="paid">成功转账 ({{ paid.length }})</el-radio-button>
          <el-radio-button label="groups">全部结算批次 ({{ data.groups.length }})</el-radio-button>
          <el-radio-button label="history">余额记录</el-radio-button>
        </el-radio-group>
        <span v-if="data.lifetime!=null" class="sub">已同步历史累计转出 <b>{{ money(data.lifetime) }} {{ params.currency }}</b></span>
      </header>
      <template v-if="view==='history'">
        <p>每天保留最后一次同步的结算中余额。未采集的日期留空。</p>
        <el-table :data="data.snapshots" max-height="520" empty-text="所选期间暂无余额记录">
          <el-table-column label="采集时间"><template #default="{row}">{{ stamp(row.observed_at) }}</template></el-table-column>
          <el-table-column prop="group_count" label="未结束批次" align="right"/>
          <el-table-column label="结算中余额" align="right"><template #default="{row}">{{ money(row.amount) }}</template></el-table-column>
        </el-table>
      </template>
      <template v-else>
        <p>{{ view==='paid' ? '只统计亚马逊标记为成功的转账，按发起日期归属月份。银行实际到账日期可能更晚。' : '列出与所选日期重叠或期间发起转账的完整批次。跨月批次显示整期金额，负数表示应付扣款。' }}</p>
        <el-table :data="view==='paid' ? paid : data.groups" max-height="560"
          :empty-text="view==='paid' ? '所选期间暂无成功转账，可查看全部结算批次' : '所选期间暂无结算批次'">
          <el-table-column label="转账发起时间" min-width="168">
            <template #default="{row}">{{ stamp(row.transferred) }}
              <small v-if="row.success && !row.in_period">转账在所选期间外</small>
            </template>
          </el-table-column>
          <el-table-column label="订单类型" min-width="106">
            <template #default="{row}">{{ accountTypes[row.account_type] || '未单独区分' }}</template>
          </el-table-column>
          <el-table-column label="结算周期 / 编号" min-width="216">
            <template #default="{row}">{{ row.started.slice(0,10) }} 至 {{ row.ended?.slice(0,10) || '当前' }}
              <small>{{ row.settlement_id || '暂无结算编号' }}</small>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="116"><template #default="{row}">
            <el-tooltip v-if="row.success" :content="transferTip" placement="top">
              <span class="good" tabindex="0">{{ status(row) }}</span>
            </el-tooltip>
            <span v-else :class="{bad:Number(row.amount)<0}">{{ status(row) }}</span>
          </template></el-table-column>
          <el-table-column :label="(view==='paid'?'转账金额':'结算金额')+' · '+params.currency" align="right" min-width="148">
            <template #default="{row}"><b>{{ money(row.amount) }}</b>
              <small v-if="row.converted!=null">换汇后 {{ money(row.converted) }} {{ row.converted_currency }}</small>
            </template>
          </el-table-column>
          <el-table-column label="操作" align="center" width="114" fixed="right">
            <template #default="{row}"><el-button link :type="mismatch(row)?'danger':'primary'" @click="selected=row">
              {{ mismatch(row) ? '差异详情' : '查看详情' }}
            </el-button></template>
          </el-table-column>
        </el-table>
      </template>
    </div>
    <el-drawer :model-value="!!selected" size="min(1000px,95vw)" title="结算详情" destroy-on-close @close="selected=null">
      <template v-if="selected">
        <h3>{{ status(selected) }} · {{ money(selected.amount) }} {{ params.currency }}</h3>
        <p>{{ accountTypes[selected.account_type] || '未单独区分' }} · {{ selected.started.slice(0,10) }} 至 {{ selected.ended?.slice(0,10) || '当前' }} · {{ selected.settlement_id || '暂无结算编号' }}</p>
        <p v-if="selected.success">{{ transferTip }}</p>
        <div class="formula">
          <div>期初余额<b>{{ money(selected.opening) }}</b></div><span>+</span>
          <div>本期已释放收支<b>{{ money(selected.period_net) }}</b></div><span>=</span>
          <div>ERP 核算金额<b>{{ money(selected.expected) }}</b></div>
        </div>
        <p>本期收支已排除转账记录。亚马逊结算金额 {{ money(selected.amount) }}，与 ERP 核算金额
          <b :class="{bad:Number(selected.difference)}">{{ difference(selected) }}</b>。
        </p>
        <p v-if="selected.converted!=null">换汇后 {{ money(selected.converted) }} {{ selected.converted_currency }}</p>
        <h3>亚马逊结算报告</h3>
        <template v-if="selected.report!=null">
          <p>报告总额 {{ money(selected.report) }} · 明细合计 {{ money(selected.lines) }} ·
            <b :class="{bad:reportMismatch(selected)}">{{ reportMismatch(selected)?'与结算金额存在差异':'与结算金额一致' }}</b>
          </p>
          <FinanceLines :params="params" :settlement="selected.settlement_id" @open-order="selected=null"/>
        </template>
        <p v-else>{{ selected.state==='Open'?'这个批次还在结算，结束后再核对报告。':'尚未匹配到本批次的结算报告，以上核算使用已同步的财务流水。' }}</p>
      </template>
    </el-drawer>
  </section>
</template>
<script setup>
import { computed, ref, onDeactivated } from 'vue'
import { QuestionFilled } from '@element-plus/icons-vue'
import { accountTypes, money, stamp } from '@/services/finance/shopFinance'
import FinanceLines from './FinanceLines.vue'

const props = defineProps({ data: Object, params: Object })
const selected = ref(null)
const view = ref('paid')
const transferTip = '亚马逊已向你绑定的收款账户打款。银行或收款平台可能还在处理，实际到账请以收款账户流水为准。'
const hasEvents = computed(() => props.data.progress.events?.updated_at || props.data.progress.history?.updated_at)
const paid = computed(() => props.data.groups.filter(g => g.success && g.in_period)
  .sort((a,b) => Date.parse(b.transferred)-Date.parse(a.transferred)))
function status (row) {
  if (row.state==='Open') return '结算中'
  if (row.success) return '转账成功'
  if (Number(row.amount)<0) return '应付扣款'
  return ({ Failed:'转账失败', Pending:'等待转账', Processing:'转账处理中', Disbursed:'已发起转账' })[row.transfer_status] || '待核对'
}
const reportMismatch = row => row.report!=null && (row.report!==row.lines || row.report!==row.amount)
const mismatch = row => Boolean(Number(row.difference)) || reportMismatch(row)
function difference (row) {
  if (row.difference==null) return '暂无法比较'
  return Number(row.difference) ? '相差 '+money(Math.abs(Number(row.difference))) : '一致'
}
onDeactivated(() => { selected.value=null })
</script>
<style scoped>
.totals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:18px}
article,.records{background:#fff;border:1px solid #e1e7f1;border-radius:14px;padding:20px}
article{display:grid;gap:6px;align-content:start;color:#324761}
.paid{color:white;background:linear-gradient(110deg,#193d9e,#4269e9);border-color:transparent}
strong{font-size:clamp(24px,1.8vw,32px);margin:6px 0;overflow-wrap:anywhere}
em{font-size:13px;font-weight:500;font-style:normal}
small,.sub,p{font-size:12px;line-height:1.7;color:#657790;display:block}
.paid small{color:#e3eaff}
.scope{margin:10px 2px 18px}
header,.formula{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between}
.formula{padding:18px 24px;background:#f5f8ff;color:#546887;border-radius:10px;font-size:13px}
.formula b{display:block;color:#193477;margin-top:6px;font-size:18px}
.transfer-title,.transfer-title button{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.transfer-title button{font:inherit;font-size:12px;gap:4px;color:inherit;background:none;border:0;padding:0;cursor:help}
.transfer-title .el-icon{font-size:15px}
.transfer-help{font-size:13px;line-height:1.7;white-space:normal;max-width:min(320px,75vw);padding:5px;color:#334561}
.transfer-help p{font-size:inherit;margin:6px 0;color:inherit}
.good{color:#087357;cursor:help;text-decoration:underline dotted;text-underline-offset:4px}.bad{color:#bb3d25}
@media(max-width:970px){.totals{grid-template-columns:1fr}.formula{padding:12px}}
</style>
