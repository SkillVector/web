import { useEffect, useMemo, useRef, useState } from 'react'
import { EventSourceParserStream } from 'eventsource-parser/stream'
import type { Api } from './api'
import { useAssistantSlot } from './Assistant'
import type { AssistantSlot } from './Assistant'
import './interview.css'

type Job = {
  id: string
  company_name: string
  title: string
  location: string
  description: string
}

type JobPage = { items: Job[]; has_more: boolean }

type InterviewMessage = { role: 'assistant' | 'user'; content: string; created_at: string }

type InterviewDetail = {
  id: string
  job_id: string
  company_name: string
  title: string
  location: string
  description: string
  status: 'active' | 'completed'
  created_at: string
  completed_at: string | null
  messages: InterviewMessage[]
}

type InterviewSummary = { id: string; company_name: string; title: string; status: 'active' | 'completed'; created_at: string }

type SkillEntry = { id: string; name: string; description: string }

type StoredResume = {
  contact?: Record<string, unknown>
  experiences?: { kind?: unknown; name?: unknown; period?: unknown; details?: unknown }[]
  selectedSkills?: unknown
}

/** Flattens the locally saved resume builder draft into the plain text the interviewer reads. */
function resumeText(userId: string, skills: SkillEntry[]): string {
  try {
    const raw = localStorage.getItem(`resume-builder:${userId}`)
    if (!raw) return ''
    const data = JSON.parse(raw) as StoredResume
    const contact = data.contact ?? {}
    const value = (key: string) => typeof contact[key] === 'string' ? (contact[key] as string).trim() : ''
    const lines: string[] = []
    const name = value('name')
    const target = value('target')
    if (name || target) lines.push([name, target && `求职意向：${target}`].filter(Boolean).join('｜'))
    const school = value('school')
    const education = value('education')
    if (school || education) lines.push([school, education].filter(Boolean).join('｜'))
    const contactLine = [
      value('phone') && `手机：${value('phone')}`,
      value('email') && `邮箱：${value('email')}`,
      value('link') && `主页：${value('link')}`,
    ].filter(Boolean)
    if (contactLine.length) lines.push(contactLine.join('｜'))
    for (const item of Array.isArray(data.experiences) ? data.experiences : []) {
      const kind = typeof item?.kind === 'string' ? item.kind : ''
      const title = typeof item?.name === 'string' ? item.name.trim() : ''
      const period = typeof item?.period === 'string' ? item.period.trim() : ''
      const details = typeof item?.details === 'string' ? item.details.trim() : ''
      if (!kind && !title && !details) continue
      lines.push(`${kind}｜${title}${period ? `｜${period}` : ''}`)
      if (details) lines.push(details)
    }
    const selected = Array.isArray(data.selectedSkills)
      ? data.selectedSkills.filter((id): id is string => typeof id === 'string')
      : []
    const chosen = selected.map(id => skills.find(skill => skill.id === id)).filter((skill): skill is SkillEntry => !!skill)
    if (chosen.length) {
      lines.push('个人能力')
      for (const skill of chosen) lines.push(`- ${skill.name}：${skill.description}`)
    }
    return lines.join('\n')
  } catch { return '' }
}

async function readStream(response: Response, signal: AbortSignal, show: (text: string) => void): Promise<{ text: string; status: string }> {
  if (!response.body || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
    throw new Error('服务未返回流式回复，请检查接口配置。')
  }
  const reader = response.body.pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream({ onError: 'terminate' })).getReader()
  let text = ''
  const interrupted = new Error('面试官回复中断，请重试。')
  try {
    while (true) {
      const { done, value } = await reader.read().catch(() => { throw interrupted })
      if (done) throw interrupted
      if (value.event === 'error') throw new Error(value.data)
      if (value.event === 'done' && text.trim()) return { text, status: value.data }
      if (value.event !== 'delta') throw interrupted
      const delta: unknown = JSON.parse(value.data)
      if (typeof delta !== 'string') throw interrupted
      signal.throwIfAborted()
      text += delta
      show(text)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function InterviewRoom({ api, detail, onBack, onUpdated }: { api: Api; detail: InterviewDetail; onBack: () => void; onUpdated: () => void }) {
  const [messages, setMessages] = useState(detail.messages)
  const [status, setStatus] = useState(detail.status)
  const [partial, setPartial] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const sendRef = useRef<(content: string) => void>(() => {})

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      // React StrictMode remounts effects; abort only when the room is truly gone.
      queueMicrotask(() => { if (!mounted.current) active.current?.abort() })
    }
  }, [])

  async function stream(content: string) {
    if (active.current) return
    const controller = new AbortController()
    const { signal } = active.current = controller
    setBusy(true); setError('')
    let visible = ''
    try {
      const result = await api<{ text: string; status: string }>(`/interviews/${encodeURIComponent(detail.id)}/messages`, {
        method: 'POST', signal, headers: { Accept: 'text/event-stream' }, body: JSON.stringify({ content }),
        read: response => readStream(response, signal, text => { visible = text; setPartial(text) }),
      })
      signal.throwIfAborted()
      const now = new Date().toISOString()
      setMessages(old => [...old, ...(content ? [{ role: 'user' as const, content, created_at: now }] : []), { role: 'assistant' as const, content: result.text, created_at: now }])
      if (result.status === 'completed') setStatus('completed')
      onUpdated()
    } catch (failure) {
      if (signal.aborted) return
      if (visible) setMessages(old => [...old, { role: 'assistant', content: visible, created_at: new Date().toISOString() }])
      setError(failure instanceof Error ? failure.message : 'AI 服务暂不可用。')
    } finally {
      if (active.current === controller) {
        active.current = null
        setPartial('')
        setBusy(false)
      }
    }
  }

  sendRef.current = content => {
    if (status === 'completed') return
    void stream(content)
  }

  useEffect(() => {
    if (detail.messages.length === 0 && detail.status === 'active' && !active.current) void stream('')
    // The opening question is requested exactly once per opened interview.
  }, [detail.id])

  const back = useRef(onBack)
  back.current = onBack
  const slot: AssistantSlot = useMemo(() => ({
    id: detail.id,
    disabled: busy || status === 'completed',
    pending: busy && !partial,
    pendingLabel: '面试官正在思考…',
    label: '你的回答',
    placeholder: '结合实际经历作答，越具体越有帮助。',
    maxLength: 4000,
    ended: status === 'completed' ? '本次模拟面试已结束，以上是面试官的整体反馈与改进建议。' : undefined,
    messages: messages.map(message => ({ author: message.role === 'assistant' ? '面试官' : '我', text: message.content })),
    partial,
    partialAuthor: '面试官',
    notice: error,
    submit: content => sendRef.current(content),
    focused: true,
    header: <div className="interview-brief">
      <header className="interview-header">
        <div>
          <p className="kicker">{detail.company_name}</p>
          <h2>{detail.title}</h2>
          <p className="note">面试地点：{detail.location} · {status === 'completed' ? '已结束' : '进行中'}</p>
        </div>
        <button type="button" onClick={() => back.current()}>返回岗位选择</button>
      </header>
      <details className="interview-job"><summary>查看岗位描述</summary><p>{detail.description}</p></details>
    </div>,
  }), [detail.id, detail.company_name, detail.title, detail.location, detail.description, busy, partial, status, messages, error])
  useAssistantSlot(slot)

  return null
}

export function Interview({ api, userId }: { api: Api; userId: string }) {
  const [jobs, setJobs] = useState<JobPage | null>(null)
  const [page, setPage] = useState(1)
  const [jobsError, setJobsError] = useState('')
  const [selected, setSelected] = useState<Job | null>(null)
  const [skills, setSkills] = useState<SkillEntry[]>([])
  const [resume, setResume] = useState(() => resumeText(userId, []))
  const [history, setHistory] = useState<InterviewSummary[]>([])
  const [detail, setDetail] = useState<InterviewDetail | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setJobsError('')
    setJobs(null)
    api<JobPage>(`/jobs?page=${page}`, { signal }).then(data => {
      if (!signal.aborted) setJobs(data)
    }).catch(err => {
      if (!signal.aborted) setJobsError(err instanceof Error ? err.message : '岗位加载失败。')
    })
    return () => controller.abort()
  }, [api, page])

  async function refreshHistory() {
    try {
      setHistory(await api<InterviewSummary[]>('/interviews'))
    } catch { /* history is secondary; the active room still works */ }
  }
  useEffect(() => { void refreshHistory() }, [api])
  useEffect(() => {
    let active = true
    void api<SkillEntry[]>('/me/skill-entries').then(entries => {
      if (!active) return
      setSkills(entries)
      setResume(resumeText(userId, entries))
    }).catch(() => { /* the resume preview still works without skill names */ })
    return () => { active = false }
  }, [api, userId])

  async function start() {
    if (!selected || starting) return
    setStarting(true); setError('')
    try {
      const created = await api<{ id: string }>('/interviews', {
        method: 'POST', body: JSON.stringify({ job_id: selected.id, resume: resumeText(userId, skills).trim() }),
      })
      setDetail({
        id: created.id, job_id: selected.id, company_name: selected.company_name, title: selected.title,
        location: selected.location, description: selected.description, status: 'active',
        created_at: new Date().toISOString(), completed_at: null, messages: [],
      })
      void refreshHistory()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '无法开始面试。')
    } finally { setStarting(false) }
  }

  async function open(id: string) {
    setError('')
    try {
      setDetail(await api<InterviewDetail>(`/interviews/${encodeURIComponent(id)}`))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '无法打开面试记录。')
    }
  }

  if (detail) return <InterviewRoom api={api} detail={detail} onBack={() => { setDetail(null); void refreshHistory() }} onUpdated={() => { void refreshHistory() }} />

  const loading = !jobs && !jobsError
  return <div className="interview-setup">
    <section className="interview-jobs" aria-busy={loading}>
      <h2>选择面试岗位</h2>
      {loading && <p className="note" role="status">正在加载岗位…</p>}
      {jobsError && <p role="alert">{jobsError}</p>}
      {jobs?.items.length === 0 && <p className="note">暂无企业发布的岗位，请等待招聘者发布后再试。</p>}
      {jobs?.items.length ? <div className="interview-job-list">{jobs.items.map(job =>
        <button type="button" key={job.id} className={`interview-job-card${selected?.id === job.id ? ' is-selected' : ''}`} aria-pressed={selected?.id === job.id} onClick={() => setSelected(job)}>
          <strong>{job.company_name}</strong>
          <span>{job.title}</span>
          <span className="note">{job.location}</span>
        </button>)}</div> : null}
      {(page > 1 || jobs?.has_more) && <div className="actions">
        <button type="button" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>上一页</button>
        <span className="note">第 {page} 页</span>
        <button type="button" disabled={!jobs?.has_more} onClick={() => setPage(page + 1)}>下一页</button>
      </div>}
    </section>
    <section className="interview-prepare">
      <h2>面试准备</h2>
      {selected ? <p className="interview-choice">已选岗位：{selected.company_name} · {selected.title}</p> : <p className="note">先在上方选择要面试的岗位。</p>}
      {resume.trim()
        ? <div className="interview-resume">
          <p className="note">面试官会使用你在「生成简历」中的内容：{resume.split('\n')[0]}</p>
          <details><summary>查看简历内容</summary><pre>{resume}</pre></details>
          <a href="#/resume">修改简历</a>
        </div>
        : <p className="notice">还没有简历内容，请先到 <a href="#/resume">生成简历</a> 填写后再开始面试。</p>}
      <p className="note">你的能力词条会自动提供给面试官。面试共 5 个回答，结束后由面试官给出反馈。</p>
      {error && <p role="alert" className="notice">{error}</p>}
      <div className="actions"><button type="button" className="primary" disabled={!selected || !resume.trim() || starting} onClick={() => void start()}>{starting ? '正在开始…' : '开始模拟面试'}</button></div>
    </section>
    {history.length > 0 && <section className="interview-history">
      <h2>我的面试记录</h2>
      {history.map(item => <button type="button" key={item.id} className="interview-history-row" onClick={() => void open(item.id)}>
        <span>{item.company_name} · {item.title}</span>
        <span className="note">{item.status === 'completed' ? '已结束' : '进行中'} · {item.created_at}</span>
      </button>)}
    </section>}
  </div>
}
