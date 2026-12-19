import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { api, apiEnabled } from './api'
import { Workspace, sections } from './Workspace'
import type { Page } from './Workspace'
import { useDictation } from './useDictation'

const narrowScreen = matchMedia('(max-width: 799px)')
const darkScreen = matchMedia('(prefers-color-scheme: dark)')
const pageIds = Object.keys(sections) as Page[]
const diamond = 'M0 0 15 -25.980762 0 -51.961524 -15 -25.980762 Z'
type Message = { author: '你' | '智向'; text: string }

function Mark({ answering }: { answering: boolean }) {
  return <svg viewBox="-58 -58 116 116" className={answering ? 'mark answering' : 'mark'} aria-hidden="true">
    <g className="anchor">
      <g className="slots">
        <path className="left-wing" d={diamond} fill="currentColor" />
        <path d={diamond} transform="rotate(30)" fill="var(--neutral)" />
        <path className="right-wing" d={diamond} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  </svg>
}

function ActionIcon({ name }: { name: 'sun' | 'moon' | 'mic' | 'send' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {name === 'sun' && <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>}
    {name === 'moon' && <path d="M20.5 14.5a8.7 8.7 0 0 1-11-11 9 9 0 1 0 11 11Z" />}
    {name === 'mic' && <><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6" /></>}
    {name === 'send' && <path d="m21 3-6.5 18-4-7.5L3 9.5 21 3ZM10.5 13.5 21 3" />}
  </svg>
}

export default function App() {
  const [page, setPage] = useState<Page | null>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [notice, setNotice] = useState('')
  const [requestPhase, setRequestPhase] = useState<'idle' | 'preparing' | 'answering'>('idle')
  const pending = requestPhase !== 'idle'
  const [narrow, setNarrow] = useState(narrowScreen.matches)
  const [systemDark, setSystemDark] = useState(darkScreen.matches)
  const [choice, setChoice] = useState(() => localStorage.getItem('skillvector-theme'))
  const [account, setAccount] = useState<{token: string; role: string} | null>(null)
  const [loginError, setLoginError] = useState('')
  const login = useRef<HTMLDialogElement>(null)
  const conversation = useRef('')
  const panelToggle = useRef<HTMLButtonElement>(null)
  const assistant = useRef<HTMLElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const voice = useDictation(text => setDraft(previous => previous + (previous && !/\s$/.test(previous) ? ' ' : '') + text))
  const dark = choice === 'dark' || (choice !== 'light' && systemDark)
  const themeLabel = dark ? '切换到明亮主题' : '切换到暗色主题'
  const drawer = page !== null && narrow && open
  const hidden = page !== null && !open

  useEffect(() => {
    const resize = () => setNarrow(narrowScreen.matches)
    const recolor = () => setSystemDark(darkScreen.matches)
    narrowScreen.addEventListener('change', resize); darkScreen.addEventListener('change', recolor)
    return () => { narrowScreen.removeEventListener('change', resize); darkScreen.removeEventListener('change', recolor) }
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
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
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [messages, open, notice])
  function toggleTheme() {
    const next = dark ? 'light' : 'dark'; localStorage.setItem('skillvector-theme', next); setChoice(next)
  }
  function close() { voice.cancel(); setOpen(false); panelToggle.current?.focus() }
  function select(id: Page) { if (!page) setOpen(true); setPage(id) }
  function home() { voice.cancel(); setPage(null); setOpen(false) }
  function returnToChat() { setPage(null); setOpen(true) }
  function drawerKey(event: KeyboardEvent<HTMLElement>) {
    if (!drawer) return
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (event.key !== 'Tab') return
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')
    const first = controls[0], last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoginError('')
    const form = event.currentTarget
    try {
      const session = await api('/auth/login', '', Object.fromEntries(new FormData(form)))
      if (typeof session.access_token !== 'string' || !session.access_token) throw new Error('服务没有返回有效登录凭据。')
      const profile = await api('/me', session.access_token)
      setAccount({ token: session.access_token, role: profile.role }); form.reset(); login.current?.close()
    } catch (error) { setLoginError(error instanceof Error ? error.message : '登录失败。') }
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || pending || voice.state !== 'idle') return
    setOpen(true); setDraft(''); setNotice(''); setMessages(old => [...old, { author: '你', text }]); setRequestPhase('preparing')
    try {
      if (apiEnabled && !account) throw new Error('尚未发送到服务器，请登录后重新提问。')
      const token = account?.token ?? ''
      if (!conversation.current) {
        const resource = await api('/assistant/conversations', token, {})
        if (typeof resource.id !== 'string' || !resource.id) throw new Error('会话服务未返回会话编号。')
        conversation.current = resource.id
      }
      setRequestPhase('answering')
      const reply = await api('/assistant/conversations/' + encodeURIComponent(conversation.current) + '/messages', token, { content: text })
      if (typeof reply.content !== 'string' || !reply.content.trim()) throw new Error('服务未返回有效回复。')
      setMessages(old => [...old, { author: '智向', text: reply.content }])
    } catch (error) { setNotice(error instanceof Error ? error.message : '服务暂不可用。') }
    finally { setRequestPhase('idle') }
  }

  return <div className="shell" data-layout={page ? 'work' : 'home'} data-open={open}>
    <header className="masthead" inert={drawer}>
      <button className="brand" onClick={home} aria-label="智向首页">智向 <small>SKILLVECTOR</small></button>
      <div>{apiEnabled && !account && <button onClick={() => login.current?.showModal()}>登录</button>}
        <button className="icon-button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>
          <ActionIcon name={dark ? 'sun' : 'moon'} />
        </button></div>
    </header>
    <nav className="sections" aria-label="职业发展栏目" inert={drawer}>
      {pageIds.filter(id => id !== 'talent' || account?.role === 'teacher').map(id =>
        <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => select(id)}>{sections[id].label}</button>)}
    </nav>
    <main className="work-content" hidden={!page} inert={drawer}><Workspace page={page} /></main>
    {drawer && <div className="scrim" onClick={close} aria-hidden="true" />}
    <aside ref={assistant} className="assistant" role={drawer ? 'dialog' : undefined} aria-modal={drawer || undefined} aria-label="智向助手" onKeyDown={drawerKey}>
      {page && <div className="assistant-heading" aria-hidden={hidden}><h2>AI 助手</h2></div>}
      {page && <button ref={panelToggle} className="panel-toggle" aria-expanded={open} aria-controls="chat"
        aria-label={open ? '收起侧栏对话' : '展开侧栏对话'} title={open ? '收起侧栏对话' : '展开侧栏对话'}
        onClick={() => open ? close() : setOpen(true)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d={open ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'} />
        </svg>
      </button>}
      <div className="mark-position">
        <Mark answering={requestPhase === 'answering'} />
        {page && <button className="return-to-chat" aria-label="返回首页对话" title="返回首页对话" onClick={returnToChat} />}
      </div>
      <div id="chat" className="chat" inert={hidden} aria-hidden={hidden}>
        {(page || open) && <div ref={log} className="history" role="log" tabIndex={-1} aria-label="对话记录">
            {page && !messages.length && <p className="note">从一个目标岗位或一段项目经历开始提问。</p>}
            {messages.map((message, index) => <article key={index}><b>{message.author}</b><p>{message.text}</p></article>)}
            {pending && <p role="status">{requestPhase === 'preparing' ? '准备会话…' : '等待回复…'}</p>}{notice && <p className="notice" role="status">{notice}</p>}
          </div>}
        <form className="composer" onSubmit={send}>
          <textarea aria-label="向智向提问" placeholder="向智向提问…" rows={Math.min(4, draft.split('\n').length)} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); event.currentTarget.form?.requestSubmit() }
          }} />
          <div className="actions">{voice.state === 'idle' ?
            <button type="button" className="icon-button" onClick={voice.start} aria-label="语音输入" title="语音输入">
              <ActionIcon name="mic" />
            </button> : <>
            <button type="button" disabled={voice.state !== 'listening'} onClick={voice.stop}>停止</button><button type="button" onClick={voice.cancel}>取消</button></>}
            <button type="submit" className="primary icon-button" aria-label="发送" title="发送" disabled={!draft.trim() || pending || voice.state !== 'idle'}>
              <ActionIcon name="send" />
            </button></div>
          {voice.state !== 'idle' && <p role="status">{voice.state === 'starting' ? '等待麦克风授权…' : voice.state === 'stopping' ? '正在整理转写…' : '正在听写 · ' + voice.seconds + ' 秒'}</p>}
          {voice.error && <p role="status">{voice.error}</p>}
        </form>
      </div>
    </aside>
    <dialog ref={login}><form onSubmit={signIn}><h2>登录智向</h2>
      <label>邮箱<input name="email" type="email" autoComplete="username" required /></label>
      <label>密码<input name="password" type="password" autoComplete="current-password" required /></label>
      {loginError && <p role="alert">{loginError}</p>}
      <div className="actions"><button type="button" onClick={() => login.current?.close()}>取消</button><button className="primary">登录</button></div>
    </form></dialog>
  </div>
}
