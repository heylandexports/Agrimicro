import { useState, type ReactNode } from 'react'
import { Loader2, Minus, Plus } from 'lucide-react'
import { formatMoney, formatNumber } from '../lib/format'
import { STOCK_CLASS, STOCK_LABEL, produceEmoji, stockLevel } from '../lib/produce'
import type { Product } from '../types'

/**
 * One produce card: photo/emoji, name, live stock badge, quantity, price and the
 * ±10 stock stepper. The stepper writes through the service layer, so the badge
 * and the buyer-facing listing always agree afterwards.
 */
export function ProductCard({
  product,
  onAdjust,
  footer,
}: {
  product: Product
  /** Persists the change; the card shows its own pending state while it runs. */
  onAdjust?: (product: Product, delta: number) => Promise<void>
  footer?: ReactNode
}) {
  const [pending, setPending] = useState<number | null>(null)
  const level = stockLevel(product)
  const emoji = produceEmoji(product)
  const photo = product.images?.[0]

  const adjust = async (delta: number) => {
    if (!onAdjust || pending !== null) return
    setPending(delta)
    try {
      await onAdjust(product, delta)
    } finally {
      setPending(null)
    }
  }

  return (
    <article className="gg-product-card">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
        <span className="gg-product-media" aria-hidden>
          {photo ? <img src={photo} alt="" /> : <span>{emoji}</span>}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 className="gg-product-name">{product.name}</h3>
          <p className="gg-product-meta">
            {product.variety || product.category}
            {product.quality ? ` · ${product.quality}` : ''}
          </p>
          <span className={STOCK_CLASS[level]} style={{ marginTop: '0.35rem' }}>
            {STOCK_LABEL[level]}
          </span>
        </div>
      </div>

      <dl className="gg-product-figures" style={{ margin: 0 }}>
        <div className="gg-product-figure">
          <dt>Available stock</dt>
          <dd>
            {formatNumber(product.quantityAvailable)} {product.unit}
          </dd>
        </div>
        <div className="gg-product-figure">
          <dt>Price</dt>
          <dd>
            {formatMoney(product.expectedPrice)}
            <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--color-muted)' }}>
              {' '}
              / {product.unit}
            </span>
          </dd>
        </div>
      </dl>

      {onAdjust ? (
        <div className="gg-stock-row">
          <button
            type="button"
            className="btn btn-stock btn-stock-up"
            onClick={() => void adjust(10)}
            disabled={pending !== null}
            aria-label={`Add 10 ${product.unit} of stock to ${product.name}`}
          >
            {pending === 10 ? (
              <Loader2 size={15} className="animate-spin" aria-hidden />
            ) : (
              <Plus size={15} aria-hidden />
            )}
            Stock (+10)
          </button>
          <button
            type="button"
            className="btn btn-stock btn-stock-down"
            onClick={() => void adjust(-10)}
            disabled={pending !== null || product.quantityAvailable <= 0}
            aria-label={`Remove 10 ${product.unit} of stock from ${product.name}`}
          >
            {pending === -10 ? (
              <Loader2 size={15} className="animate-spin" aria-hidden />
            ) : (
              <Minus size={15} aria-hidden />
            )}
            Stock (-10)
          </button>
        </div>
      ) : null}

      {footer}
    </article>
  )
}
