import { useRef, useState, type ReactNode } from 'react'
import { Camera, ImagePlus, Loader2, MapPin, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { uploadImage } from '../../services/storage'
import { Button, Card, Modal } from '../ui'
import type { FarmerProfile } from '../../types'

/* ------------------------------- Stat card ------------------------------- */

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'green',
  to,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
  tone?: 'green' | 'amber' | 'blue' | 'red'
  to?: ReactNode
}) {
  const accent = {
    green: { bg: 'var(--color-mint)', fg: '#16612f' },
    amber: { bg: '#fdf6e3', fg: '#7a560a' },
    blue: { bg: '#eff5fd', fg: '#1e4f8a' },
    red: { bg: '#fdf0ef', fg: '#9a201c' },
  }[tone]

  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
        {icon ? (
          <span
            aria-hidden
            style={{
              width: 34,
              height: 34,
              flexShrink: 0,
              borderRadius: 10,
              display: 'grid',
              placeItems: 'center',
              background: accent.bg,
              color: accent.fg,
            }}
          >
            {icon}
          </span>
        ) : null}
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-muted)' }}>{label}</p>
          <p
            style={{
              margin: '0.12rem 0 0',
              fontSize: '1.18rem',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
            }}
          >
            {value}
          </p>
          {hint ? (
            <p style={{ margin: '0.12rem 0 0', fontSize: '0.71rem', color: 'var(--color-muted)' }}>{hint}</p>
          ) : null}
          {to ? <div style={{ marginTop: 6 }}>{to}</div> : null}
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------ Layout bits ------------------------------ */

export function FormGrid({ children, columns = 2 }: { children: ReactNode; columns?: 1 | 2 | 3 }) {
  return (
    <div
      style={{
        display: 'grid',
        gap: '0.85rem',
        gridTemplateColumns: columns === 1 ? '1fr' : `repeat(auto-fit, minmax(min(100%, ${columns === 3 ? 170 : 200}px), 1fr))`,
      }}
    >
      {children}
    </div>
  )
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.35rem 0', flexWrap: 'wrap' }}>
      <dt style={{ fontSize: '0.82rem', color: 'var(--color-muted)', fontWeight: 600 }}>{label}</dt>
      <dd
        style={{
          margin: 0,
          minWidth: 0,
          fontSize: '0.88rem',
          fontWeight: 600,
          textAlign: 'right',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </dd>
    </div>
  )
}

export function Callout({
  title,
  children,
  tone = 'info',
  icon,
}: {
  title: string
  children: ReactNode
  tone?: 'info' | 'warn' | 'success' | 'danger'
  icon?: ReactNode
}) {
  const palette = {
    info: { bg: '#f2f7fd', border: '#d3e2f6', fg: '#1e4f8a' },
    warn: { bg: '#fdf6e3', border: '#f0e0ae', fg: '#7a560a' },
    success: { bg: 'var(--color-mint)', border: '#cbe6d0', fg: '#16612f' },
    danger: { bg: '#fdf0ef', border: '#f4cfcd', fg: '#9a201c' },
  }[tone]
  return (
    <div
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.fg,
        borderRadius: '0.8rem',
        padding: '0.75rem 0.9rem',
      }}
    >
      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.88rem', display: 'flex', gap: 6, alignItems: 'center' }}>
        {icon}
        {title}
      </p>
      <div style={{ marginTop: 4, fontSize: '0.85rem', lineHeight: 1.55 }}>{children}</div>
    </div>
  )
}

/* ------------------------------ Map link -------------------------------- */

/** Opens the farm location in Maps when a key is configured; otherwise a search link. */
export function MapLink({ query, label = 'Open in Maps' }: { query: string; label?: string }) {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  const href = key
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}&key=${key}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return (
    <a className="btn btn-outline btn-sm" href={href} target="_blank" rel="noreferrer noopener">
      <MapPin size={16} aria-hidden />
      {label}
    </a>
  )
}

/* ------------------------------ Image picker ---------------------------- */

export function ImagePicker({
  label,
  urls,
  onChange,
  folder,
  max = 4,
  hint,
}: {
  label: string
  urls: string[]
  onChange: (next: string[]) => void
  folder: string
  max?: number
  hint?: string
}) {
  const { uid, toast } = useApp()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="field">
      <span className="label">{label}</span>
      {hint ? <p className="hint" style={{ marginTop: 0 }}>{hint}</p> : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {urls.map((url, index) => (
          <div key={`${url.slice(0, 24)}_${index}`} style={{ position: 'relative' }}>
            <img
              src={url}
              alt={`${label} ${index + 1}`}
              style={{ width: 92, height: 92, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--color-line)' }}
            />
            <button
              type="button"
              onClick={() => onChange(urls.filter((_, position) => position !== index))}
              aria-label={`Remove image ${index + 1}`}
              style={{
                position: 'absolute',
                top: -6,
                right: -6,
                width: 26,
                height: 26,
                borderRadius: 999,
                border: '1px solid #f4cfcd',
                background: '#fff',
                color: '#9a201c',
                cursor: 'pointer',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}

        {urls.length < max ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy || !uid}
            style={{
              width: 92,
              height: 92,
              borderRadius: 12,
              border: '1px dashed #b9cbb2',
              background: 'var(--color-mint)',
              color: 'var(--color-primary-ink)',
              display: 'grid',
              placeItems: 'center',
              cursor: busy ? 'progress' : 'pointer',
              gap: 2,
            }}
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={20} />}
            <span style={{ fontSize: '0.66rem', fontWeight: 700 }}>{busy ? 'Uploading' : 'Add photo'}</span>
          </button>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={max > 1}
        style={{ display: 'none' }}
        onChange={async (event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (!files.length || !uid) return
          setBusy(true)
          try {
            const uploaded: string[] = []
            for (const file of files.slice(0, max - urls.length)) {
              uploaded.push(await uploadImage(file, folder, uid))
            }
            onChange([...urls, ...uploaded])
          } catch (error) {
            toast(error instanceof Error ? error.message : 'Upload failed.', 'error')
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}

/** Single circular photo control for the farmer's profile. */
export function PhotoInput({
  photoURL,
  name,
  onChange,
}: {
  photoURL?: string
  name: string
  onChange: (url: string) => void
}) {
  const { uid, toast } = useApp()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
      {photoURL ? (
        <img
          src={photoURL}
          alt={`${name} profile photo`}
          style={{ width: 72, height: 72, borderRadius: 999, objectFit: 'cover', border: '2px solid var(--color-mint)' }}
        />
      ) : (
        <span
          aria-hidden
          style={{
            width: 72,
            height: 72,
            borderRadius: 999,
            background: 'var(--color-mint)',
            color: 'var(--color-primary-ink)',
            display: 'grid',
            placeItems: 'center',
            fontSize: '1.3rem',
            fontWeight: 800,
          }}
        >
          {name.trim().charAt(0).toUpperCase() || 'A'}
        </span>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={busy}
          icon={<Camera size={16} aria-hidden />}
          onClick={() => inputRef.current?.click()}
        >
          {photoURL ? 'Change photo' : 'Add photo'}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file || !uid) return
            setBusy(true)
            try {
              onChange(await uploadImage(file, 'profiles', uid))
            } catch (error) {
              toast(error instanceof Error ? error.message : 'Upload failed.', 'error')
            } finally {
              setBusy(false)
            }
          }}
        />
      </div>
    </div>
  )
}

/* ------------------------------ Confirm modal --------------------------- */

export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  body: string
  confirmLabel?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-muted)' }}>{body}</p>
    </Modal>
  )
}

/** Small provenance line used under every AI/market result. */
export function SourceNote({ source, at }: { source: string; at?: number }) {
  return (
    <p style={{ margin: '0.5rem 0 0', fontSize: '0.74rem', color: 'var(--color-muted)' }}>
      <strong>Source:</strong> {source}
      {at ? ` · generated ${new Date(at).toLocaleString('en-IN')}` : ''}
    </p>
  )
}

/** Crop list chip editor used by My Farm and product forms. */
export function ChipMultiSelect({
  label,
  options,
  selected,
  onChange,
  hint,
}: {
  label: string
  options: readonly string[]
  selected: string[]
  onChange: (next: string[]) => void
  hint?: string
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      {hint ? <p className="hint" style={{ marginTop: 0 }}>{hint}</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {options.map((option) => {
          const active = selected.includes(option)
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange(active ? selected.filter((item) => item !== option) : [...selected, option])
              }
              style={{
                minHeight: 40,
                padding: '0.35rem 0.7rem',
                borderRadius: 999,
                cursor: 'pointer',
                fontSize: '0.83rem',
                fontWeight: 600,
                border: `1px solid ${active ? 'var(--color-primary-ink)' : 'var(--color-line)'}`,
                background: active ? 'var(--color-mint)' : '#fff',
                color: active ? '#16612f' : 'var(--color-ink)',
              }}
            >
              {option}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Convenience: farm location string from a profile. */
export function farmLocationLabel(profile: FarmerProfile | null): string {
  if (!profile) return ''
  const { village, district, state } = profile.farmLocation ?? {}
  return [village, district, state].filter(Boolean).join(', ')
}
