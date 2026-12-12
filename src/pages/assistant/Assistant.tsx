import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, CircleHelp, Send, Trash2, User } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  LoadingBlock,
  PageHeader,
  SectionCard,
  SpeakButton,
  VoiceButton,
} from '../../components/ui'
import { Callout } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, deleteDocById, listDocs, newId } from '../../services/db'
import { askAssistant, SUGGESTED_QUESTIONS, type AssistantTurn } from '../../services/ai'
import { formatDateTime } from '../../lib/format'
import type { ChatMessage } from '../../types'

export function Assistant() {
  const { uid, profile, user, language, toast } = useApp()
  const conversationId = uid ? `conv_${uid}` : ''

  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [clearing, setClearing] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const state = useAsync<ChatMessage[]>(async () => {
    if (!conversationId || !uid) return []
    return listDocs<ChatMessage>('chatMessages', {
      where: [
        ['userId', '==', uid],
        ['conversationId', '==', conversationId],
      ],
      orderBy: [['createdAt', 'asc']],
    })
  }, [conversationId, uid])

  const messages = state.data ?? []

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, sending])

  const history: AssistantTurn[] = useMemo(
    () => messages.slice(-8).map((message) => ({ role: message.role, content: message.content })),
    [messages],
  )

  const send = async (question: string) => {
    if (!uid || !question.trim() || sending) return
    const text = question.trim()
    setInput('')
    setSending(true)
    const now = Date.now()
    const userMessage: ChatMessage = {
      id: newId('msg'),
      userId: uid,
      conversationId,
      role: 'user',
      content: text,
      createdAt: now,
      fromModel: false,
    }
    try {
      await createDoc<ChatMessage>('chatMessages', userMessage)
      const reply = await askAssistant({ question: text, language, history, profile })
      await createDoc<ChatMessage>('chatMessages', {
        id: newId('msg'),
        userId: uid,
        conversationId,
        role: 'assistant',
        content: reply.answer,
        createdAt: Date.now(),
        fromModel: reply.fromModel,
      })

      // Keep a conversation summary so the history can be listed later.
      await createDoc<{ id: string; userId: string; title: string; updatedAt: number; createdAt: number }>(
        'conversations',
        {
          id: conversationId,
          userId: uid,
          title: text.slice(0, 80),
          createdAt: messages[0]?.createdAt ?? now,
          updatedAt: Date.now(),
        },
      ).catch(() => undefined)

      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'The assistant could not answer just now.', 'error')
    } finally {
      setSending(false)
    }
  }

  const clear = async () => {
    setClearing(true)
    try {
      for (const message of messages) {
        await deleteDocById('chatMessages', message.id)
      }
      if (conversationId) await deleteDocById('conversations', conversationId)
      toast('Conversation cleared.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not clear the conversation.', 'error')
    } finally {
      setClearing(false)
    }
  }

  return (
    <>
      <PageHeader
        title="AgriGrow AI — Your Smart Farming Assistant"
        subtitle="Ask by typing or speaking, in English or Tamil."
        badge={<Badge tone={messages.some((message) => message.fromModel) ? 'green' : 'amber'}>
          {messages.some((message) => message.fromModel) ? 'Gemini connected' : 'Offline knowledge base'}
        </Badge>}
        actions={
          <Button variant="outline" size="sm" icon={<Trash2 size={15} aria-hidden />} onClick={clear} loading={clearing} disabled={!messages.length}>
            Clear chat
          </Button>
        }
      />

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <SectionCard
          title="Conversation"
          description={`Signed in as ${profile?.fullName || user?.fullName || 'Farmer'}${
            profile?.farmLocation?.district ? ` · ${profile.farmLocation.district}` : ''
          }`}
          icon={<Bot size={18} aria-hidden />}
        >
          <div style={{ display: 'grid', gap: '0.65rem', minHeight: 240 }}>
            {state.loading ? (
              <LoadingBlock label="Loading your conversation…" />
            ) : messages.length === 0 ? (
              <EmptyState
                title="Ask your first question"
                body="Ask anything about your field."
                icon={<Bot size={20} />}
              />
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-start',
                    flexDirection: message.role === 'user' ? 'row-reverse' : 'row',
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 999,
                      flexShrink: 0,
                      display: 'grid',
                      placeItems: 'center',
                      background: message.role === 'user' ? '#e8eef9' : 'var(--color-mint)',
                      color: message.role === 'user' ? '#1e4f8a' : 'var(--color-primary-ink)',
                    }}
                  >
                    {message.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </span>
                  <div
                    style={{
                      maxWidth: '82%',
                      background: message.role === 'user' ? '#f2f7fd' : '#fff',
                      border: '1px solid var(--color-line)',
                      borderRadius: 12,
                      padding: '0.6rem 0.75rem',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '0.9rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.content}</p>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--color-muted)' }}>{formatDateTime(message.createdAt)}</span>
                      {message.role === 'assistant' ? (
                        <>
                          <Badge tone={message.fromModel ? 'green' : 'amber'}>
                            {message.fromModel ? 'Gemini' : 'Offline knowledge base'}
                          </Badge>
                          <SpeakButton text={message.content} label="Listen" />
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))
            )}
            {sending ? (
              <p className="hint" role="status" aria-live="polite">
                Thinking about your question…
              </p>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              void send(input)
            }}
            style={{ marginTop: '0.9rem' }}
          >
            <label htmlFor="assistant-input" className="label">
              Your question
            </label>
            <textarea
              id="assistant-input"
              className="textarea"
              rows={3}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about crops, soil, pests, weather, prices or schemes…"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void send(input)
                }
              }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <Button type="submit" loading={sending} disabled={!input.trim()} icon={<Send size={16} aria-hidden />}>
                Send
              </Button>
              <VoiceButton onTranscript={(text) => setInput((current) => (current ? `${current} ${text}` : text))} label="Speak your question" />
              <span style={{ flex: 1 }} />
              <Badge tone="grey">Enter sends · Shift+Enter for a new line</Badge>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Suggested questions" description="Tap to ask." icon={<CircleHelp size={18} aria-hidden />}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SUGGESTED_QUESTIONS.map((question) => (
              <Button key={question} size="sm" variant="outline" onClick={() => void send(question)} disabled={sending}>
                {question}
              </Button>
            ))}
          </div>
        </SectionCard>

        <Callout title="What this assistant will not do" tone="warn">
          General guidance only. For any pesticide, dose or mix, ask your block agricultural officer or the Kisan Call
          Centre on 1800-180-1551. Each answer shows whether Gemini or the offline base replied.
        </Callout>
      </div>
    </>
  )
}
