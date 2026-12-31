<template>
  <main class="report-page">
    <h1><el-icon><Promotion/></el-icon>广告报表 <el-button link type="primary" @click="showGuide=true">指标说明</el-button></h1>
    <ReportWorkspace ads/>
    <el-dialog v-model="showGuide" title="广告指标解读手册" width="min(94vw,780px)" :close-on-click-modal="true" destroy-on-close>
      <div class="guide-body">
        <h4>🚦 基础流量指标</h4>
        <el-table :data="guideMetrics" size="small" style="margin-bottom:20px" :header-cell-style="{background:'#f8f9fa',color:'#555',fontWeight:600}">
          <el-table-column prop="name" label="指标" width="90" />
          <el-table-column prop="meaning" label="含义" min-width="140" />
          <el-table-column prop="formula" label="计算公式" min-width="120" />
          <el-table-column prop="judge" label="好坏判断" min-width="180" />
        </el-table>

        <h4>🔄 转化指标（7d）</h4>
        <p class="guide-tip">
          <el-icon><InfoFilled /></el-icon>
          本页展示原广告报告的 <strong>7d</strong> 订单和销售额；7d 是广告报告的转化窗口，不是只查询最近7天。上方日期筛选仍决定日报、周报、月报的统计范围。
        </p>
        <el-table :data="guideConversion" size="small" style="margin-bottom:20px" :header-cell-style="{background:'#f8f9fa',color:'#555',fontWeight:600}">
          <el-table-column prop="name" label="指标" width="100" />
          <el-table-column prop="meaning" label="含义" min-width="120" />
          <el-table-column prop="formula" label="计算公式" min-width="160" />
          <el-table-column prop="judge" label="好坏判断" min-width="180" />
        </el-table>

        <p class="guide-tip">ACOS 的分母是广告销售额，不是总销量。有花费但没有广告销售时，显示红色“— · 有花费无广告销售”；花费和广告销售均为0时，显示灰色“— · 无广告花费”。只有广告销售额为正，0广告花费才对应有效0%；数据缺失显示“数据不完整”。近期数据可能延迟回补，不能把暂无广告销售理解为最终结果。</p>

        <h4>🌰 实际例子</h4>
        <div class="guide-example">
          <p>假设一天广告数据：曝光 <strong>10,000</strong>、点击 <strong>50</strong>、花费 <strong>$30</strong>、订单 <strong>3</strong>、销售 <strong>$90</strong></p>
          <ul>
            <li><strong>CTR</strong> = 50÷10,000 = <span class="tag-good">0.5%</span> ✅（及格偏上）</li>
            <li><strong>CPC</strong> = 30÷50 = <span class="tag-good">$0.6</span> ✅（正常）</li>
            <li><strong>ACOS</strong> = 30÷90 = <span class="tag-warn">33.3%</span> ⚠️（略高，需优化）</li>
            <li><strong>ROAS</strong> = 90÷30 = <span class="tag-warn">3.0</span> ⚠️（刚好回本边缘）</li>
          </ul>
        </div>

        <h4>📌 新手看数据的优先级</h4>
        <div class="guide-priority">
          <div class="priority-item">
            <span class="priority-num">1</span>
            <div>
              <strong>第一看 ACOS 和广告花费</strong> — 先排查有花费无广告销售，再结合产品利润空间判断
            </div>
          </div>
          <div class="priority-item">
            <span class="priority-num">2</span>
            <div>
              <strong>第二看 CTR</strong> — 判断 Listing 吸引力
            </div>
          </div>
          <div class="priority-item">
            <span class="priority-num">3</span>
            <div>
              <strong>第三看 CPC</strong> — 判断竞价环境激烈程度
            </div>
          </div>
          <div class="priority-item">
            <span class="priority-num">4</span>
            <div>
              <strong>第四看 曝光</strong> — 判断流量入口够不够大
            </div>
          </div>
        </div>
      </div>
    </el-dialog>
  </main>
</template>
<script setup>
import {ref} from 'vue'
import {Promotion,InfoFilled} from '@element-plus/icons-vue'
import ReportWorkspace from '@/components/reports/ReportWorkspace.vue'
const showGuide=ref(false)
const guideMetrics = [
      { name: '曝光', meaning: '广告被展示的次数', formula: '—', judge: '曝光低 = 关键词太偏或竞价太低' },
      { name: '点击', meaning: '买家点进Listing的次数', formula: '—', judge: '点击少 = 主图/标题/价格没吸引力' },
      { name: '花费', meaning: '广告烧掉的钱', formula: '—', judge: '控制在你能承受的范围' },
      { name: 'CTR', meaning: '看到广告后点进来的比例', formula: '点击÷曝光×100%', judge: '>0.3%及格，>0.5%优秀' },
      { name: 'CPC', meaning: '每次点击成本', formula: '花费÷点击', judge: '美国站通常$0.5-$2，类目差异大' }
    ]
    const guideConversion = [
      { name: '订单(7d)', meaning: '广告带来的订单数', formula: '—', judge: '—' },
      { name: '销售(7d)', meaning: '广告带来的销售额', formula: '—', judge: '—' },
      { name: 'ACOS(7d)', meaning: '广告销售成本比', formula: '广告花费÷广告销售额×100%', judge: '≤30%绿、30%～50%黄、>50%红，仅为阅读参考；无销售不显示0%' },
      { name: 'ROAS(7d)', meaning: '广告支出回报率', formula: '销售÷花费', judge: '>3.3健康，>6优秀（1/ACOS）' }
    ]
</script>
<style scoped src="../components/reports/report-page.css"></style>
<style scoped>
.guide-body h4 {
  margin: 0 0 10px 0;
  font-size: 15px;
  color: #1f2937;
  font-weight: 600;
}

.guide-tip {
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 13px;
  color: #0369a1;
  margin-bottom: 12px;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.guide-tip .el-icon {
  margin-top: 2px;
  flex-shrink: 0;
}

.guide-example {
  background: #f8fafc;
  border-radius: 10px;
  padding: 14px 18px;
  margin-bottom: 20px;
  font-size: 13px;
  color: #374151;
}

.guide-example p {
  margin: 0 0 8px 0;
}

.guide-example ul {
  margin: 0;
  padding-left: 18px;
}

.guide-example li {
  margin: 4px 0;
}

.tag-good {
  color: #10b981;
  font-weight: 600;
}

.tag-warn {
  color: #f59e0b;
  font-weight: 600;
}

.guide-priority {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.priority-item {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #f8fafc;
  border-radius: 10px;
  padding: 12px 16px;
  font-size: 13px;
  color: #374151;
}

.priority-num {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

/* 防止排序列表头文字换行 */
.el-table th.is-sortable .cell {
  white-space: nowrap;
}
</style>
