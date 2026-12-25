import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { EventSourceParserStream } from 'eventsource-parser/stream'
import type { Api } from './api'

export type Message = { author: string; text: string; incomplete?: boolean }

export type Motion = 'idle' | 'thinking' | 'speaking'

export type AssistantChat = {
  ask: (question: string) => Promise<void>
  reset: () => void
  messages: Message[]
  phase: 'idle' | 'preparing' | 'answering'
  motion: Motion
  partial: string
  notice: string
  pending: boolean
  partialAuthor?: string
  pendingLabel?: string
}

/** A page can lend the global assistant panel to its own conversation (the interview room does). */
export type AssistantSlot = {
  id: string
  messages: Message[]
  partial: string
  partialAuthor: string
  pending: boolean
  pendingLabel: string
  notice: string
  label: string
  placeholder: string
  maxLength?: number
  disabled: boolean
  ended?: string
  submit: (text: string) => void
  /** Render the slot as a focused, centered conversation with no page navigation. */
  focused?: boolean
  header?: ReactNode
}

export const AssistantSlotContext = createContext<Dispatch<SetStateAction<AssistantSlot | null>> | null>(null)

export function useAssistantSlot(slot: AssistantSlot | null) {
  const setSlot = useContext(AssistantSlotContext)
  useEffect(() => {
    if (setSlot) setSlot(slot)
  }, [setSlot, slot])
  useEffect(() => () => { setSlot?.(null) }, [setSlot])
 }

const diamond = 'M0 0 15 -25.980762 0 -51.961524 -15 -25.980762 Z'

export function Mark({ motion = 'idle' }: { motion?: Motion }) {
  const slots = useRef<SVGGElement>(null)
  useLayoutEffect(() => {
    const element = slots.current
    if (!element) return
    if (motion !== 'speaking') {
      element.style.removeProperty('animation')
      element.style.removeProperty('transition')
      element.style.removeProperty('transform')
      return
    }
    // The speaking CSS pauses the thinking spin, so read its frozen angle before stopping it.
    const transform = getComputedStyle(element).transform
    const matrix = transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(transform)
    const angle = (Math.atan2(matrix.b, matrix.a) * 180 / Math.PI + 360) % 360
    element.style.animation = 'none'
    element.style.transition = 'none'
    element.style.transform = `rotate(${angle}deg)`
    element.getBoundingClientRect()
    element.style.removeProperty('transition')
    element.style.transform = `rotate(${angle > 180 ? 360 : 0}deg)`
  }, [motion])

  return <svg viewBox="-58 -58 116 116" className="mark" aria-hidden="true">
    <g className="anchor">
      <g ref={slots} className="slots">
        <path className="left-wing" d={diamond} fill="currentColor" />
        <path d={diamond} transform="rotate(30)" fill="var(--neutral)" />
        <path className="right-wing" d={diamond} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  </svg>
}

async function readReply(response: Response, signal: AbortSignal, show: (text: string) => void) {
  if (!response.body || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
    throw new Error('服务未返回流式回复，请检查接口配置。')
  }
  const reader = response.body.pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream({ onError: 'terminate' })).getReader()
  let text = ''
  let nextCharacter = 0
  const interrupted = new Error('回复中断，请重新发送。')
  try {
    while (true) {
      const { done, value } = await reader.read().catch(() => { throw interrupted })
      if (done) throw interrupted
      if (value.event === 'error') throw new Error(value.data)
      if (value.event === 'done' && text.trim()) return text
      if (value.event !== 'delta') throw interrupted
      const delta: unknown = JSON.parse(value.data)
      if (typeof delta !== 'string') throw interrupted
      // A model token can contain several characters. Don't add delay on top of slow arrivals.
      for (const character of delta) {
        const wait = nextCharacter - performance.now()
        if (wait > 0 && !document.hidden) await new Promise(resolve => setTimeout(resolve, wait))
        signal.throwIfAborted()
        text += character
        show(text)
        nextCharacter = performance.now() + 24
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

export function useAssistant(api: Api): AssistantChat {
  const conversation = useRef('')
  const [messages, setMessages] = useState<Message[]>([])
  const [partial, setPartial] = useState('')
  const [notice, setNotice] = useState('')
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'answering'>('idle')
  const active = useRef<AbortController | null>(null)

  async function ask(question: string): Promise<void> {
    if (active.current) return
    const { signal } = active.current = new AbortController()
    setNotice('')
    setMessages(old => [...old, { author: '你', text: question }])
    let visible = ''
    try {
      if (!conversation.current) {
        setPhase('preparing')
        const resource = await api<{ id: string }>('/assistant/conversations', { method: 'POST', signal })
        if (!resource.id) throw new Error('会话服务未返回会话编号。')
        conversation.current = resource.id
      }
      setPhase('answering')
      const text = await api<string>(`/assistant/conversations/${encodeURIComponent(conversation.current)}/messages`, {
        method: 'POST', signal, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ content: question }),
        read: response => readReply(response, signal, value => { visible = value; setPartial(value) }),
      })
      signal.throwIfAborted()
      setMessages(old => [...old, { author: '智向', text }])
      window.dispatchEvent(new CustomEvent('ai-output', { detail: text }))
    } catch (error) {
      if (signal.aborted) return
      if (visible) setMessages(old => [...old, { author: '智向', text: visible, incomplete: true }])
      setNotice(error instanceof Error ? error.message : 'AI 服务暂不可用。')
    } finally {
      if (active.current?.signal === signal) {
        active.current = null
        setPartial('')
        setPhase('idle')
      }
    }
  }
  function reset() {
    active.current?.abort()
    active.current = null
    conversation.current = ''
    setMessages([])
    setPartial('')
    setNotice('')
    setPhase('idle')
  }
  const motion = partial ? 'speaking' : phase === 'answering' ? 'thinking' : 'idle'
  return { ask, reset, messages, phase, motion, partial, notice, pending: phase !== 'idle' }
}

export function AssistantMessages({ chat }: { chat: AssistantChat }) {
  const { messages, partial, phase, notice } = chat
  return <>
    {messages.map(({ author, text, incomplete }, index) => {
      const editable = author === '智向' && !incomplete
      return <article key={index}>
        {editable ? <button type="button" className="assistant-message-author ai-drag-handle" draggable aria-label="拖动 AI 回复到输入框" title="拖动 AI 回复到输入框" onDragStart={event => {
          const detail = event.currentTarget.closest('article')?.querySelector<HTMLElement>('.ai-output')?.textContent ?? text
          window.dispatchEvent(new CustomEvent('ai-output', { detail }))
          event.dataTransfer.setData('text/plain', detail)
          event.dataTransfer.effectAllowed = 'copy'
          const preview = document.createElement('div')
          preview.className = 'ai-drag-preview'
          preview.textContent = detail
          document.body.append(preview)
          event.dataTransfer.setDragImage(preview, 12, 12)
          event.currentTarget.addEventListener('dragend', () => preview.remove(), { once: true })
        }}><strong>{author}{incomplete && '（未完成）'}</strong><span className="ai-drag-hint">拖动这里来快速引用这段文本</span></button> : <strong>{author}{incomplete && '（未完成）'}</strong>}
        <p className={editable ? 'ai-output' : undefined} contentEditable={editable} suppressContentEditableWarning
          onInput={event => {
            if (editable) window.dispatchEvent(new CustomEvent('ai-output', { detail: event.currentTarget.textContent ?? '' }))
          }}>{text}</p>
      </article>
    })}
    {partial ? <article aria-live="off"><strong>{chat.partialAuthor ?? '智向'}</strong><p className="ai-stream">{partial}</p></article>
      : chat.pending && <p role="status">{chat.pendingLabel ?? (phase === 'preparing' ? '准备会话…' : '等待回复…')}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
  </>
}
