const groups = {
  buyerChangedMind: ['Người mua đổi ý', 'Buyer changed mind', 'Buyer changed their mind'],
  outOfStock: ['Shop hết hàng', 'Out of stock', 'Seller out of stock'],
  buyerUnreachable: ['Không liên hệ được người mua', 'Could not reach buyer', 'Unable to contact buyer'],
  carrierCancelled: ['Vận chuyển / nền tảng hủy', 'Carrier cancellation', 'Carrier / platform cancellation'],
  other: ['Khác / chưa xác định', 'Other', 'Other / unspecified', 'Other / unknown'],
  damaged: ['Sản phẩm lỗi / hư hỏng', 'Damaged', 'Damaged / defective product', 'Defective / damaged product'],
  notAsDescribed: ['Không đúng mô tả', 'Sản phẩm không đúng mô tả', 'Not as described'],
  wrongProduct: ['Giao sai sản phẩm', 'Wrong product'],
  missingItems: ['Thiếu sản phẩm', 'Missing items'],
  wrongOrMissing: ['Giao sai / thiếu sản phẩm', 'Sai / thiếu sản phẩm', 'Wrong / missing product'],
}

const normalize = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim()
const aliases = new Map(Object.entries(groups).flatMap(([key, labels]) => labels.map(label => [normalize(label), key])))

// Translate only known aggregate categories; keep unrecognized API descriptions intact.
export function outcomeReasonLabel(label, t) {
  const key = aliases.get(normalize(label ?? ''))
  return key ? t(`insights.reasonLabels.${key}`) : label || '—'
}
