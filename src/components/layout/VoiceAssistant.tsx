import { useEffect, useRef, useState } from 'react'
import { Loader2, Mic, Send, Sparkles, Volume2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { askAssistant } from '../../services/ai'

/**
 * Floating voice assistant.
 *
 * The microphone is the real Web Speech API recognition, and the answer comes
 * from `askAssistant` — the same Cloud Function (or offline knowledge base) the
 * full AI Assistant page uses. Answers are read aloud. Where speech recognition
 * is unavailable (Firefox, older Android WebViews) the panel opens straight into
 * the typed question field and says so, rather than leaving a dead button.
 */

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

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | undefined {
  if (typeof window === 'undefined') return undefined
  const candidate = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition
}

export function VoiceAssistant() {
  const { profile, language, toast } = useApp()
  const [open, setOpen] = useState(false)
  const [listening, setListening] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [draft, setDraft] = useState('')
  const [asked, setAsked] = useState('')
  const [answer, setAnswer] = useState<{ text: string; fromModel: boolean } | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const supported = Boolean(speechRecognitionCtor())
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
      if (canSpeak) window.speechSynthesis.cancel()
    }
  }, [canSpeak])

  const speak = (text: string) => {
    if (!canSpeak) return
    try {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = language === 'ta' ? 'ta-IN' : 'en-IN'
      utterance.rate = 0.97
      const match = window.speechSynthesis
        .getVoices()
        .find((voice) => voice.lang?.toLowerCase().startsWith(utterance.lang.toLowerCase()))
      if (match) utterance.voice = match
      window.speechSynthesis.speak(utterance)
    } catch {
      /* Reading aloud is a bonus; never block the answer on it. */
    }
  }

  const ask = async (question: string) => {
    const text = question.trim()
    if (!text || thinking) return
    setOpen(true)
    setAsked(text)
    setDraft('')
    setThinking(true)
    setAnswer(null)
    try {
      const reply = await askAssistant({ question: text, language, history: [], profile })
      setAnswer({ text: reply.answer, fromModel: reply.fromModel })
      speak(reply.answer)
    } catch {
      toast('The voice assistant could not answer just now.', 'error')
    } finally {
      setThinking(false)
    }
  }

  const startListening = () => {
    const SpeechCtor = speechRecognitionCtor()
    if (!SpeechCtor) {
      setOpen(true)
      inputRef.current?.focus()
      return
    }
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
      if (transcript) void ask(transcript)
    }
    recognition.onerror = (event) => {
      setListening(false)
      setOpen(true)
      toast(
        event.error === 'not-allowed'
          ? 'Microphone permission was blocked. Allow it in your browser settings, or type your question.'
          : 'Voice input stopped. You can type your question instead.',
        'error',
      )
    }
    recognition.onend = () => setListening(false)
    try {
      recognition.start()
      setListening(true)
      setOpen(true)
    } catch {
      setOpen(true)
      toast('Voice input could not start. Please type instead.', 'error')
    }
  }

  return (
    <div className="gg-voice no-print">
      {open ? (
        <div className="gg-voice-panel" role="dialog" aria-label="Voice Assistant">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <span
              aria-hidden
              style={{
                width: 28,
                height: 28,
                borderRadius: 9,
                display: 'grid',
                placeItems: 'center',
                background: 'var(--color-mint)',
                color: 'var(--color-primary-ink)',
                flexShrink: 0,
              }}
            >
              <Sparkles size={15} />
            </span>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', flex: 1 }}>Voice Assistant</p>
            <button
              type="button"
              className="icon-btn"
              style={{ height: 34, width: 34 }}
              onClick={() => setOpen(false)}
              aria-label="Close voice assistant"
            >
              <X size={16} />
            </button>
          </div>

          <div aria-live="polite" style={{ minHeight: 44 }}>
            {asked ? (
              <p className="hint" style={{ margin: '0 0 0.35rem' }}>
                You asked: {asked}
              </p>
            ) : null}

            {thinking ? (
              <p style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0, fontSize: '0.84rem' }}>
                <Loader2 size={14} className="animate-spin" aria-hidden />
                Thinking…
              </p>
            ) : answer ? (
              <>
                <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {answer.text}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: '0.45rem', flexWrap: 'wrap' }}>
                  <span className={answer.fromModel ? 'badge badge-green' : 'badge badge-amber'}>
                    {answer.fromModel ? 'Gemini' : 'Offline knowledge base'}
                  </span>
                  {canSpeak ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => speak(answer.text)}
                      style={{ minHeight: 32, padding: '0.2rem 0.5rem', fontSize: '0.76rem' }}
                    >
                      <Volume2 size={13} aria-hidden />
                      Listen again
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                {supported
                  ? 'Tap and ask about your crop.'
                  : 'Type your question below.'}
              </p>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              void ask(draft)
            }}
            style={{ display: 'flex', gap: 6, marginTop: '0.6rem' }}
          >
            <label htmlFor="gg-voice-input" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
              Type a question for the voice assistant
            </label>
            <input
              id="gg-voice-input"
              ref={inputRef}
              className="input"
              style={{ minHeight: 40, fontSize: '0.85rem' }}
              placeholder="Or type your question…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className="icon-btn"
              style={{ height: 40, width: 40, flexShrink: 0 }}
              disabled={!draft.trim() || thinking}
              aria-label="Send question"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      ) : null}

      <div className="gg-voice-pill">
        <button
          type="button"
          className={listening ? 'gg-voice-mic is-listening' : 'gg-voice-mic'}
          onClick={startListening}
          aria-pressed={listening}
          aria-label={listening ? 'Stop listening' : 'Ask the voice assistant'}
        >
          <Mic size={24} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-label="Voice Assistant — open the question box"
          style={{
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            font: 'inherit',
            padding: 0,
            display: 'block',
          }}
        >
          <span className="gg-voice-label">Voice Assistant</span>
          <span className="gg-voice-hint">{listening ? 'Listening…' : 'Tap to speak'}</span>
        </button>
      </div>
    </div>
  )
}
