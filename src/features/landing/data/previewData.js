// Illustrative marketing fixtures. They are not API responses or live marketplace data.
export const landingPreviewFixture = {
  products: [
    { nameKey: 'landing.preview.items.wirelessMouse', variantKey: 'landing.preview.variants.black', sku: 'WM-BLK', type: 'mouse', channels: ['shopee', 'tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
    { nameKey: 'landing.preview.items.studioHeadphones', variantKey: 'landing.preview.variants.sand', sku: 'SH-SND', type: 'headphones', channels: ['shopee', 'tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
    { nameKey: 'landing.preview.items.mechanicalKeyboard', variantKey: 'landing.preview.variants.cloud', sku: 'MK-CLD', type: 'keyboard', channels: ['shopee'], mapping: 'Review required', mappingKey: 'landing.preview.statuses.reviewRequired' },
    { nameKey: 'landing.preview.items.everydayTote', variantKey: 'landing.preview.variants.olive', sku: 'ET-OLV', type: 'tote', channels: ['tiktok'], mapping: 'Mapped', mappingKey: 'landing.preview.statuses.mapped' },
  ],
  orders: [
    { id: 'SP-1042', nameKey: 'landing.preview.items.wirelessMouse', channel: 'shopee', status: 'To ship', statusKey: 'landing.preview.statuses.toShip', type: 'mouse' },
    { id: 'TK-1041', nameKey: 'landing.preview.items.studioHeadphones', channel: 'tiktok', status: 'Shipped', statusKey: 'landing.preview.statuses.shipped', type: 'headphones' },
    { id: 'SP-1040', nameKey: 'landing.preview.items.mechanicalKeyboard', channel: 'shopee', status: 'Completed', statusKey: 'landing.preview.statuses.completed', type: 'keyboard' },
    { id: 'TK-1039', nameKey: 'landing.preview.items.everydayTote', channel: 'tiktok', status: 'To ship', statusKey: 'landing.preview.statuses.toShip', type: 'tote' },
  ],
  inventory: [
    { nameKey: 'landing.preview.items.wirelessMouse', sku: 'WM-BLK', type: 'mouse', quantity: 48, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
    { nameKey: 'landing.preview.items.studioHeadphones', sku: 'SH-SND', type: 'headphones', quantity: 32, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
    { nameKey: 'landing.preview.items.mechanicalKeyboard', sku: 'MK-CLD', type: 'keyboard', quantity: 16, sync: 'Pending', syncKey: 'landing.preview.statuses.pending' },
    { nameKey: 'landing.preview.items.everydayTote', sku: 'ET-OLV', type: 'tote', quantity: 24, sync: 'Synced', syncKey: 'landing.preview.statuses.synced' },
  ],
}
