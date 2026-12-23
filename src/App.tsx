import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { roleNames, type Session } from './api'
import { Auth } from './Auth'
import { Workspace, accessible, sections } from './Workspace'
import type { Page } from './Workspace'
import { useDictation } from './useDictation'
import { AssistantSlotContext, Mark, AssistantMessages, useAssistant } from './Assistant'
import type { AssistantChat, AssistantSlot, Motion } from './Assistant'
const resumeDraftPrompt = `请根据我接下来提供的真实信息，生成简历表单模块草稿。不要虚构信息；缺失项留空。只返回 JSON，不要 Markdown 代码围栏，格式为 ${JSON.stringify({ contact: { name: '', target: '', school: '', education: '', phone: '', email: '', link: '' }, experiences: [{ kind: '工作经历', name: '公司名称或项目名称', period: '起止时间', details: '详细内容' }] })}。经历 kind 只能是工作经历、实习经历或项目经历。学历可填写高中 / 中专、大专、本科、硕士、博士或其他。能力请在简历生成页面从已有词条中选择。`
const narrowScreen = matchMedia('(max-width: 799px)')
const darkScreen = matchMedia('(prefers-color-scheme: dark)')

function ActionIcon({ name }: { name: 'sun' | 'moon' | 'mic' | 'send' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {name === 'sun' && <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>}
    {name === 'moon' && <path d="M20.5 14.5a8.7 8.7 0 0 1-11-11 9 9 0 1 0 11 11Z" />}
    {name === 'mic' && <><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6" /></>}
    {name === 'send' && <path d="m21 3-6.5 18-4-7.5L3 9.5 21 3ZM10.5 13.5 21 3" />}
  </svg>
}

type EntryPhase = 'idle' | 'requesting' | keyof typeof nextEntryPhase | 'ready'
const nextEntryPhase = { folding: 'fading', fading: 'moving', moving: 'unfolding', unfolding: 'revealing', revealing: 'ready' } as const

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [notice, setNotice] = useState('')
  const [entry, setEntry] = useState<EntryPhase>('idle')
  const [motion, setMotion] = useState<Motion>('idle')
  const app = useRef<HTMLDivElement>(null)
  const entering = entry !== 'idle' && entry !== 'requesting' && entry !== 'ready'
  const showMain = entry === 'revealing' || entry === 'ready'
  useEffect(() => {
    if (entry === 'idle' || entry === 'requesting' || entry === 'ready' || !app.current) return
    // Wait for the actual transitions, including a fold already underway during login.
    // With reduced motion there are no animations to wait for.
    const animations = app.current.getAnimations({ subtree: true })
    let cancelled = false
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (!cancelled) setEntry(nextEntryPhase[entry])
    })
    return () => { cancelled = true }
  }, [entry])
  useEffect(() => {
    if (entry === 'ready') app.current?.querySelector<HTMLButtonElement>('.masthead .brand')?.focus({ preventScroll: true })
  }, [entry])
  function begin(next: Session) {
    setSession(next)
    setEntry('folding')
  }
  function requestChange(busy: boolean) {
    setEntry(previous => busy && previous === 'idle' ? 'requesting' : !busy && previous === 'requesting' ? 'idle' : previous)
  }
  const [systemDark, setSystemDark] = useState(darkScreen.matches)
  const [choice, setChoice] = useState(() => localStorage.getItem('skillvector-theme'))
  const dark = choice === 'dark' || (choice !== 'light' && systemDark)
  const themeLabel = dark ? '切换到明亮主题' : '切换到暗色主题'
  useEffect(() => {
    const recolor = () => setSystemDark(darkScreen.matches)
    darkScreen.addEventListener('change', recolor)
    return () => darkScreen.removeEventListener('change', recolor)
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  function toggleTheme() {
    const next = dark ? 'light' : 'dark'; localStorage.setItem('skillvector-theme', next); setChoice(next)
  }
  function end(reason: string) {
    history.replaceState(null, '', location.pathname + location.search)
    setNotice(reason); setSession(null); setEntry('idle')
  }
  useEffect(() => {
    if (!session) return
    const timer = window.setTimeout(() => { session.logout(); setNotice('登录已过期，请重新登录。') }, session.expiresAt - Date.now())
    return () => clearTimeout(timer)
  }, [session])
  const theme = <button className="icon-button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>
    <ActionIcon name={dark ? 'sun' : 'moon'} />
  </button>
  return <div ref={app} className="app" data-entry={entry}>
    {showMain && session ? <SignedIn session={session} theme={theme} entering={entering} onMotion={setMotion} /> :
      <div className="shell auth-shell" inert={entering}>
        <header className="masthead"><span className="brand">智向 <small>SKILLVECTOR</small></span>{theme}</header>
        <main className="auth-main">
          <div className="auth-art"><p>职业发展与模拟面试</p></div>
          <Auth notice={notice} onLogin={begin} onEnd={end} onRequestChange={requestChange} />
        </main>
      </div>}
    <div className="shell mark-layer" aria-hidden="true"><div className="mark-position"><Mark motion={session && showMain ? motion : 'idle'} /></div></div>
  </div>
}

function SignedIn({ session, theme, entering, onMotion }: { session: Session; theme: React.ReactNode; entering: boolean; onMotion: (motion: Motion) => void }) {
  const { user, api } = session
  const pages = user.developer ? Object.keys(sections) as Page[] : accessible[user.role]
  const canChat = user.role !== 'recruiter'
  function readRoute() {
    const route = location.hash.slice(2)
    if (location.hash.startsWith('#/')) {
      if (canChat && route === 'home') return null
      const allowed = pages.find(id => id === route)
      if (allowed) return allowed
    }
    return user.role === 'student' ? null : pages[0]
  }
  const [page, setPage] = useState<Page | null>(readRoute)
  const [open, setOpen] = useState(() => readRoute() !== null && !narrowScreen.matches && canChat)
  const [draft, setDraft] = useState('')
  const chat = useAssistant(api)
  const [slot, setSlot] = useState<AssistantSlot | null>(null)
  const view: AssistantChat = slot ? {
    ask: async () => {},
    reset: () => {},
    messages: slot.messages,
    phase: slot.pending ? 'answering' : 'idle',
    motion: slot.partial ? 'speaking' : slot.pending ? 'thinking' : 'idle',
    partial: slot.partial,
    partialAuthor: slot.partialAuthor,
    pendingLabel: slot.pendingLabel,
    notice: slot.notice,
    pending: slot.pending,
  } : chat
  const { pending, messages, partial, notice, motion } = view
  useEffect(() => { onMotion(motion) }, [motion, onMotion])
  useEffect(() => {
    setDraft('')
    if (!slot) return
    chat.reset()
  }, [slot?.id])
  const [narrow, setNarrow] = useState(narrowScreen.matches)
  const panelToggle = useRef<HTMLButtonElement>(null)
  const assistant = useRef<HTMLElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const latestAiText = useRef('')
  useEffect(() => {
    const isTextInput = (target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement => {
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return false
      return target instanceof HTMLTextAreaElement || !['button', 'checkbox', 'file', 'hidden', 'radio', 'range', 'reset', 'submit'].includes(target.type)
    }
    const insert = (target: HTMLInputElement | HTMLTextAreaElement, text: string) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), 'value')?.set
      setter?.call(target, text)
      try { target.setSelectionRange(text.length, text.length) } catch { /* Unsupported selection type. */ }
      target.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const inputAt = (event: DragEvent) => {
      const target = document.elementFromPoint(event.clientX, event.clientY)
      if (!isTextInput(target) || !target.closest('.work-content')) return null
      return target
    }
    const clearCue = () => document.querySelectorAll('.drop-target').forEach(element => element.classList.remove('drop-target'))
    const drop = (event: DragEvent) => {
      const target = inputAt(event)
      if (!target || !event.dataTransfer) return
      const text = event.dataTransfer.getData('text/plain')
      if (!text) return
      event.preventDefault()
      clearCue()
      target.focus()
      insert(target, text)
    }
    const dragover = (event: DragEvent) => {
      clearCue()
      const target = inputAt(event)
      if (target) {
        event.preventDefault()
        target.classList.add('drop-target')
      }
    }
    const dragleave = (event: DragEvent) => {
      if (!inputAt(event)) clearCue()
    }
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === 'i' && isTextInput(event.target) && latestAiText.current) {
        event.preventDefault(); insert(event.target, latestAiText.current)
      }
    }
    document.addEventListener('drop', drop, true)
    document.addEventListener('dragover', dragover, true)
    document.addEventListener('dragleave', dragleave, true)
    document.addEventListener('dragend', clearCue, true)
    document.addEventListener('keydown', shortcut)
    const remember = (event: Event) => { const text = (event as CustomEvent<string>).detail; if (typeof text === 'string') latestAiText.current = text }
    window.addEventListener('ai-output', remember)
    return () => {
      document.removeEventListener('drop', drop, true)
      document.removeEventListener('dragover', dragover, true)
      document.removeEventListener('dragleave', dragleave, true)
      document.removeEventListener('dragend', clearCue, true)
      document.removeEventListener('keydown', shortcut)
      window.removeEventListener('ai-output', remember)
    }
  }, [])
  const voice = useDictation(text => setDraft(previous => previous + (previous && !/\s$/.test(previous) ? ' ' : '') + text))
  const focused = !!slot?.focused
  const drawer = page !== null && narrow && open && !focused
  const hidden = page !== null && !open && !focused

  useEffect(() => { if (focused) setOpen(true) }, [focused])

  useEffect(() => {
    const resize = () => setNarrow(narrowScreen.matches)
    narrowScreen.addEventListener('change', resize)
    return () => narrowScreen.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    function navigate() {
      const next = readRoute()
      const canonical = '#/' + (next ?? 'home')
      if (location.hash !== canonical) history.replaceState(null, '', canonical)
      setPage(next)
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [user.role])
  useEffect(() => {
    if (drawer) panelToggle.current?.focus()
    else if (!page && open && document.activeElement === document.body) log.current?.focus({ preventScroll: true })
  }, [drawer, page, open])
  useEffect(() => {
    const viewport = window.visualViewport, panel = assistant.current
    if (!narrow || (page && !drawer) || !viewport || !panel) return
    // Keep the bottom composer inside the visual viewport when the keyboard opens.
    const fit = () => {
      panel.style.top = `${viewport.offsetTop}px`
      panel.style.height = `${viewport.height}px`
    }
    fit(); viewport.addEventListener('resize', fit); viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit); viewport.removeEventListener('scroll', fit)
      panel.style.removeProperty('top'); panel.style.removeProperty('height')
    }
  }, [drawer, narrow, page])
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [messages, partial, open, notice, page])
  function close() { voice.cancel(); setOpen(false); panelToggle.current?.focus() }
  function select(id: Page) {
    if (!pages.includes(id)) return
    if (!page && !narrow && canChat) setOpen(true)
    location.hash = '/' + id
  }
  function home() { voice.cancel(); location.hash = canChat ? '/home' : '/hiring'; setOpen(false) }
  function returnToChat() { location.hash = '/home'; setOpen(true) }
  function drawerKey(event: KeyboardEvent<HTMLElement>) {
    if (!drawer) return
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (event.key !== 'Tab') return
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')
    const first = controls[0], last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!canChat || !text || pending || voice.state !== 'idle' || slot?.disabled) return
    setOpen(true)
    setDraft('')
    if (slot) slot.submit(text)
    else void chat.ask(text)
  }

  return <AssistantSlotContext.Provider value={setSlot}><div className="shell signed-in" data-layout={focused ? 'interview' : page ? 'work' : 'home'} data-open={open || focused}
    data-motion={motion} data-chat={canChat} inert={entering}>
    <header className="masthead" inert={drawer}>
      <button className="brand" onClick={home} aria-label="智向首页">智向 <small>SKILLVECTOR</small></button>
      <div className="account"><span title={user.email}>{roleNames[user.role]} · {user.display_name}</span>
        <button onClick={session.logout}>退出登录</button>{theme}</div>
    </header>
    <nav className="sections" aria-label="职业发展栏目" inert={drawer}>
      {pages.map(id =>
        <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => select(id)}>{sections[id].label}</button>)}
    </nav>
    <main className="work-content" hidden={!page || focused} inert={drawer}><Workspace page={page} api={api} userId={user.id} /></main>
    {drawer && <div className="scrim" onClick={close} aria-hidden="true" />}
    {canChat && <aside ref={assistant} className="assistant" role={drawer ? 'dialog' : undefined} aria-modal={drawer || undefined} aria-label="智向助手" onKeyDown={drawerKey}>
      {page && !focused && <div className="assistant-heading" aria-hidden={hidden}><h2>AI 助手</h2></div>}
      {page && !focused && <button ref={panelToggle} className="panel-toggle" aria-expanded={open} aria-controls="chat"
        aria-label={open ? '收起侧栏对话' : '展开侧栏对话'} title={open ? '收起侧栏对话' : '展开侧栏对话'}
        onClick={() => open ? close() : setOpen(true)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d={open ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'} />
        </svg>
      </button>}
      <div className="mark-position">
        {page && !focused && <button className="return-to-chat" aria-label="返回首页对话" title="返回首页对话" onClick={returnToChat} />}
      </div>
      <div id="chat" className="chat" inert={hidden} aria-hidden={hidden}>
        {slot?.header}
        {(page || open) && <div ref={log} className="history" role="log" tabIndex={-1} aria-label="对话记录">
            {!slot && page && !messages.length && <p className="note">{page === 'skills' ? '可请 AI 帮你整理技能词条，再复制到词条编辑表单。' : page === 'resume' ? '描述你的真实经历，让 AI 按简历模块整理；回复可编辑后快速填入表单。' : '从一个目标岗位或一段项目经历开始提问。'}</p>}
            <AssistantMessages chat={view} />
            {slot?.ended && <p className="note interview-ended">{slot.ended}</p>}
          </div>}
        {!slot && page === 'skills' && <button type="button" onClick={() => setDraft('请根据我接下来提供的经历，帮我撰写一个能力词条。请先询问我需要补充的事实，不要虚构经历或成果。最终请按「词条名称：…\n自我评价描述：…」格式给出，描述包括技能掌握情况、具体做法和可验证成果。')}>请 AI 帮我撰写词条</button>}
        {!slot && page === 'resume' && <button type="button" onClick={() => setDraft(resumeDraftPrompt)}>请 AI 整理简历模块</button>}
        {!slot?.ended && <form className="composer" onSubmit={send}>
          <textarea aria-label={slot?.label ?? '向智向提问'} placeholder={slot?.placeholder ?? '向智向提问…'} maxLength={slot?.maxLength} rows={Math.min(4, draft.split('\n').length)} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); event.currentTarget.form?.requestSubmit() }
          }} />
          <div className="actions">{voice.state === 'idle' ?
            <button type="button" className="icon-button" onClick={voice.start} aria-label="语音输入" title="语音输入">
              <ActionIcon name="mic" />
            </button> : <>
            <button type="button" disabled={voice.state !== 'listening'} onClick={voice.stop}>停止</button><button type="button" onClick={voice.cancel}>取消</button></>}
            <button type="submit" className="primary icon-button" aria-label="发送" title="发送" disabled={!draft.trim() || pending || voice.state !== 'idle' || slot?.disabled}>
              <ActionIcon name="send" />
            </button></div>
          {voice.state !== 'idle' && <p role="status">{voice.state === 'starting' ? '等待麦克风授权…' : voice.state === 'stopping' ? '正在整理转写…' : '正在听写 · ' + voice.seconds + ' 秒'}</p>}
          {voice.error && <p role="status">{voice.error}</p>}
        </form>}
      </div>
    </aside>}
  </div></AssistantSlotContext.Provider>
}
