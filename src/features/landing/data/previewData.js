// Illustrative marketing fixtures. They are not API responses or live marketplace data.
export const landingPreviewFixture = {
  products: [
    { nameKey: 'landing.preview.items.classicTshirt', variantKey: 'landing.preview.variants.blackSizeM', sku: 'TS-BLK-M', type: 'tshirt', channels: ['shopee', 'tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
    { nameKey: 'landing.preview.items.everydaySneakers', variantKey: 'landing.preview.variants.whiteSize38', sku: 'SN-WHT-38', type: 'sneakers', channels: ['shopee', 'tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
    { nameKey: 'landing.preview.items.astronomyWatch', variantKey: 'landing.preview.variants.gold', sku: 'WT-GLD', type: 'watch', channels: ['shopee'], mapping: 'Review required', mappingKey: 'landing.preview.statuses.reviewRequired' },
    { nameKey: 'landing.preview.items.everydayTote', variantKey: 'landing.preview.variants.white', sku: 'ET-WHT', type: 'tote', channels: ['tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
  ],
  orders: [
    { id: 'SP-1042', nameKey: 'landing.preview.items.classicTshirt', channel: 'shopee', status: 'To ship', statusKey: 'landing.preview.statuses.toShip', type: 'tshirt' },
    { id: 'TK-1041', nameKey: 'landing.preview.items.everydaySneakers', channel: 'tiktok', status: 'Shipped', statusKey: 'landing.preview.statuses.shipped', type: 'sneakers' },
    { id: 'SP-1040', nameKey: 'landing.preview.items.astronomyWatch', channel: 'shopee', status: 'Completed', statusKey: 'landing.preview.statuses.completed', type: 'watch' },
    { id: 'TK-1039', nameKey: 'landing.preview.items.everydayTote', channel: 'tiktok', status: 'To ship', statusKey: 'landing.preview.statuses.toShip', type: 'tote' },
  ],
  inventory: [
    { nameKey: 'landing.preview.items.classicTshirt', sku: 'TS-BLK-M', type: 'tshirt', quantity: 48, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
    { nameKey: 'landing.preview.items.everydaySneakers', sku: 'SN-WHT-38', type: 'sneakers', quantity: 32, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
    { nameKey: 'landing.preview.items.astronomyWatch', sku: 'WT-GLD', type: 'watch', quantity: 16, sync: 'Pending', syncKey: 'landing.preview.statuses.pending' },
    { nameKey: 'landing.preview.items.everydayTote', sku: 'ET-WHT', type: 'tote', quantity: 24, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
  ],
}
