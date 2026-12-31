import { useVisitMarks } from '@/composables/workspace/useVisitMarks'

// 流水和对账查看同一笔交易时共享标记。来源入口另按日期或差额项目区分。
export function useFinanceVisits(props, source) {
  const { visit, indicator } = useVisitMarks()
  function sourceKey(row) {
    const { shop_id, currency, start, end } = props.params
    return row.day
      ? ['day', shop_id, currency, row.day]
      : ['bridge', shop_id, currency, start, end, row.unknown ? 'unknown' : row.key]
  }
  return {
    sourceIndicator: row => indicator(sourceKey(row)),
    financeVisit: (type, id) => visit([type, props.params.shop_id, id], {
      group: source && sourceKey(source.value)
    })
  }
}
