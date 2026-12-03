import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  ChevronDown,
  Search,
  RefreshCw,
  Check,
  CheckCircle2,
  X,
  Package,
  Zap,
  Star,
  AlertCircle,
  ArrowUpRight
} from 'lucide-react'
import { productApi, inventoryApi } from '@/services/api/operations'
import { Select } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import ProductSkuTable from './components/ProductSkuTable'
import { StatusBadge } from '@/shared/ui/status-badge'
import styles from './ProductsPage.module.css'
import { t as translateGlobal, useI18n } from '@/shared/i18n'
import ReconciliationWizardModal from './components/ReconciliationWizardModal'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'

function formatMoney(amount) {
  if (amount == null) return '—'
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount)
}

const FALLBACK_PRODUCT_IMAGE = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='1.5'><rect width='18' height='18' x='3' y='3' rx='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/></svg>"

function resolveOptimizedImageUrl(url, size = 160) {
  if (!url) return FALLBACK_PRODUCT_IMAGE
  if (url.includes('googleusercontent.com/d/') && !url.includes('=s') && !url.includes('=w')) {
    return `${url}=s${size}`
  }
  return url
}

function resolveShopeeProductUrl(url, platformItemId) {
  if (url) {
    return url.replace('https://shopee-simulator.onrender.com/product/', 'https://shopiz-kappa.vercel.app/product/')
  }
  if (platformItemId) {
    return `https://shopiz-kappa.vercel.app/product/${platformItemId}`
  }
  return null
}

export default function ProductsPage() {
  const { t } = useI18n()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [selectedProductId, setSelectedProductId] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [channelFilter, setChannelFilter] = useState('ALL')
  const [stockFilter, setStockFilter] = useState('ALL')

  // Live Connection Status
  const [isShopeeConnected, setIsShopeeConnected] = useState(false)
  const [isTiktokConnected, setIsTiktokConnected] = useState(false)

  // Sync state
  const [isSyncingShopee, setIsSyncingShopee] = useState(false)
  const [isSyncingTiktok, setIsSyncingTiktok] = useState(false)

  // Modals
  const [mappingModal, setMappingModal] = useState(null)
  const [onboardingWizardOpen, setOnboardingWizardOpen] = useState(false)
  const [comparisonModalProduct, setComparisonModalProduct] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  // Inline Stock Edit State
  const [editingStockSkuId, setEditingStockSkuId] = useState(null)
  const [stockInputVal, setStockInputVal] = useState('')
  const [isSavingStock, setIsSavingStock] = useState(false)

  // Inline Cost Price (Giá vốn / COGS) Edit State
  const [editingCostSkuId, setEditingCostSkuId] = useState(null)
  const [costInputVal, setCostInputVal] = useState('')
  const [isSavingCost, setIsSavingCost] = useState(false)

  const showToast = useCallback((msg, type = 'success') => {
    setToastMessage({ text: msg, type })
    setTimeout(() => setToastMessage(null), 4000)
  }, [])

  const isPlatformConnected = useCallback((res) => {
    if (!res) return false
    const status = String(res.status || '').toUpperCase()
    if (status === 'CONNECTED') return true
    if ((res.shopId || res.shop_id) && !['DISCONNECTED', 'ERROR', 'REVOKED'].includes(status)) {
      return true
    }
    return false
  }, [])

  // Check channel connections on mount and focus
  const checkConnections = useCallback(async () => {
    try {
      const shopeeRes = await shopeeApi.connection().catch(() => null)
      setIsShopeeConnected(isPlatformConnected(shopeeRes))
    } catch {
      setIsShopeeConnected(false)
    }

    try {
      const tiktokRes = await tiktokApi.connection().catch(() => null)
      setIsTiktokConnected(isPlatformConnected(tiktokRes))
    } catch {
      setIsTiktokConnected(false)
    }
  }, [isPlatformConnected])

  useEffect(() => {
    checkConnections()
    window.addEventListener('focus', checkConnections)
    return () => window.removeEventListener('focus', checkConnections)
  }, [checkConnections])

  // Load Unified Catalog from API
  const loadCatalog = useCallback(async () => {
    setLoading(true)
    setError(null)
    checkConnections()
    try {
      const res = await productApi.unified({ size: 100 })
      const data = res?.content || (Array.isArray(res) ? res : [])
      setProducts(data)
    } catch (err) {
      console.error('Failed to load unified catalog:', err)
      setError(err.message || translateGlobal('catalog.products.messages.loadError'))
    } finally {
      setLoading(false)
    }
  }, [checkConnections])

  useEffect(() => {
    loadCatalog()
  }, [loadCatalog])

  function selectProduct(id) {
    setSelectedProductId(id)
    setEditingStockSkuId(null)
    setEditingCostSkuId(null)
  }

  // Inline Stock Update
  const startEditStock = (skuId, currentVal) => {
    setEditingStockSkuId(skuId)
    setStockInputVal(String(currentVal ?? 0))
  }

  const saveEditStock = async (skuId) => {
    const newQty = parseInt(stockInputVal, 10)
    if (isNaN(newQty) || newQty < 0) {
      showToast(t('catalog.products.messages.invalidStock'), 'error')
      setEditingStockSkuId(null)
      return
    }

    setIsSavingStock(true)
    try {
      await inventoryApi.adjust(skuId, newQty)
      setProducts(prev => prev.map(p => ({
        ...p,
        skus: p.skus.map(s => s.id === skuId ? { ...s, availableQuantity: newQty } : s)
      })))
      setEditingStockSkuId(null)
      showToast(t('catalog.products.messages.stockUpdated', { qty: newQty }))
    } catch (err) {
      console.error('Failed to adjust stock:', err)
      showToast(err.message || t('catalog.products.messages.stockUpdateFailed'), 'error')
    } finally {
      setIsSavingStock(false)
    }
  }

  // Inline Cost Price (COGS / Giá vốn) Update
  const startEditCost = (skuId, currentVal) => {
    setEditingCostSkuId(skuId)
    setCostInputVal(currentVal != null ? String(Math.round(Number(currentVal))) : '')
  }

  const saveEditCost = async (skuId) => {
    const trimmed = costInputVal.trim()
    const parsed = trimmed === '' ? null : Number(trimmed)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      showToast(t('catalog.products.messages.invalidCostPrice'), 'error')
      return
    }
    setIsSavingCost(true)
    try {
      await productApi.updateSkuCostPrice(skuId, parsed)
      setProducts(prev => prev.map(p => ({
        ...p,
        skus: p.skus.map(s => s.id === skuId ? { ...s, costPrice: parsed } : s)
      })))
      setEditingCostSkuId(null)
      showToast(parsed != null
        ? t('catalog.products.messages.costPriceUpdated', { price: formatMoney(parsed) })
        : t('catalog.products.messages.costPriceCleared'))
    } catch (err) {
      console.error('Failed to update SKU cost price:', err)
      showToast(err.message || t('catalog.products.messages.costPriceUpdateFailed'), 'error')
    } finally {
      setIsSavingCost(false)
    }
  }

  // Bind mapping from Modal
  const handleConfirmBind = async (skuId, platform, selectedListing) => {
    try {
      await productApi.bindMapping({
        skuId,
        platform,
        platformItemId: selectedListing.itemId,
        externalSkuId: selectedListing.externalSkuId,
        sellerSku: selectedListing.sellerSku,
        platformPrice: selectedListing.price,
        productUrl: selectedListing.productUrl
      })

      setMappingModal(null)
      showToast(t('catalog.products.messages.linkedSuccess', {
        platform: platform === 'SHOPEE' ? 'Shopee' : 'TikTok Shop',
        externalSkuId: selectedListing.externalSkuId
      }))
      loadCatalog()
    } catch (err) {
      console.error('Failed to bind SKU mapping:', err)
      showToast(err.message || t('catalog.products.messages.bindFailed'), 'error')
    }
  }

  // Unlink mapping
  const handleUnlink = async (linkId, skuCode, platformLabel) => {
    if (!window.confirm(t('catalog.products.messages.unlinkConfirm', { skuCode, platform: platformLabel }))) return
    try {
      await productApi.unbindMapping(linkId)
      showToast(t('catalog.products.messages.unlinkedSuccess', { skuCode, platform: platformLabel }))
      loadCatalog()
    } catch (err) {
      console.error('Failed to unbind mapping:', err)
      showToast(err.message || t('catalog.products.messages.unlinkFailed'), 'error')
    }
  }

  // Sync actions
  const handleSyncShopee = async () => {
    if (!isShopeeConnected || isSyncingShopee) return
    setIsSyncingShopee(true)
    try {
      const res = await shopeeApi.importProducts()
      showToast(t('catalog.products.messages.shopeeSyncCompleted', {
        count: res?.productsSeen || res?.imported || t('catalog.products.messages.shopeeProductsFallback')
      }))
      loadCatalog()
    } catch (err) {
      console.error('Shopee sync failed:', err)
      showToast(err.message || t('catalog.products.messages.shopeeSyncFailed'), 'error')
    } finally {
      setIsSyncingShopee(false)
    }
  }

  const handleSyncTiktok = async () => {
    if (!isTiktokConnected || isSyncingTiktok) return
    setIsSyncingTiktok(true)
    try {
      const res = await tiktokApi.autoImport()
      showToast(t('catalog.products.messages.tiktokSyncCompleted', {
        status: res?.status ?? t('catalog.products.messages.tiktokImportCompleted'),
        imported: res?.importedCount ?? 0,
        linked: res?.linkedExistingCount ?? 0,
        skipped: res?.skippedCount ?? 0,
        limitNote: res?.status === 'STOPPED_SKU_LIMIT' ? t('catalog.products.messages.tiktokPlanLimitReached') : ''
      }))
      loadCatalog()
    } catch (err) {
      console.error('TikTok sync failed:', err)
      showToast(err.message || t('catalog.products.messages.tiktokSyncFailed'), 'error')
    } finally {
      setIsSyncingTiktok(false)
    }
  }

  // Filter products
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const matchesSearch =
        product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.skus.some(s => s.skuCode.toLowerCase().includes(searchTerm.toLowerCase()) || (s.variantName && s.variantName.toLowerCase().includes(searchTerm.toLowerCase())))

      if (!matchesSearch) return false

      const totalAvail = product.skus.reduce((sum, s) => sum + (s.availableQuantity || 0), 0)
      if (stockFilter === 'IN_STOCK' && totalAvail <= 0) return false
      if (stockFilter === 'OUT_OF_STOCK' && totalAvail > 0) return false

      if (channelFilter === 'SHOPEE') {
        if (!product.skus.some(s => Boolean(s.shopeeMapping))) return false
      } else if (channelFilter === 'TIKTOK') {
        if (!product.skus.some(s => Boolean(s.tiktokMapping))) return false
      } else if (channelFilter === 'UNMAPPED') {
        const hasUnmapped = product.skus.some(s => {
          const missingShopee = isShopeeConnected && !s.shopeeMapping
          const missingTiktok = isTiktokConnected && !s.tiktokMapping
          if (!isShopeeConnected && !isTiktokConnected) {
            return !s.shopeeMapping && !s.tiktokMapping
          }
          return missingShopee || missingTiktok
        })
        if (!hasUnmapped) return false
      } else if (channelFilter === 'SUGGESTIONS') {
        if (!product.skus.some(s => Boolean(s.suggestedMapping))) return false
      }

      return true
    })
  }, [products, searchTerm, channelFilter, stockFilter, isShopeeConnected, isTiktokConnected])

  const totalSkuCount = useMemo(() => products.reduce((acc, p) => acc + p.skus.length, 0), [products])
  const unmappedSkuCount = useMemo(() => {
    return products.reduce((acc, p) => {
      return acc + p.skus.filter(s => {
        const missingShopee = isShopeeConnected && !s.shopeeMapping
        const missingTiktok = isTiktokConnected && !s.tiktokMapping
        if (!isShopeeConnected && !isTiktokConnected) {
          return !s.shopeeMapping && !s.tiktokMapping
        }
        return missingShopee || missingTiktok
      }).length
    }, 0)
  }, [products, isShopeeConnected, isTiktokConnected])

  const hasSuggestions = useMemo(() => {
    return products.some(p => p.skus.some(s => Boolean(s.suggestedMapping)))
  }, [products])

  const canUseWizard = isShopeeConnected && isTiktokConnected

  const selectedProduct = filteredProducts.find(product => product.id === selectedProductId) || filteredProducts[0] || null
  const selectedStock = selectedProduct?.skus.reduce((total, sku) => total + (sku.availableQuantity || 0), 0) || 0
  const stockOptions = [
    ['ALL', t('catalog.products.filters.stockAll')],
    ['IN_STOCK', t('catalog.products.filters.stockInStock')],
    ['OUT_OF_STOCK', t('catalog.products.filters.stockOutOfStock')],
  ]
  const clearFilters = () => { setSearchTerm(''); setChannelFilter('ALL'); setStockFilter('ALL') }

  return (
    <div className={styles.page}>
      <section className={styles.surface} aria-labelledby="catalog-title">
        <header className={styles.header}>
          <h1 id="catalog-title">{t('catalog.products.title')}<span>{products.length}</span></h1>
          <div className={styles.headerActions}>
            <Button variant="outline" disabled={!canUseWizard} title={t(canUseWizard ? 'catalog.products.tooltips.wizardEnabled' : 'catalog.products.tooltips.wizardRequiresBoth')} onClick={() => setOnboardingWizardOpen(true)}><Zap size={16} aria-hidden="true" />{t('catalog.products.actions.reconciliationWizard')}</Button>
            <Button variant="outline" statusTone={isSyncingShopee ? 'processing' : undefined} disabled={!isShopeeConnected || isSyncingShopee} title={t(isShopeeConnected ? 'catalog.products.tooltips.syncShopeeEnabled' : 'catalog.products.tooltips.shopeeNotConnected')} onClick={handleSyncShopee}><RefreshCw size={16} className={isSyncingShopee ? 'animate-spin' : ''} aria-hidden="true" />{t(isSyncingShopee ? 'catalog.products.actions.syncing' : 'catalog.products.actions.syncShopee')}</Button>
            <Button variant="outline" statusTone={isSyncingTiktok ? 'processing' : undefined} disabled={!isTiktokConnected || isSyncingTiktok} title={t(isTiktokConnected ? 'catalog.products.tooltips.syncTiktokEnabled' : 'catalog.products.tooltips.tiktokNotConnected')} onClick={handleSyncTiktok}><RefreshCw size={16} className={isSyncingTiktok ? 'animate-spin' : ''} aria-hidden="true" />{t(isSyncingTiktok ? 'catalog.products.actions.syncing' : 'catalog.products.actions.syncTiktok')}</Button>
          </div>
        </header>
        <div className={styles.toolbar}>
          <div className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label={t('catalog.products.filters.searchPlaceholder')} placeholder={t('catalog.products.filters.searchPlaceholder')} value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
            {searchTerm && <Button size="icon-sm" variant="ghost" aria-label={t('catalog.products.actions.clearSearch')} onClick={() => setSearchTerm('')}><X size={14} aria-hidden="true" /></Button>}
          </div>
          <Select.Root value={stockFilter} onValueChange={setStockFilter}>
            <Select.Trigger className={styles.stockTrigger} aria-label={t('catalog.products.layout.stockFilter')}><Select.Value /><ChevronDown size={14} aria-hidden="true" /></Select.Trigger>
            <Select.Portal><Select.Content className={styles.filterPopup} position="popper" sideOffset={6} collisionPadding={16}><Select.Viewport>
              {stockOptions.map(([key, label]) => <Select.Item key={key} value={key} className={styles.filterOption}><Select.ItemText>{label}</Select.ItemText><Select.ItemIndicator><Check size={14} aria-hidden="true" /></Select.ItemIndicator></Select.Item>)}
            </Select.Viewport></Select.Content></Select.Portal>
          </Select.Root>
          <div className={styles.filters} role="group" aria-label={t('catalog.products.layout.channelFilter')}>
            {[
              ['ALL', t('catalog.products.filters.all', { count: products.length })],
              ['SHOPEE', t('catalog.products.filters.shopeeLinked')],
              ['TIKTOK', t('catalog.products.filters.tiktokLinked')],
              ['UNMAPPED', t('catalog.products.filters.unmapped', { count: unmappedSkuCount })],
              ...(hasSuggestions ? [['SUGGESTIONS', t('catalog.products.filters.suggestions')]] : []),
            ].map(([key, label]) => <Button key={key} variant={channelFilter === key ? 'default' : 'outline'} aria-pressed={channelFilter === key} onClick={() => setChannelFilter(key)}>{label}</Button>)}
          </div>
        </div>
        {loading ? <div className={styles.state} role="status"><RefreshCw size={24} className="animate-spin" aria-hidden="true" /><StatusBadge tone="processing">{t('catalog.products.table.loading')}</StatusBadge></div>
          : error ? <div className={styles.state}><AlertCircle size={28} aria-hidden="true" /><StatusBadge tone="error" role="alert">{error}</StatusBadge><Button onClick={loadCatalog}>{t('catalog.products.actions.retry')}</Button></div>
          : !selectedProduct ? <div className={styles.state}><Package size={32} aria-hidden="true" /><h2>{t('catalog.products.table.emptyTitle')}</h2>{products.length > 0 && <Button variant="outline" onClick={clearFilters}>{t('catalog.products.actions.clearFilters')}</Button>}</div>
          : <div className={styles.split}>
            <nav className={styles.productList} aria-label={t('catalog.products.layout.productList')}>
              {filteredProducts.map(product => <button key={product.id} type="button" className={styles.productItem} aria-current={product.id === selectedProduct.id ? 'true' : undefined} onClick={() => selectProduct(product.id)}>
                <img src={resolveOptimizedImageUrl(product.imageUrl)} alt="" loading="lazy" decoding="async" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = FALLBACK_PRODUCT_IMAGE }} />
                <span><strong>{product.name}</strong><small>{t('catalog.products.table.skuVariantPlural', { count: product.skus.length })} · {t('catalog.products.table.availableCount', { count: product.skus.reduce((total, sku) => total + (sku.availableQuantity || 0), 0) })}</small></span>
              </button>)}
            </nav>
            <section className={styles.detail} aria-labelledby="selected-product-title">
              <header className={styles.detailHeader}>
                <div><h2 id="selected-product-title">{selectedProduct.name}</h2><p>{t('catalog.products.table.skuVariantPlural', { count: selectedProduct.skus.length })} · {t('catalog.products.table.availableCount', { count: selectedStock })}</p>
                  <div className={styles.productLinks}>
                    {resolveShopeeProductUrl(selectedProduct.shopeeProductUrl, selectedProduct.skus[0]?.shopeeMapping?.platformItemId) && <a href={resolveShopeeProductUrl(selectedProduct.shopeeProductUrl, selectedProduct.skus[0]?.shopeeMapping?.platformItemId)} target="_blank" rel="noopener noreferrer">{t('catalog.products.table.shopeeSimLink')}<ArrowUpRight size={13} aria-hidden="true" /></a>}
                    {selectedProduct.tiktokProductUrl && <a href={selectedProduct.tiktokProductUrl} target="_blank" rel="noopener noreferrer">{t('catalog.products.table.tiktokSimLink')}<ArrowUpRight size={13} aria-hidden="true" /></a>}
                  </div>
                </div>
                <Button variant="outline" title={t('catalog.products.tooltips.compareChannels')} onClick={() => setComparisonModalProduct(selectedProduct)}>{t('catalog.products.actions.compare')}<ArrowUpRight size={16} aria-hidden="true" /></Button>
              </header>
              <div className={styles.detailBody}>
                <ProductSkuTable product={selectedProduct} channelFilter={channelFilter} isShopeeConnected={isShopeeConnected} isTiktokConnected={isTiktokConnected}
                  editingStockSkuId={editingStockSkuId} stockInputVal={stockInputVal} isSavingStock={isSavingStock}
                  onStartEditStock={startEditStock} onStockInputChange={setStockInputVal} onSaveEditStock={saveEditStock} onCancelEditStock={() => setEditingStockSkuId(null)}
                  editingCostSkuId={editingCostSkuId} costInputVal={costInputVal} isSavingCost={isSavingCost}
                  onStartEditCost={startEditCost} onCostInputChange={setCostInputVal} onSaveEditCost={saveEditCost} onCancelEditCost={() => setEditingCostSkuId(null)}
                  onOpenMapping={(sku, platform) => setMappingModal({ sku, platform, product: selectedProduct })} onUnlink={handleUnlink} formatMoney={formatMoney} />
              </div>
            </section>
          </div>}
        <footer className={styles.footer}>
          <span>{t('catalog.products.footer.showingPrefix')}<strong>{filteredProducts.length}</strong>{t('catalog.products.footer.showingOf')}<strong>{products.length}</strong>{t('catalog.products.footer.showingSuffix', { skuCount: totalSkuCount })}</span>
        </footer>
      </section>

      {/* Visual SKU Mapping Modal */}
      {mappingModal && (
        <VisualSkuMappingModal
          sku={mappingModal.sku}
          platform={mappingModal.platform}
          product={mappingModal.product}
          onClose={() => setMappingModal(null)}
          onConfirm={handleConfirmBind}
        />
      )}

      {/* Side-by-Side Product Channel Comparison Modal */}
      {comparisonModalProduct && (
        <ProductComparisonModal
          product={comparisonModalProduct}
          onClose={() => setComparisonModalProduct(null)}
        />
      )}

      {/* Onboarding Reconciliation Wizard Modal */}
      {onboardingWizardOpen && (
        <ReconciliationWizardModal
          products={products}
          onClose={() => setOnboardingWizardOpen(false)}
          onNotify={showToast}
          onComplete={() => {
            setOnboardingWizardOpen(false)
            showToast(t('catalog.products.messages.reconciliationCompleted'))
            loadCatalog()
          }}
        />
      )}

      {/* Floating Feedback Toast */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: '#171717',
          color: '#ffffff',
          borderRadius: 0,
          padding: '12px 18px',
          fontSize: '13px',
          fontWeight: 500,
          boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          zIndex: 9999
        }}>
          <CheckCircle2 size={16} style={{ color: '#4ade80' }} />
          <span>{toastMessage.text}</span>
          <X size={14} style={{ cursor: 'pointer', marginLeft: '6px', color: '#a3a3a3' }} onClick={() => setToastMessage(null)} />
        </div>
      )}
    </div>
  )
}

// -------------------------------------------------------------
// Component: VisualSkuMappingModal
// -------------------------------------------------------------
function VisualSkuMappingModal({ sku, platform, product, onClose, onConfirm }) {
  const { t } = useI18n()
  const [filterText, setFilterText] = useState('')
  const [loading, setLoading] = useState(true)
  const [unmappedListings, setUnmappedListings] = useState([])
  const [selectedListing, setSelectedListing] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const platformLabel = platform === 'SHOPEE' ? 'Shopee' : 'TikTok Shop'

  useEffect(() => {
    async function loadPool() {
      setLoading(true)
      try {
        const res = await productApi.unmappedListings(platform)
        const pool = Array.isArray(res) ? res : (res?.data || [])
        setUnmappedListings(pool)

        // Pre-select AI suggested match if present
        if (sku.suggestedMapping && sku.suggestedMapping.platform === platform) {
          const match = pool.find(i => i.externalSkuId === sku.suggestedMapping.externalSkuId)
          if (match) {
            setSelectedListing(match)
            return
          }
        }
        setSelectedListing(pool[0] || null)
      } catch (err) {
        console.error('Failed to load unmapped listings:', err)
      } finally {
        setLoading(false)
      }
    }
    loadPool()
  }, [platform, sku.suggestedMapping])

  const filteredListings = unmappedListings.filter(item =>
    (item.name && item.name.toLowerCase().includes(filterText.toLowerCase())) ||
    (item.externalSkuId && item.externalSkuId.toLowerCase().includes(filterText.toLowerCase())) ||
    (item.sellerSku && item.sellerSku.toLowerCase().includes(filterText.toLowerCase()))
  )

  const sortedListings = useMemo(() => {
    return [...filteredListings].sort((a, b) => {
      const aIsMatch = sku.suggestedMapping?.externalSkuId === a.externalSkuId ? 1 : 0
      const bIsMatch = sku.suggestedMapping?.externalSkuId === b.externalSkuId ? 1 : 0
      return bIsMatch - aIsMatch
    })
  }, [filteredListings, sku.suggestedMapping])

  const handleConfirm = async () => {
    if (!selectedListing || submitting) return
    setSubmitting(true)
    try {
      await onConfirm(sku.id, platform, selectedListing)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.45)',
      backdropFilter: 'blur(2px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '16px'
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: 0,
        border: '1px solid #e5e5e5',
        width: '100%',
        maxWidth: '560px',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#171717' }}>
              {t('catalog.products.mappingModal.title', { platform: platformLabel })}
            </h3>
            <span style={{ fontSize: '12px', color: '#737373' }}>
              {t('catalog.products.mappingModal.subtitle')}
            </span>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#737373', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {/* Target SKU Summary Card */}
        <div style={{ padding: '16px 24px 0' }}>
          <div style={{
            background: '#fafafa',
            border: '1px solid #e5e5e5',
            borderRadius: 0,
            padding: '12px 16px',
            fontSize: '12px'
          }}>
            <div style={{ color: '#737373', marginBottom: '4px' }}>{t('catalog.products.mappingModal.targetSkuLabel')}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: '13px',
                background: '#ffffff',
                border: '1px solid #d4d4d4',
                padding: '2px 8px',
                borderRadius: 0,
                color: '#171717'
              }}>
                {sku.skuCode}
              </span>
              <span style={{ fontWeight: 600, color: '#171717' }}>{sku.variantName}</span>
              <span style={{ color: '#737373' }}>• {formatMoney(sku.basePrice)}</span>
            </div>
            <div style={{ marginTop: '4px', fontSize: '11px', color: '#a3a3a3' }}>
              {t('catalog.products.mappingModal.productLabel', { name: product.name })}
            </div>
          </div>
        </div>

        {/* Search */}
        <div style={{ padding: '12px 24px 0' }}>
          <input
            type="text"
            placeholder={t('catalog.products.mappingModal.filterPlaceholder', { platform: platformLabel })}
            value={filterText}
            onChange={e => setFilterText(e.target.value)}
            style={{
              width: '100%',
              height: '34px',
              padding: '0 10px',
              border: '1px solid #e5e5e5',
              borderRadius: 0,
              fontSize: '12px',
              outline: 'none'
            }}
          />
        </div>

        {/* Listings Pool */}
        <div style={{ padding: '12px 24px 16px', maxHeight: '280px', overflowY: 'auto', display: 'grid', gap: '8px' }}>
          {loading ? (
            <div style={{ padding: '30px 0', textAlign: 'center', color: '#737373', fontSize: '12px' }}>
              {t('catalog.products.mappingModal.loading')}
            </div>
          ) : sortedListings.length === 0 ? (
            <div style={{ padding: '30px 0', textAlign: 'center', color: '#737373', fontSize: '12px' }}>
              {t('catalog.products.mappingModal.empty')}
            </div>
          ) : (
            sortedListings.map(item => {
              const isSelected = selectedListing?.externalSkuId === item.externalSkuId
              const isRecommended = sku.suggestedMapping?.externalSkuId === item.externalSkuId

              return (
                <div
                  key={item.externalSkuId}
                  onClick={() => setSelectedListing(item)}
                  style={{
                    border: '1px solid',
                    borderColor: isSelected ? '#171717' : '#e5e5e5',
                    background: isSelected ? '#fafafa' : '#ffffff',
                    borderRadius: 0,
                    padding: '12px 14px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                    <div>
                      {isRecommended && (
                        <span style={{
                          display: 'inline-block',
                          background: '#171717',
                          color: '#ffffff',
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 0,
                          marginBottom: '4px'
                        }}>
                          {t('catalog.products.mappingModal.recommendedMatch', { confidence: sku.suggestedMapping.confidence })}
                        </span>
                      )}
                      <div style={{ fontWeight: 600, fontSize: '13px', color: '#171717' }}>
                        {item.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#737373', marginTop: '2px' }}>
                        {t('catalog.products.mappingModal.extSkuLabel')} <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#171717' }}>{item.externalSkuId}</span>
                        {item.sellerSku && <span> {t('catalog.products.mappingModal.sellerSkuLabel')} {item.sellerSku}</span>}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '13px', color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                        {formatMoney(item.price)}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '14px 24px',
          borderTop: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '8px',
          background: '#fafafa'
        }}>
          <button
            onClick={onClose}
            disabled={submitting}
            style={{
              padding: '8px 14px',
              background: '#ffffff',
              border: '1px solid #d4d4d4',
              borderRadius: 0,
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            {t('catalog.products.mappingModal.cancel')}
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selectedListing || submitting}
            style={{
              padding: '8px 16px',
              background: '#171717',
              color: '#ffffff',
              border: 'none',
              borderRadius: 0,
              fontSize: '12px',
              fontWeight: 600,
              cursor: selectedListing && !submitting ? 'pointer' : 'not-allowed',
              opacity: selectedListing && !submitting ? 1 : 0.6
            }}
          >
            {submitting ? t('catalog.products.mappingModal.linking') : t('catalog.products.mappingModal.confirmLink')}
          </button>
        </div>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// Component: ProductComparisonModal
// -------------------------------------------------------------
function ProductComparisonModal({ product, onClose }) {
  const { t } = useI18n()
  const shopeeSku = product.skus.find(s => s.shopeeMapping)?.shopeeMapping
  const tiktokSku = product.skus.find(s => s.tiktokMapping)?.tiktokMapping

  const shopeePrice = shopeeSku?.platformPrice
  const tiktokPrice = tiktokSku?.platformPrice
  const hasPriceVariance = shopeePrice && tiktokPrice && shopeePrice !== tiktokPrice

  const [shopeeMetrics, setShopeeMetrics] = useState(null)
  const [shopeeCategory, setShopeeCategory] = useState(null)
  const [loadingMetrics, setLoadingMetrics] = useState(false)

  useEffect(() => {
    if (!shopeeSku?.platformItemId) {
      setShopeeMetrics(null)
      setShopeeCategory(null)
      return
    }
    let isMounted = true
    setLoadingMetrics(true)

    Promise.allSettled([
      fetch(`https://shopee-simulator.onrender.com/api/v2/simulator/product/extra_info?shop_id=727720655&item_id_list=${shopeeSku.platformItemId}`).then(r => r.json()),
      fetch(`https://shopee-simulator.onrender.com/api/v2/simulator/product/detail?item_id=${shopeeSku.platformItemId}`).then(r => r.json())
    ]).then(([extraRes, detailRes]) => {
      if (!isMounted) return
      if (extraRes.status === 'fulfilled') {
        const metric = extraRes.value?.response?.item_list?.[0]
        setShopeeMetrics(metric || null)
      }
      if (detailRes.status === 'fulfilled') {
        const cat = detailRes.value?.response?.product?.category?.category_name
        setShopeeCategory(cat || null)
      }
    }).catch(err => {
      console.warn('Failed to load Shopee product extra_info:', err)
      if (isMounted) {
        setShopeeMetrics(null)
        setShopeeCategory(null)
      }
    }).finally(() => {
      if (isMounted) setLoadingMetrics(false)
    })

    return () => {
      isMounted = false
    }
  }, [shopeeSku?.platformItemId])

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.45)',
      backdropFilter: 'blur(2px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '16px'
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: 0,
        border: '1px solid #e5e5e5',
        width: '100%',
        maxWidth: '820px',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#171717' }}>
              {t('catalog.products.comparisonModal.title')}
            </h3>
            <span style={{ fontSize: '12px', color: '#737373' }}>
              {t('catalog.products.comparisonModal.subtitle')}
            </span>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#737373', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px 24px', display: 'grid', gap: '20px' }}>
          {/* Product Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', paddingBottom: '16px', borderBottom: '1px solid #f0f0f0' }}>
            <img
              src={resolveOptimizedImageUrl(product.imageUrl, 240)}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={e => {
                e.currentTarget.onerror = null
                e.currentTarget.src = FALLBACK_PRODUCT_IMAGE
              }}
              style={{ width: '48px', height: '48px', borderRadius: 0, objectFit: 'cover', border: '1px solid #e5e5e5', backgroundColor: '#f5f5f5' }}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: '15px', color: '#171717' }}>{product.name}</div>
              <div style={{ fontSize: '12px', color: '#737373', marginTop: '2px' }}>
                {product.skus.length > 1
                  ? t('catalog.products.table.skuVariantPlural', { count: product.skus.length })
                  : t('catalog.products.table.skuVariantSingular', { count: product.skus.length })}
              </div>
            </div>
          </div>

          {/* 3 Columns */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
            {/* SmartOmni Master */}
            <div style={{ background: '#fafafa', border: '1px solid #e5e5e5', borderRadius: 0, padding: '16px', display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '13px', color: '#171717' }}>{t('catalog.products.comparisonModal.masterTitle')}</strong>
                <span style={{ fontSize: '10px', background: '#e4e4e7', color: '#525252', padding: '1px 5px', borderRadius: 0, fontWeight: 600 }}>{t('catalog.products.comparisonModal.internalBadge')}</span>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#737373' }}>{t('catalog.products.comparisonModal.centralAvailableStock')}</div>
                <div style={{ fontSize: '18px', fontWeight: 700, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                  {t('catalog.products.comparisonModal.unitsCount', { count: product.skus.reduce((sum, s) => sum + (s.availableQuantity || 0), 0) })}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#737373' }}>{t('catalog.products.comparisonModal.internalBasePrice')}</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                  {product.skus.length === 1
                    ? formatMoney(product.skus[0].basePrice)
                    : `${formatMoney(Math.min(...product.skus.map(s => s.basePrice || 0)))} - ${formatMoney(Math.max(...product.skus.map(s => s.basePrice || 0)))}`}
                </div>
              </div>
            </div>

            {/* Shopee Simulator */}
            <div style={{ background: '#ffffff', border: '1px solid #e5e5e5', borderRadius: 0, padding: '16px', display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '13px', color: '#171717' }}>{t('catalog.products.comparisonModal.shopeeTitle')}</strong>
                {resolveShopeeProductUrl(product.shopeeProductUrl, shopeeSku?.platformItemId) && (
                  <a
                    href={resolveShopeeProductUrl(product.shopeeProductUrl, shopeeSku?.platformItemId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: '11px', color: '#525252', display: 'inline-flex', alignItems: 'center', gap: '2px', textDecoration: 'none' }}
                  >
                    {t('catalog.products.comparisonModal.visit')}
                  </a>
                )}
              </div>
              {shopeeSku ? (
                <>
                  <div>
                    <div style={{ fontSize: '11px', color: '#737373' }}>{t('catalog.products.comparisonModal.channelListingPrice')}</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                      {formatMoney(shopeePrice)}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '4px', borderTop: '1px solid #f0f0f0' }}>
                    <div>
                      <div style={{ fontSize: '10px', color: '#737373', textTransform: 'uppercase' }}>{t('catalog.products.comparisonModal.rating')}</div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#171717', display: 'flex', alignItems: 'center', gap: '3px' }}>
                        {loadingMetrics ? (
                          <span style={{ color: '#a3a3a3', fontSize: '11px', fontWeight: 400 }}>{t('catalog.products.comparisonModal.loading')}</span>
                        ) : shopeeMetrics ? (
                          <>
                            <Star size={11} fill={shopeeMetrics.rating_star > 0 ? "#eab308" : "none"} color={shopeeMetrics.rating_star > 0 ? "#eab308" : "#a3a3a3"} />
                            {shopeeMetrics.rating_star > 0 ? Number(shopeeMetrics.rating_star).toFixed(1) : '0.0'}
                            <span style={{ color: '#a3a3a3', fontSize: '10px' }}>({shopeeMetrics.comment_count ?? 0})</span>
                          </>
                        ) : (
                          <span style={{ color: '#a3a3a3', fontSize: '11px', fontWeight: 400 }}>—</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#737373', textTransform: 'uppercase' }}>{t('catalog.products.comparisonModal.unitsSold')}</div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                        {loadingMetrics ? (
                          <span style={{ color: '#a3a3a3', fontSize: '11px', fontWeight: 400 }}>{t('catalog.products.comparisonModal.loading')}</span>
                        ) : (
                          t('catalog.products.comparisonModal.soldCount', { count: shopeeMetrics?.sale ?? 0 })
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', paddingTop: '6px', borderTop: '1px solid #f0f0f0' }}>
                    <span style={{ color: '#737373' }}>{t('catalog.products.comparisonModal.category')}</span>
                    <span style={{ fontWeight: 500, color: shopeeCategory ? '#171717' : '#a3a3a3' }}>
                      {loadingMetrics ? t('catalog.products.comparisonModal.loading') : (shopeeCategory || '—')}
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ color: '#a3a3a3', fontSize: '12px', padding: '20px 0', textAlign: 'center' }}>
                  {t('catalog.products.comparisonModal.notListedShopee')}
                </div>
              )}
            </div>

            {/* TikTok Shop Simulator */}
            <div style={{ background: '#ffffff', border: '1px solid #e5e5e5', borderRadius: 0, padding: '16px', display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '13px', color: '#171717' }}>{t('catalog.products.comparisonModal.tiktokTitle')}</strong>
                {product.tiktokProductUrl && (
                  <a href={product.tiktokProductUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: '#525252', display: 'inline-flex', alignItems: 'center', gap: '2px', textDecoration: 'none' }}>
                    {t('catalog.products.comparisonModal.visit')}
                  </a>
                )}
              </div>
              {tiktokSku ? (
                <>
                  <div>
                    <div style={{ fontSize: '11px', color: '#737373' }}>{t('catalog.products.comparisonModal.channelListingPrice')}</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                      {formatMoney(tiktokPrice)}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '4px', borderTop: '1px solid #f0f0f0' }}>
                    <div>
                      <div style={{ fontSize: '10px', color: '#737373', textTransform: 'uppercase' }}>{t('catalog.products.comparisonModal.rating')}</div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#171717', display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <span style={{ color: '#a3a3a3', fontSize: '11px', fontWeight: 400 }}>—</span>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', color: '#737373', textTransform: 'uppercase' }}>{t('catalog.products.comparisonModal.unitsSold')}</div>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ color: '#a3a3a3', fontSize: '11px', fontWeight: 400 }}>—</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', paddingTop: '6px', borderTop: '1px solid #f0f0f0' }}>
                    <span style={{ color: '#737373' }}>{t('catalog.products.comparisonModal.category')}</span>
                    <span style={{ color: '#a3a3a3' }}>—</span>
                  </div>
                </>
              ) : (
                <div style={{ color: '#a3a3a3', fontSize: '12px', padding: '20px 0', textAlign: 'center' }}>
                  {t('catalog.products.comparisonModal.notListedTiktok')}
                </div>
              )}
            </div>
          </div>

          {/* Price Variance Warning Banner */}
          {hasPriceVariance && (
            <div style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 0,
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '12px',
              color: '#92400e'
            }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>{t('catalog.products.comparisonModal.priceVarianceTitle')}</strong>{' '}
                {t('catalog.products.comparisonModal.priceVarianceBody', {
                  shopeePrice: formatMoney(shopeePrice),
                  tiktokPrice: formatMoney(tiktokPrice),
                  diff: formatMoney(Math.abs(shopeePrice - tiktokPrice))
                })}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 24px', borderTop: '1px solid #f0f0f0', display: 'flex', justifyContent: 'flex-end', background: '#fafafa' }}>
          <button onClick={onClose} style={{ padding: '8px 16px', background: '#171717', color: '#fff', border: 'none', borderRadius: 0, fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
            {t('catalog.products.comparisonModal.close')}
          </button>
        </div>
      </div>
    </div>
  )
}

