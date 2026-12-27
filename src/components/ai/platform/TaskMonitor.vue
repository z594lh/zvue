<template>
  <section class="box">
    <div class="strip"><h3>任务队列</h3><div>
      <el-tag :type="data.worker?.online?'success':'warning'">{{data.worker?.message||'读取中'}}</el-tag>
      <el-button style="margin-left:12px" @click="load">刷新</el-button>
    </div></div>
    <el-alert v-if="error" type="error" :title="error" :closable="false"/>
    <el-alert v-else-if="data.worker && !data.worker.online" type="error" show-icon :closable="false"
      title="AI 后台离线，排队任务暂时无法处理" description="请检查 AI Worker 服务。重启后请先核对待核实任务的回执，避免重复提交。"/>
    <el-alert v-else-if="data.counts?.unknown" type="warning" show-icon :closable="false"
      :title="'有 '+data.counts.unknown+' 项任务未收到可靠回执，请先核对执行记录'"/>
    <div class="metric-row">
      <div v-for="k in ['queued','running','failed','unknown']" :key="k">{{states[k]}}<b>{{data.counts?.[k]??'—'}}</b></div>
      <div>摘要待处理 / 运行中<b>{{data.memory?.queued||0}} / {{data.memory?.running||0}}</b></div>
    </div>
    <div class="strip">
      <el-select v-model="status" clearable placeholder="全部状态" style="width:180px" @change="filter">
        <el-option v-for="(label,key) in states" :key="key" :label="label" :value="key"/>
      </el-select>
      <span class="hint">全部留存任务 · 每 15 秒刷新 · 最近心跳 {{time(data.worker?.last_heartbeat_at)}} 北京时间</span>
    </div>
    <el-table :data="data.list||[]" stripe>
      <el-table-column prop="id" label="任务" width="82"/>
      <el-table-column prop="session_id" label="会话" width="80"/>
      <el-table-column prop="actor_name" label="发起人" min-width="104"/>
      <el-table-column label="业务" min-width="115"><template #default="{row}">{{row.task_type==='daily'?'每日托管':row.task_type==='execute'?'确认执行':row.chat_mode==='proposal'?'生成方案':row.guidance?'托管指导':'对话'}}</template></el-table-column>
      <el-table-column label="登记时间（北京）" min-width="182"><template #default="{row}">{{time(row.created_at)}}</template></el-table-column>
      <el-table-column label="状态" min-width="105"><template #default="{row}"><el-tag :type="colors[row.status]||'info'">{{states[row.status]||row.status}}</el-tag></template></el-table-column>
      <el-table-column prop="elapsed" label="耗时（秒）" width="110"/>
      <el-table-column label="阶段 / 异常代码" min-width="170"><template #default="{row}">{{row.error_code||phases[row.phase]||states[row.phase]||row.phase}}</template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :page-size="20" :total="data.total||0" layout="total,prev,pager,next" @current-change="load"/>
  </section>
</template>
<script setup>
import {ref,onMounted,onBeforeUnmount,onActivated,onDeactivated} from 'vue'
import {getTasks} from '@/services/ai/platform'
const states={queued:'排队中',running:'运行中',failed:'失败',unknown:'待核实',completed:'已完成',cancelled:'已取消'}
const phases={preparing:'准备资料',analyzing:'分析中',supplementing:'补充资料',correcting:'校验纠正',processing_reply:'校验回答',executing:'执行与回读'}
const colors={completed:'success',failed:'danger',running:'primary',unknown:'warning'}
const time=s=>s?new Date(/Z$|[+-]\d\d:\d\d$/.test(s)?s:s+'Z').toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—'
const status=ref(''),page=ref(1),data=ref({}),error=ref('')
let seq=0,timer,active=false
function filter(){page.value=1;load()}
async function load(){
  const id=++seq
  clearTimeout(timer)
  try{const res=await getTasks(status.value||'',page.value);if(id===seq){data.value=res.data.data;error.value=''}}
  catch(e){if(id===seq)error.value=e.response?.data?.message||'未能刷新，当前为上次读取结果'}
  finally{if(id===seq && active)timer=setTimeout(load,15000)}
}
function start(){if(!active){active=true;load()}}
function stop(){seq++;active=false;clearTimeout(timer)}
onMounted(start);onActivated(start);onDeactivated(stop);onBeforeUnmount(stop)
</script>
<style scoped>.el-pagination{margin-top:18px;justify-content:flex-end}</style>
