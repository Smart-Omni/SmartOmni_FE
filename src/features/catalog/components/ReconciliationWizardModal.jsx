import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Link2, Search, Unlink, X } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { ChannelSelect } from '@/shared/ui/channel-select'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { StatusBadge } from '@/shared/ui/status-badge'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import styles from './ReconciliationWizardModal.module.css'
import ui from '../ProductsPage.module.css'
import { productApi } from '@/services/api/operations'
import { useI18n } from '@/shared/i18n'

const formatPrice = (val) => {
  if (val == null) return '—'
  return `${Number(val).toLocaleString('vi-VN')} ₫`
}

async function fetchUnmappedPools() {
  const results = await Promise.allSettled([productApi.unmappedListings('SHOPEE'), productApi.unmappedListings('TIKTOK_SHOP')])
  const items = result => result.status === 'fulfilled' ? (Array.isArray(result.value) ? result.value : Array.isArray(result.value?.data) ? result.value.data : []) : []
  return { shopee: items(results[0]), tiktok: items(results[1]), failed: results.some(result => result.status === 'rejected') }
}

export default function ReconciliationWizardModal({ products = [], onClose, onComplete, onNotify }) {
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState('AUTO')
  const [query, setQuery] = useState('')
  const [approvingAll, setApprovingAll] = useState(false)
  const [unmappedShopee, setUnmappedShopee] = useState([])
  const [unmappedTiktok, setUnmappedTiktok] = useState([])
  const [loadingPools, setLoadingPools] = useState(true)
  const [poolError, setPoolError] = useState(false)
  const [busyKey, setBusyKey] = useState(null)

  const [dismissedSkuIds, setDismissedSkuIds] = useState(() => new Set())
  const [approvedSkuIds, setApprovedSkuIds] = useState(() => new Set())
  const [unlinkedSkuIds, setUnlinkedSkuIds] = useState(() => new Set())
  const [customMatchedPairs, setCustomMatchedPairs] = useState([])

  const [selectedShopee, setSelectedShopee] = useState(null)
  const [selectedTiktok, setSelectedTiktok] = useState(null)

  const loadUnmapped = async () => {
    setLoadingPools(true)
    setPoolError(false)
    try {
      const result = await fetchUnmappedPools()
      setUnmappedShopee(result.shopee)
      setUnmappedTiktok(result.tiktok)
      setPoolError(result.failed)
    } finally {
      setLoadingPools(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchUnmappedPools().then(result => {
      if (!active) return
      setUnmappedShopee(result.shopee)
      setUnmappedTiktok(result.tiktok)
      setPoolError(result.failed)
      setLoadingPools(false)
    })
    return () => { active = false }
  }, [])

  const { autoMatched, suggestions, shopeePool, tiktokPool } = useMemo(() => {
    const auto = []
    const suggest = []
    const spOnly = []
    const ttOnly = []

    const matchedExternalKeys = new Set()
    for (const pair of customMatchedPairs) {
      if (pair.shopee?.externalSkuId) matchedExternalKeys.add(`SHOPEE:${pair.shopee.externalSkuId}`)
      if (pair.tiktok?.externalSkuId) matchedExternalKeys.add(`TIKTOK:${pair.tiktok.externalSkuId}`)
    }

    for (const product of products) {
      for (const sku of product.skus || []) {
        const sp = sku.shopeeMapping
        const tt = sku.tiktokMapping
        const wasUnlinked = unlinkedSkuIds.has(sku.id)

        if (sp && tt && !wasUnlinked) {
          const exactSku =
            sp.sellerSku &&
            tt.sellerSku &&
            sp.sellerSku.trim().toLowerCase() === tt.sellerSku.trim().toLowerCase()
          auto.push({
            skuId: sku.id,
            productName: product.name,
            variantName: sku.variantName,
            skuCode: sku.skuCode,
            shopee: sp,
            tiktok: tt,
            reason: exactSku
              ? t('catalog.reconciliation.reasons.exactSellerSku', { sku: sp.sellerSku })
              : t('catalog.reconciliation.reasons.linkedCrossChannel')
          })
          continue
        }

        if (
          sku.suggestedMapping &&
          !approvedSkuIds.has(sku.id) &&
          !dismissedSkuIds.has(sku.id) &&
          !wasUnlinked
        ) {
          suggest.push({
            skuId: sku.id,
            productName: product.name,
            variantName: sku.variantName,
            skuCode: sku.skuCode,
            basePrice: sku.basePrice,
            shopee: sp,
            tiktok: tt,
            suggestion: sku.suggestedMapping
          })
        }

        if (sp && (!tt || wasUnlinked) && !matchedExternalKeys.has(`SHOPEE:${sp.externalSkuId}`)) {
          spOnly.push({
            key: `sku-sp-${sku.id}`,
            skuId: sku.id,
            linkId: sp.id,
            productName: product.name,
            variantName: sku.variantName,
            sellerSku: sp.sellerSku || sku.skuCode,
            platformItemId: sp.platformItemId,
            externalSkuId: sp.externalSkuId,
            price: sp.platformPrice ?? sku.basePrice,
            productUrl: sp.productUrl
          })
        }

        if (tt && !sp && !wasUnlinked && !matchedExternalKeys.has(`TIKTOK:${tt.externalSkuId}`)) {
          ttOnly.push({
            key: `sku-tt-${sku.id}`,
            skuId: sku.id,
            linkId: tt.id,
            productName: product.name,
            variantName: sku.variantName,
            sellerSku: tt.sellerSku || sku.skuCode,
            platformItemId: tt.platformItemId,
            externalSkuId: tt.externalSkuId,
            price: tt.platformPrice ?? sku.basePrice,
            productUrl: tt.productUrl
          })
        }
      }
    }

    const seenSp = new Set(spOnly.map(i => i.externalSkuId).filter(Boolean))
    for (const item of unmappedShopee) {
      if (!matchedExternalKeys.has(`SHOPEE:${item.externalSkuId}`) && !seenSp.has(item.externalSkuId)) {
        seenSp.add(item.externalSkuId)
        spOnly.push({
          key: `unmapped-sp-${item.itemId}-${item.externalSkuId}`,
          skuId: null,
          linkId: null,
          productName: item.name,
          variantName: item.variant,
          sellerSku: item.sellerSku,
          platformItemId: item.itemId,
          externalSkuId: item.externalSkuId,
          price: item.price,
          productUrl: item.productUrl
        })
      }
    }

    const seenTt = new Set(ttOnly.map(i => i.externalSkuId).filter(Boolean))
    for (const item of unmappedTiktok) {
      if (!matchedExternalKeys.has(`TIKTOK:${item.externalSkuId}`) && !seenTt.has(item.externalSkuId)) {
        seenTt.add(item.externalSkuId)
        ttOnly.push({
          key: `unmapped-tt-${item.itemId}-${item.externalSkuId}`,
          skuId: null,
          linkId: null,
          productName: item.name,
          variantName: item.variant,
          sellerSku: item.sellerSku,
          platformItemId: item.itemId,
          externalSkuId: item.externalSkuId,
          price: item.price,
          productUrl: item.productUrl
        })
      }
    }

    return {
      autoMatched: [...auto, ...customMatchedPairs],
      suggestions: suggest,
      shopeePool: spOnly,
      tiktokPool: ttOnly
    }
  }, [products, unmappedShopee, unmappedTiktok, dismissedSkuIds, approvedSkuIds, unlinkedSkuIds, customMatchedPairs, t])

  const handleUnlink = async (row) => {
    const targetLinkId = row.tiktok?.id || row.shopee?.id
    if (!targetLinkId) return
    setBusyKey(`unlink-${row.skuId}`)
    try {
      await productApi.unbindMapping(targetLinkId)
      setUnlinkedSkuIds(prev => new Set(prev).add(row.skuId))
      onNotify?.(t('catalog.reconciliation.messages.unlinkedMoved', { name: row.skuCode || row.productName }))
      await loadUnmapped()
    } catch (err) {
      onNotify?.(err.message || t('catalog.reconciliation.messages.unlinkFailed'), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  const handleApproveSuggestion = async (item) => {
    const sug = item.suggestion
    setBusyKey(`approve-${item.skuId}`)
    try {
      const payload = {
        targetSkuId: item.skuId,
        platform: sug.platform,
        platformItemId: sug.itemId,
        externalSkuId: sug.externalSkuId,
        sellerSku: sug.sellerSku,
        platformPrice: sug.price,
        productUrl: sug.productUrl
      }
      const res = await productApi.reconcileMapping(payload)
      const createdLink = (res?.externalSkuId ? res : res?.data) || {
        platform: sug.platform,
        platformItemId: sug.itemId,
        externalSkuId: sug.externalSkuId,
        sellerSku: sug.sellerSku,
        platformPrice: sug.price
      }
      setApprovedSkuIds(prev => new Set(prev).add(item.skuId))
      setCustomMatchedPairs(prev => [
        ...prev,
        {
          skuId: item.skuId,
          productName: item.productName,
          variantName: item.variantName,
          skuCode: item.skuCode,
          shopee: sug.platform === 'SHOPEE' ? createdLink : item.shopee,
          tiktok: sug.platform === 'TIKTOK_SHOP' ? createdLink : item.tiktok,
          reason: t('catalog.reconciliation.reasons.approvedSuggestion', {
            confidence: sug.confidence,
            reason: sug.reason || t('catalog.reconciliation.reasons.highConfidence')
          })
        }
      ])
      onNotify?.(t('catalog.reconciliation.messages.approvedMatch', { name: item.productName }))
    } catch (err) {
      onNotify?.(err.message || t('catalog.reconciliation.messages.approveFailed'), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  const handleApproveAllSuggestions = async () => {
    setApprovingAll(true)
    try {
      for (const item of suggestions) await handleApproveSuggestion(item)
    } finally { setApprovingAll(false) }
  }

  const handleMatchSelectedPair = async () => {
    if (!selectedShopee || !selectedTiktok) return
    setBusyKey('match-pair')
    try {
      const targetSkuId = selectedShopee.skuId || selectedTiktok.skuId
      if (!targetSkuId) {
        onNotify?.(t('catalog.reconciliation.messages.requireSmartOmniSku'), 'error')
        setBusyKey(null)
        return
      }
      const bindingTiktok = Boolean(selectedShopee.skuId)
      const source = bindingTiktok ? selectedTiktok : selectedShopee
      const platform = bindingTiktok ? 'TIKTOK_SHOP' : 'SHOPEE'

      const res = await productApi.reconcileMapping({
        targetSkuId,
        platform,
        platformItemId: source.platformItemId,
        externalSkuId: source.externalSkuId,
        sellerSku: source.sellerSku,
        platformPrice: source.price,
        productUrl: source.productUrl,
        sourceLinkId: source.linkId || undefined
      })

      const boundDto = (res?.externalSkuId ? res : res?.data) || {
        platform,
        platformItemId: source.platformItemId,
        externalSkuId: source.externalSkuId,
        sellerSku: source.sellerSku,
        platformPrice: source.price
      }

      setCustomMatchedPairs(prev => [
        ...prev,
        {
          skuId: targetSkuId,
          productName: selectedShopee.productName || selectedTiktok.productName,
          variantName: selectedShopee.variantName || selectedTiktok.variantName,
          skuCode: selectedShopee.sellerSku || selectedTiktok.sellerSku,
          shopee: bindingTiktok ? selectedShopee : boundDto,
          tiktok: bindingTiktok ? boundDto : selectedTiktok,
          reason: t('catalog.reconciliation.reasons.manuallyMatched')
        }
      ])
      setSelectedShopee(null)
      setSelectedTiktok(null)
      onNotify?.(t('catalog.reconciliation.messages.matchedPairSuccess'))
    } catch (err) {
      onNotify?.(err.message || t('catalog.reconciliation.messages.matchPairFailed'), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  const isBusy = Boolean(busyKey) || approvingAll
  const matchesQuery = row => [row.productName, row.skuCode, row.sellerSku, row.externalSkuId, row.variantName, row.reason, row.shopee?.sellerSku, row.tiktok?.sellerSku, row.suggestion?.name, row.suggestion?.sellerSku].some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()))
  const matchedRows = autoMatched.filter(matchesQuery)
  const suggestionRows = suggestions.filter(matchesQuery)
  const sections = [
    { value: 'AUTO', label: t('catalog.reconciliation.tabs.auto', { count: autoMatched.length }) },
    { value: 'SUGGEST', label: t('catalog.reconciliation.tabs.suggest', { count: suggestions.length }) },
    { value: 'UNMATCHED', label: t('catalog.reconciliation.tabs.unmatched', { shopeeCount: shopeePool.length, tiktokCount: tiktokPool.length }) },
  ]
  const pools = [
    { marketplace: 'shopee', title: t('catalog.reconciliation.unmatchedTab.shopeeCatalogCount', { count: shopeePool.length }), items: shopeePool.filter(matchesQuery), selected: selectedShopee, select: setSelectedShopee, empty: t('catalog.reconciliation.unmatchedTab.allShopeeMatched') },
    { marketplace: 'tiktok', title: t('catalog.reconciliation.unmatchedTab.tiktokCatalogCount', { count: tiktokPool.length }), items: tiktokPool.filter(matchesQuery), selected: selectedTiktok, select: setSelectedTiktok, empty: t('catalog.reconciliation.unmatchedTab.allTiktokMatched') },
  ]
  const empty = text => <div className={styles.empty}>{query ? t('catalog.reconciliation.noSearchResults') : text}</div>
  return <Dialog open onOpenChange={open => { if (!open && !isBusy) onClose() }}>
    <DialogContent className={styles.dialog} showCloseButton={false} onEscapeKeyDown={event => { if (isBusy) event.preventDefault() }}>
      <header className={styles.header}>
        <DialogTitle>{t('catalog.reconciliation.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('catalog.reconciliation.subtitle')}</DialogDescription>
        <Button size="icon-sm" variant="ghost" aria-label={t('catalog.reconciliation.closeAria')} disabled={isBusy} onClick={onClose}><X size={18} aria-hidden="true" /></Button>
      </header>
      <Tabs.Root value={activeTab} onValueChange={setActiveTab} className={styles.workspace}>
        <div className={styles.toolbar}>
          <Tabs.List className={styles.tabs} aria-label={t('catalog.reconciliation.sections')}>
            {sections.map(tab => <Tabs.Trigger key={tab.value} value={tab.value} asChild><Button variant={activeTab === tab.value ? 'secondary' : 'ghost'}>{tab.label}</Button></Tabs.Trigger>)}
          </Tabs.List>
          <div className={styles.mobileSections}><ChannelSelect label={t('catalog.reconciliation.sections')} value={activeTab} onValueChange={setActiveTab} options={sections} /></div>
          <div className={ui.search}><Search size={16} aria-hidden="true" /><input type="search" placeholder={t('catalog.reconciliation.search')} aria-label={t('catalog.reconciliation.search')} value={query} onChange={event => setQuery(event.target.value)} />{query && <Button variant="ghost" size="icon-sm" aria-label={t('catalog.products.actions.clearSearch')} onClick={() => setQuery('')}><X size={14} aria-hidden="true" /></Button>}</div>
        </div>
        <Tabs.Content value="AUTO" className={styles.content}>
          {!matchedRows.length ? empty(t('catalog.reconciliation.autoTab.empty')) : <div className={styles.tableScroll}><table className={styles.table} aria-label={t('catalog.reconciliation.matchedTable')}>
            <thead><tr><th><ChannelHeading marketplace="shopee" label={t('catalog.reconciliation.autoTab.colShopeeCatalog')} /></th><th>{t('catalog.reconciliation.autoTab.colConnectionReason')}</th><th><ChannelHeading marketplace="tiktok" label={t('catalog.reconciliation.autoTab.colTiktokCatalog')} /></th><th>{t('catalog.reconciliation.autoTab.colAction')}</th></tr></thead>
            <tbody>{matchedRows.map(row => <tr key={`${row.skuId}-${row.tiktok?.externalSkuId}`}>
              <td><CatalogSide name={row.productName} sku={row.shopee?.sellerSku || row.skuCode} price={row.shopee?.platformPrice} /></td>
              <td><StatusBadge>{t('catalog.reconciliation.autoTab.connected')}</StatusBadge><small>{row.reason}</small></td>
              <td><CatalogSide name={row.productName} sku={row.tiktok?.sellerSku || row.skuCode} price={row.tiktok?.platformPrice} /></td>
              <td>{row.tiktok?.id && <Button variant="outline" size="sm" className={styles.unlinkButton} disabled={isBusy} onClick={() => handleUnlink(row)}><Unlink size={14} aria-hidden="true" />{t('catalog.reconciliation.autoTab.unlink')}</Button>}</td>
            </tr>)}</tbody>
          </table></div>}
        </Tabs.Content>
        <Tabs.Content value="SUGGEST" className={styles.content}>
          {!suggestionRows.length ? empty(t('catalog.reconciliation.suggestTab.empty')) : <>
            <div className={styles.contextToolbar}><span>{t('catalog.reconciliation.reviewSuggestions')}</span><Button variant="outline" disabled={isBusy} onClick={handleApproveAllSuggestions}>{t('catalog.reconciliation.suggestTab.approveAll', { count: suggestions.length })}</Button></div>
            <div className={styles.tableScroll}><table className={styles.table} aria-label={t('catalog.reconciliation.suggestionsTable')}>
              <thead><tr><th><ChannelHeading marketplace="shopee" label={t('catalog.reconciliation.suggestTab.colShopeeItem')} /></th><th>{t('catalog.reconciliation.suggestTab.colConfidenceReason')}</th><th><ChannelHeading marketplace="tiktok" label={t('catalog.reconciliation.suggestTab.colTiktokItem')} /></th><th>{t('catalog.reconciliation.suggestTab.colDecision')}</th></tr></thead>
              <tbody>{suggestionRows.map(item => {
                const sug = item.suggestion
                const spSide = sug.platform === 'SHOPEE' ? { name: sug.name, sku: sug.sellerSku || sug.externalSkuId, price: sug.price } : { name: item.productName, sku: item.shopee?.sellerSku || item.skuCode, price: item.shopee?.platformPrice ?? item.basePrice }
                const ttSide = sug.platform === 'TIKTOK_SHOP' ? { name: sug.name, sku: sug.sellerSku || sug.externalSkuId, price: sug.price } : { name: item.productName, sku: item.tiktok?.sellerSku || item.skuCode, price: item.tiktok?.platformPrice ?? item.basePrice }
                return <tr key={item.skuId}><td><CatalogSide {...spSide} /></td><td><StatusBadge tone="processing">{t('catalog.reconciliation.suggestTab.confidenceBadge', { confidence: sug.confidence })}</StatusBadge><small>{sug.reason || t('catalog.reconciliation.reasons.nameAndPriceSimilarity')}</small></td><td><CatalogSide {...ttSide} /></td><td><div className={styles.decisions}><Button variant="outline" size="sm" disabled={isBusy} onClick={() => handleApproveSuggestion(item)}>{t('catalog.reconciliation.suggestTab.approve')}</Button><Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setDismissedSkuIds(prev => new Set(prev).add(item.skuId))}>{t('catalog.reconciliation.suggestTab.dismiss')}</Button></div></td></tr>
              })}</tbody>
            </table></div>
          </>}
        </Tabs.Content>
        <Tabs.Content value="UNMATCHED" className={styles.content}>
          <div className={styles.contextToolbar}>
            <span className={styles.selection}><span>{selectedShopee?.sellerSku || selectedShopee?.productName || t('catalog.reconciliation.selectShopee')}</span><ArrowRight size={14} aria-hidden="true" /><span>{selectedTiktok?.sellerSku || selectedTiktok?.productName || t('catalog.reconciliation.selectTiktok')}</span></span>
            <Button disabled={!selectedShopee || !selectedTiktok || isBusy || loadingPools || poolError} onClick={handleMatchSelectedPair}><Link2 size={14} aria-hidden="true" />{t('catalog.reconciliation.unmatchedTab.matchSelectedPair')}</Button>
          </div>
          {loadingPools ? <div className={styles.empty} role="status"><StatusBadge tone="processing">{t('catalog.reconciliation.unmatchedTab.loading')}</StatusBadge></div> : poolError ? <div className={styles.empty}><StatusBadge tone="error" role="alert">{t('catalog.reconciliation.poolLoadFailed')}</StatusBadge><Button variant="outline" onClick={loadUnmapped}>{t('catalog.products.actions.retry')}</Button></div> : <div className={styles.pools}>
            {pools.map(pool => <section className={styles.pool} key={pool.marketplace} aria-label={pool.title}>
              <h3><ChannelHeading marketplace={pool.marketplace} label={pool.title} /></h3>
              <div className={styles.poolList}>{!pool.items.length ? empty(pool.empty) : pool.items.map(item => <button key={item.key} type="button" className={styles.item} disabled={isBusy} aria-pressed={pool.selected?.key === item.key} onClick={() => pool.select(pool.selected?.key === item.key ? null : item)}><CatalogSide name={item.productName} sku={item.sellerSku || item.externalSkuId} price={item.price} /></button>)}</div>
            </section>)}
          </div>}
        </Tabs.Content>
      </Tabs.Root>
      <footer className={styles.footer}>
        {isBusy ? <StatusBadge tone="processing" role="status">{t('catalog.reconciliation.saving')}</StatusBadge> : <span />}
        <Button variant={activeTab === 'AUTO' ? 'default' : 'outline'} disabled={isBusy} onClick={onComplete}>{t('catalog.reconciliation.footer.complete')}</Button>
      </footer>
    </DialogContent>
  </Dialog>
}

function ChannelHeading({ marketplace, label }) {
  return <span className={styles.channelHeading}><MarketplaceLogo marketplace={marketplace} size={18} decorative />{label}</span>
}

function CatalogSide({ name, sku, price }) {
  return <div className={styles.catalogSide}><strong>{name}</strong><small><span>{sku || '—'}</span><span>{formatPrice(price)}</span></small></div>
}
