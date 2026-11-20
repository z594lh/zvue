/** 仓储费表格共用排序：不修改原回包，不将缺值或其他币种当0。 */
export const storageSortOrders = ['descending', 'ascending', null]
export const storageCurrencies = rows => [...new Set(rows.flatMap(row => [...(row.fees || []), ...(row.aged_fees || []), ...(Object.prototype.hasOwnProperty.call(row, 'currency') ? [row] : [])].map(fee => fee.currency || '')))].sort()
export const storageSortParams = (sort, currency = '') => sort.prop && sort.order ? { sort_by: sort.prop, sort_order: sort.order, sort_currency: currency } : {}
export function sortStorageRows(rows, sort, currency = '') {
  if (!sort.prop || !sort.order) return rows
  const value = row => {
    let raw
    if (['storage_fee', 'incentive_fee', 'net_fee', 'aged_fee'].includes(sort.prop) && Array.isArray(row.fees)) {
      const fees = sort.prop === 'aged_fee' ? row.aged_fees || [] : row.fees
      const options = storageCurrencies(rows)
      if (!currency && options.length > 1) return null
      raw = fees.find(fee => (fee.currency || '') === (currency || options[0] || ''))?.[sort.prop === 'aged_fee' ? 'amount' : sort.prop]
    } else {
      if (['storage_fee','incentive_fee','net_fee','base_rate','base_fee','utilization_fee','amount','rate'].includes(sort.prop) && Object.prototype.hasOwnProperty.call(row, 'currency')) {
        const options = storageCurrencies(rows)
        if (options.length > 1 && (!currency || (row.currency || '') !== currency)) return null
      }
      raw = row[sort.prop]
    }
    return raw == null || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw)
  }
  const known = [], unknown = []
  rows.forEach((row, index) => { const number = value(row); if (number == null) unknown.push(row); else known.push({ row, index, number }) })
  known.sort((a, b) => (sort.order === 'descending' ? b.number - a.number : a.number - b.number) || a.index - b.index)
  return [...known.map(item => item.row), ...unknown]
}
