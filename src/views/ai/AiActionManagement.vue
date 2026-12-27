<template>
  <main class="actions" v-loading="loading">
    <header>
      <div><h1>AI 行动管理</h1><p>设置个人方案与每日托管可以提交的操作。查询资料的权限在 AI 工具中心管理。</p></div>
      <el-button :loading="loading" @click="load">刷新</el-button>
    </header>
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <template v-if="directory">
      <section class="summary">
        <div v-for="card in cards" :key="card.label"><span>{{ card.label }}</span><strong>{{ card.value }}</strong></div>
      </section>
      <section class="panel">
        <div class="filters">
          <el-radio-group v-model="family"><el-radio-button v-for="name in ['全部','商品','广告']" :key="name" :value="name">{{ name }}</el-radio-button></el-radio-group>
          <el-select v-model="mode" style="width:155px" placeholder="全部托管策略" clearable>
            <el-option v-for="(label,key) in modes" :key="key" :label="label" :value="key"/>
          </el-select>
          <el-input v-model="search" clearable placeholder="搜索行动、说明或权限码" style="width:260px"/>
          <small>版本 {{ directory.revision }} · {{ filtered.length }} 项</small>
        </div>
        <el-table :data="filtered" row-key="kind" :header-cell-style="{background:'#f7f9fc'}">
          <el-table-column label="行动 / 人工执行权限" min-width="260"><template #default="{row}">
            <strong>{{ row.name }}</strong><small>{{ row.permission }}</small>
          </template></el-table-column>
          <el-table-column label="风险" width="78" align="center"><template #default="{row}"><span :class="{danger:row.risk==='高'}">{{ row.risk }}</span></template></el-table-column>
          <el-table-column v-for="(name,key) in scenes" :key="key" :label="name" min-width="120" align="center"><template #default="{row}">
            <span :class="['mode',row.rule[key]]">{{ modes[row.rule[key]] }}</span>
          </template></el-table-column>
          <el-table-column label="变动上限" width="105" align="right"><template #default="{row}">{{ row.limit_supported ? row.rule.max_percent ? row.rule.max_percent+'%' : '未设置' : '—' }}</template></el-table-column>
          <el-table-column label="回读一致 / 执行记录" width="168" align="right"><template #default="{row}">{{ row.stats.confirmed }} / {{ row.stats.total }}</template></el-table-column>
          <el-table-column width="90" fixed="right" align="center"><template #default="{row}"><el-button link type="primary" @click="open(row)">{{ directory.editable?'配置':'查看' }}</el-button></template></el-table-column>
        </el-table>
        <p>人工执行还需确认权限和商品授权，广告操作另需 Listing 查看权限。自动执行仍受托管绑定与平台实时校验约束。</p>
      </section>
      <details><summary>最近发布记录</summary>
        <p v-if="!directory.history.length">当前使用初始策略</p>
        <p v-for="entry in directory.history" :key="entry.revision">版本 {{ entry.revision }} · {{ entry.name }} · 用户 #{{ entry.actor_id }} · {{ entry.created_at }} UTC</p>
      </details>
    </template>
    <el-drawer v-model="visible" :title="active?.name" size="min(510px, 95vw)" append-to-body destroy-on-close>
      <template v-if="active">
        <el-form label-position="top" :disabled="saving || !directory.editable">
          <el-form-item v-for="(name,key) in scenes" :key="key" :label="name">
            <el-radio-group v-model="draft[key]">
              <el-radio-button value="off">关闭</el-radio-button>
              <el-radio-button value="confirm">人工确认</el-radio-button>
              <el-radio-button v-if="key==='daily' && active.auto_allowed" value="auto">自动执行</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="active.limit_supported" label="单次相对变动上限（%，留空不限）">
            <el-input-number v-model="draft.max_percent" :min="1" :max="1000" :precision="0" :controls="false" />
          </el-form-item>
          <el-form-item label="发送给模型的行动说明">
            <el-input v-model="draft.description" type="textarea" :rows="6" maxlength="800" show-word-limit/>
            <el-button link type="primary" @click="draft.description=active.default_description">填入提示词管理中的默认说明</el-button>
          </el-form-item>
        </el-form>
        <p v-if="active.parameters.length">参数顺序 · {{ active.parameters.join(' / ') }}</p>
        <p>人工执行权限 · {{ active.permission }} · ai_chat:execute</p>
        <el-alert type="warning" :closable="false" show-icon title="发布后，该行动尚未提交的旧建议需重新生成。已提交的操作不受影响。"/>
        <el-alert v-if="issue" type="error" :closable="false" :title="issue"/>
      </template>
      <template #footer><el-button @click="visible=false">关闭</el-button>
        <el-button v-if="directory?.editable" type="primary" :loading="saving" :disabled="!draft.description?.trim()" @click="publish">发布策略</el-button>
      </template>
    </el-drawer>
  </main>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '@/services/api'
const directory=ref(null), loading=ref(false), error=ref(''), search=ref(''), family=ref('全部'), mode=ref('')
const visible=ref(false), active=ref(null), draft=ref({}), issue=ref(''), saving=ref(false)
const modes={off:'关闭',confirm:'人工确认',auto:'自动执行'}, scenes={personal:'个人方案',daily:'每日托管'}
const items=computed(()=>directory.value?.items || [])
const cards=computed(()=>[
  {label:'已登记行动',value:items.value.length},
  ...Object.entries(modes).map(([key,label])=>({label:'每日托管 · '+label,value:items.value.filter(x=>x.rule.daily===key).length}))
])
const filtered=computed(()=>items.value.filter(row=>
  (family.value==='全部'||family.value===(row.kind.startsWith('ads_')?'广告':'商品')) &&
  (!mode.value||row.rule.daily===mode.value) &&
  [row.name,row.kind,row.permission,row.rule.description].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
))
async function load(){
  loading.value=true
  error.value=''
  try{directory.value=(await api.get('/ai/actions')).data.data}
  catch(e){directory.value=null; error.value=e.response?.data?.message || '行动目录加载失败'}
  finally{loading.value=false}
}
function open(row){
  active.value=row
  const {personal,daily,description,max_percent}=row.rule
  draft.value={personal,daily,description,max_percent}
  issue.value=''
  visible.value=true
}
async function publish(){
  if(saving.value)return
  const rule={...draft.value,max_percent:draft.value.max_percent??null}
  const body={kind:active.value.kind,revision:directory.value.revision,rule}
  saving.value=true
  try{
    const auto=rule.daily==='auto'?'每日托管可以直接修改 Amazon，无需逐项确认。':''
    await ElMessageBox.confirm(active.value.name+' · 个人方案 '+modes[rule.personal]+' · 每日托管 '+modes[rule.daily]+'。'+auto,'确认发布策略',{type:'warning',confirmButtonText:'确认发布'})
    await api.put('/ai/actions',body)
    visible.value=false
    ElMessage.success('策略已发布')
    await load()
  }catch(e){if(e!=='cancel' && e!=='close')issue.value=e.response?.data?.message || '发布结果待核对，请刷新后确认'}
  finally{saving.value=false}
}
onMounted(load)
</script>
<style scoped>
.actions{max-width:1440px;margin:auto;padding:28px 32px 64px;color:#20324c;font-variant-numeric:tabular-nums}
header,.filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between}h1{font-size:24px;letter-spacing:.02em;margin:0}
p,small{font-size:13px;color:#64748b;line-height:1.8}small{display:block;font-size:12px}
.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:14px 0 20px}
.summary div,.panel,details{background:white;border-radius:14px;border:1px solid #e6ebf3;padding:20px}
.summary span{font-size:13px;color:#60728c}.summary strong{display:block;margin-top:10px;font-size:26px}
.filters{margin-bottom:18px}.filters small{margin-left:auto}
.mode{font-size:12px;padding:4px 10px;border-radius:6px;background:#eff2f6;color:#718096}
.auto{color:#007765;background:#e3f7f2}.confirm{color:#3158b7;background:#edf3ff}.danger{color:#ba5129}
details{margin-top:18px}summary{cursor:pointer;font-size:14px}
@media(max-width:950px){.actions{padding:14px}.summary{grid-template-columns:repeat(2,1fr);gap:8px}}
</style>
