import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Mic,
  Search,
  Volume2,
  X,
  XCircle,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { dataMode } from '../services/db'

/* -------------------------------- Button -------------------------------- */

type ButtonVariant = 'primary' | 'accent' | 'outline' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'md' | 'sm'
  loading?: boolean
  block?: boolean
  icon?: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  icon,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const classes = [
    'btn',
    `btn-${variant}`,
    size === 'sm' ? 'btn-sm' : '',
    block ? 'btn-block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}

/* -------------------------------- Fields -------------------------------- */

interface FieldWrapProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
  className?: string
}

export function Field({ label, htmlFor, hint, error, required, children, className = '' }: FieldWrapProps) {
  return (
    <div className={`field ${className}`}>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required ? <span style={{ color: '#a1231f' }}> *</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="hint">{hint}</p> : null}
      {error ? (
        <p className="hint" style={{ color: '#a1231f', fontWeight: 600 }} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
}

export function TextInput({ label, hint, error, id, ...rest }: TextInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <input
        id={inputId}
        className="input"
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      />
    </Field>
  )
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  error?: string
}

export function TextArea({ label, hint, error, id, ...rest }: TextAreaProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <textarea id={inputId} className="textarea" aria-invalid={error ? 'true' : undefined} {...rest} />
    </Field>
  )
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  hint?: string
  error?: string
  options: ReadonlyArray<{ value: string; label: string }> | readonly string[]
  placeholder?: string
}

export function Select({ label, hint, error, options, placeholder, id, ...rest }: SelectProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const normalised = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option } : option,
  )
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <select id={inputId} className="select" aria-invalid={error ? 'true' : undefined} {...rest}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {normalised.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  hint?: string
}) {
  const id = useId()
  return (
    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        style={{ width: 22, height: 22, marginTop: 2, accentColor: '#1b7237' }}
      />
      <div>
        <label htmlFor={id} style={{ fontWeight: 600, fontSize: '0.92rem' }}>
          {label}
        </label>
        {hint ? <p className="hint" style={{ margin: 0 }}>{hint}</p> : null}
      </div>
    </div>
  )
}

/* ------------------------------- Surfaces ------------------------------- */

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode
  className?: string
  padded?: boolean
}) {
  return <div className={`card ${padded ? 'p-3.5 sm:p-4' : ''} ${className}`}>{children}</div>
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  icon,
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  icon?: ReactNode
}) {
  return (
    <Card>
      <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[0.98rem] font-bold sm:text-[1.08rem]">
            {icon}
            {title}
          </h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm" style={{ color: 'var(--color-muted)' }}>
              {description}
            </p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </Card>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  badge,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  badge?: ReactNode
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-extrabold sm:text-2xl">{title}</h1>
          {badge}
        </div>
        {subtitle ? (
          <p className="mt-1 max-w-3xl text-sm sm:text-[0.95rem]" style={{ color: 'var(--color-muted)' }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

/* -------------------------------- Badges -------------------------------- */

export type BadgeTone = 'green' | 'amber' | 'red' | 'blue' | 'grey'

export function Badge({ tone = 'grey', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

const ORDER_STATUS_TONE: Record<string, BadgeTone> = {
  new: 'blue',
  'pending-confirmation': 'amber',
  accepted: 'green',
  preparing: 'green',
  'pickup-scheduled': 'blue',
  'in-transit': 'amber',
  delivered: 'green',
  cancelled: 'red',
  submitted: 'blue',
  'under-review': 'amber',
  'assistance-assigned': 'green',
  'in-progress': 'amber',
  resolved: 'green',
  forwarded: 'green',
  closed: 'grey',
  available: 'green',
  'sold-out': 'grey',
  unavailable: 'red',
}

export function StatusPill({ status }: { status: string }) {
  const tone = ORDER_STATUS_TONE[status] ?? 'grey'
  const label = status.replace(/-/g, ' ').replace(/^\w/, (char) => char.toUpperCase())
  return <Badge tone={tone}>{label}</Badge>
}

/* --------------------------------- Modal -------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(15, 30, 20, 0.55)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            padding: '0.75rem',
          }}
          onClick={onClose}
        >
          <motion.div
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: 24, opacity: 0, scale: 0.99 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={(event) => event.stopPropagation()}
            className="card"
            style={{
              width: '100%',
              maxWidth: size === 'lg' ? 780 : 560,
              maxHeight: '90vh',
              overflowY: 'auto',
              borderRadius: '1rem',
              padding: '1rem',
            }}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800 }}>{title}</h2>
              <button className="icon-btn" onClick={onClose} aria-label="Close dialog" type="button">
                <X size={18} />
              </button>
            </div>
            {children}
            {footer ? <div className="mt-4 flex flex-wrap justify-end gap-2">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

/* --------------------------- States & notices --------------------------- */

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string
  body: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div
      className="card-flat"
      style={{ padding: '2rem 1.25rem', textAlign: 'center', borderStyle: 'dashed' }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          margin: '0 auto 0.75rem',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--color-mint)',
          color: 'var(--color-primary-ink)',
        }}
      >
        {icon ?? <Info size={22} />}
      </div>
      <h3 style={{ fontWeight: 700, fontSize: '1rem' }}>{title}</h3>
      <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', maxWidth: 460, margin: '0.35rem auto 0' }}>
        {body}
      </p>
      {action ? <div style={{ marginTop: '1rem' }}>{action}</div> : null}
    </div>
  )
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" style={{ display: 'grid', gap: '0.6rem' }}>
      <div className="skeleton" style={{ height: 22, width: '45%' }} />
      <div className="skeleton" style={{ height: 88 }} />
      <div className="skeleton" style={{ height: 88 }} />
      <span className="hint">{label}</span>
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="card-flat"
      style={{ padding: '1rem', borderColor: '#f0c9c7', background: '#fffafa' }}
    >
      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
        <AlertTriangle size={20} color="#a1231f" aria-hidden />
        <div>
          <p style={{ fontWeight: 700, margin: 0 }}>Something went wrong</p>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.88rem', color: '#6b2b28' }}>{message}</p>
          {onRetry ? (
            <button className="btn btn-outline btn-sm" style={{ marginTop: '0.6rem' }} onClick={onRetry}>
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function InfoNote({
  children,
  tone = 'info',
  title,
  icon,
}: {
  children: ReactNode
  tone?: 'info' | 'warn' | 'success'
  title?: string
  icon?: ReactNode
}) {
  const palette = {
    info: { bg: '#f2f7fd', border: '#d3e2f6', fg: '#1e4f8a', icon: <Info size={17} /> },
    warn: { bg: '#fdf6e3', border: '#f0e0ae', fg: '#7a560a', icon: <AlertTriangle size={17} /> },
    success: { bg: 'var(--color-mint)', border: '#cbe6d0', fg: '#16612f', icon: <CheckCircle2 size={17} /> },
  }[tone]
  return (
    <div
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.fg,
        borderRadius: '0.75rem',
        padding: '0.7rem 0.85rem',
        fontSize: '0.86rem',
        lineHeight: 1.5,
      }}
    >
      <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'flex-start' }}>
        <span style={{ marginTop: 1 }} aria-hidden>
          {icon ?? palette.icon}
        </span>
        <div>
          {title ? <p style={{ fontWeight: 700, margin: 0 }}>{title}</p> : null}
          <div>{children}</div>
        </div>
      </div>
    </div>
  )
}

/** Shown on every data screen when no Firebase project is configured. */
export function DataSourceBanner() {
  if (dataMode !== 'demo') return null
  return (
    <div
      role="note"
      style={{
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'flex-start',
        background: '#fff8e6',
        border: '1px solid #f0dca6',
        color: '#6f4d06',
        borderRadius: '0.7rem',
        padding: '0.55rem 0.75rem',
        fontSize: '0.8rem',
        marginBottom: '0.9rem',
      }}
    >
      <AlertTriangle size={16} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />
      <span>
        <strong>Demo data.</strong> Nothing here is live. Add Firebase keys in <code>.env.local</code> for
        real records.
      </span>
    </div>
  )
}

/* ------------------------------- Controls ------------------------------- */

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  label = 'Search',
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  label?: string
}) {
  return (
    <div style={{ position: 'relative', minWidth: 200, flex: '1 1 220px' }}>
      <label htmlFor="gg-search" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
        {label}
      </label>
      <Search
        size={17}
        aria-hidden
        style={{ position: 'absolute', left: 12, top: 15, color: '#6b7280' }}
      />
      <input
        id="gg-search"
        className="input"
        style={{ paddingLeft: 36 }}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      />
    </div>
  )
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      <div
        style={{ height: 10, background: '#e6ede3', borderRadius: 999, overflow: 'hidden' }}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
      >
        <div
          style={{
            width: `${Math.min(100, Math.max(0, value))}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #1b7237, #65a765)',
          }}
        />
      </div>
      {label ? (
        <p className="hint" style={{ marginTop: 4 }}>
          {label}
        </p>
      ) : null}
    </div>
  )
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>
  active: T
  onChange: (id: T) => void
}) {
  return (
    <div role="tablist" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {tabs.map((tab) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={selected}
            className="btn btn-sm"
            onClick={() => onChange(tab.id)}
            style={{
              background: selected ? 'var(--color-primary-ink)' : '#fff',
              color: selected ? '#fff' : 'var(--color-ink)',
              borderColor: selected ? 'var(--color-primary-ink)' : 'var(--color-line)',
            }}
          >
            {tab.label}
            {typeof tab.count === 'number' ? (
              <span
                style={{
                  background: selected ? 'rgba(255,255,255,0.22)' : '#eef2ec',
                  borderRadius: 999,
                  padding: '0 6px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                }}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------------------- Speech / voice ---------------------------- */

/** Reads text aloud. Uses ta-IN when the UI is in Tamil. */
export function SpeakButton({ text, label = 'Read aloud' }: { text: string; label?: string }) {
  const { language, toast } = useApp()
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

  return (
    <button
      type="button"
      className="btn btn-outline btn-sm"
      disabled={!supported}
      title={supported ? label : 'Text-to-speech is not available in this browser'}
      onClick={() => {
        if (!supported) return
        try {
          window.speechSynthesis.cancel()
          const utterance = new SpeechSynthesisUtterance(text)
          utterance.lang = language === 'ta' ? 'ta-IN' : 'en-IN'
          utterance.rate = 0.95
          const voices = window.speechSynthesis.getVoices()
          const match = voices.find((voice) => voice.lang?.toLowerCase().startsWith(utterance.lang.toLowerCase()))
          if (match) utterance.voice = match
          window.speechSynthesis.speak(utterance)
        } catch {
          toast('Could not read this aloud in your browser.', 'error')
        }
      }}
    >
      <Volume2 size={16} aria-hidden />
      {label}
    </button>
  )
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

/**
 * Dictation button for farmers who would rather speak than type.
 * Degrades to a disabled control with an explanation where the Web Speech API
 * is unavailable (Firefox, older Android WebViews).
 */
export function VoiceButton({ onTranscript, label = 'Speak' }: { onTranscript: (text: string) => void; label?: string }) {
  const { language, toast } = useApp()
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  const SpeechCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
          .SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition)
      : undefined

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  if (!SpeechCtor) {
    return (
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled
        title="Voice input is not supported in this browser. Chrome and Edge support it."
      >
        <Mic size={16} aria-hidden />
        {label}
      </button>
    )
  }

  return (
    <button
      type="button"
      className={listening ? 'btn btn-accent btn-sm' : 'btn btn-outline btn-sm'}
      onClick={() => {
        if (listening) {
          recognitionRef.current?.stop()
          setListening(false)
          return
        }
        const recognition = new SpeechCtor()
        recognitionRef.current = recognition
        recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN'
        recognition.interimResults = false
        recognition.maxAlternatives = 1
        recognition.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript ?? ''
          if (transcript) onTranscript(transcript)
        }
        recognition.onerror = (event) => {
          setListening(false)
          toast(
            event.error === 'not-allowed'
              ? 'Microphone permission was blocked. Allow it in your browser settings.'
              : 'Voice input stopped. You can type instead.',
            'error',
          )
        }
        recognition.onend = () => setListening(false)
        try {
          recognition.start()
          setListening(true)
        } catch {
          toast('Voice input could not start. Please type instead.', 'error')
        }
      }}
      aria-pressed={listening}
    >
      <Mic size={16} aria-hidden />
      {listening ? 'Listening…' : label}
    </button>
  )
}

/* -------------------------------- Toasts -------------------------------- */

export function ToastHost() {
  const { toasts, dismissToast } = useApp()
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      style={{
        position: 'fixed',
        bottom: 'calc(5.5rem + env(safe-area-inset-bottom))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 80,
        display: 'grid',
        gap: '0.5rem',
        width: 'min(92vw, 460px)',
      }}
    >
      <AnimatePresence>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: '#fff',
              border: '1px solid var(--color-line)',
              borderLeft: `4px solid ${
                item.tone === 'error' ? '#b3282d' : item.tone === 'info' ? '#1e4f8a' : 'var(--color-primary-ink)'
              }`,
              borderRadius: '0.7rem',
              boxShadow: '0 10px 30px -14px rgba(20,83,45,0.5)',
              padding: '0.65rem 0.8rem',
              fontSize: '0.88rem',
            }}
          >
            {item.tone === 'error' ? (
              <XCircle size={17} color="#b3282d" aria-hidden />
            ) : item.tone === 'info' ? (
              <Info size={17} color="#1e4f8a" aria-hidden />
            ) : (
              <CheckCircle2 size={17} color="var(--color-primary-ink)" aria-hidden />
            )}
            <span style={{ flex: 1 }}>{item.message}</span>
            <button
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss message"
              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#6b7280' }}
            >
              <X size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
