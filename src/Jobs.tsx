import { useEffect, useState, type FormEvent } from 'react'
import type { Api } from './api'
import './jobs.css'

type Job = {
  id: string
  company_name: string
  title: string
  location: string
  description: string
  contact: string
  delivery: string
  created_at: string
}

type JobPage = { items: Job[]; has_more: boolean }

function JobList({ api, recruiter }: { api: Api; recruiter: boolean }) {
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState<JobPage | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setError('')
    setResult(null)
    api<JobPage>(`/jobs?page=${page}`, { signal }).then(data => {
      if (!signal.aborted) setResult(data)
    }).catch(err => {
      if (!signal.aborted) setError(err instanceof Error ? err.message : '岗位加载失败。')
    })
    return () => controller.abort()
  }, [api, page, refresh])

  const [selected, setSelected] = useState<Job | null>(null)
  const [copied, setCopied] = useState('')
  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(`${label}已复制`)
      window.setTimeout(() => setCopied(''), 1800)
    } catch { setCopied('复制失败，请手动选择文本') }
  }
  function link(value: string) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`
    try {
      const url = new URL(value)
      return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
    } catch { return undefined }
  }

  const loading = !result && !error
  return <>
  <section className="job-list" aria-busy={loading}>
    <div className="job-list-header">
      <h2>{recruiter ? '我发布的岗位' : '最新岗位'}</h2>
      <button type="button" disabled={loading} onClick={() => setRefresh(n => n + 1)}>
        {error ? '重新加载' : '刷新'}
      </button>
    </div>
    {loading && <p className="note" role="status">正在加载岗位…</p>}
    {error && <p role="alert">{error}</p>}
    {result?.items.length === 0 && <p className="note">{recruiter ? '你还没有发布岗位。' : '暂无企业发布的岗位。'}</p>}
    {result?.items.length ? <div className="job-cards">{result.items.map(job =>
      <button className="job-card" type="button" key={job.id} onClick={() => { setSelected(job); setCopied('') }}>
        <strong>{job.company_name}</strong>
        <span className="job-card-title">{job.title}</span>
        <span className="job-card-description">{job.description}</span>
      </button>)}</div> : null}
    {(page > 1 || result?.has_more) && <div className="actions">
      <button type="button" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>上一页</button>
      <span className="note">第 {page} 页</span>
      <button type="button" disabled={!result?.has_more} onClick={() => setPage(page + 1)}>下一页</button>
    </div>}
  </section>
  {selected && <div className="job-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}>
    <section className="job-detail" role="dialog" aria-modal="true" aria-labelledby="job-detail-title">
      <button type="button" className="job-close" onClick={() => setSelected(null)} aria-label="关闭职位详情">×</button>
      <p className="kicker">{selected.company_name}</p><h2 id="job-detail-title">{selected.title}</h2>
      {selected.location && <p className="job-detail-row">工作地点：{selected.location}</p>}
      <h3>岗位要求</h3><p className="job-description">{selected.description}</p>
      <h3>联系方式</h3><p className="job-description">{selected.contact}</p>
      {selected.delivery && <p className="job-detail-row">投递方式：{link(selected.delivery) ? <a href={link(selected.delivery)} target="_blank" rel="noreferrer">{selected.delivery}</a> : selected.delivery}</p>}
      <div className="actions">
        <button type="button" onClick={() => void copy('联系方式', selected.contact)}>复制联系方式</button>
        {selected.delivery && <button type="button" onClick={() => void copy('投递方式', selected.delivery)}>复制投递方式</button>}
        {copied && <p role="status" className="note">{copied}</p>}
      </div>
    </section>
  </div>}
  </>
}

export function Jobs({ api, recruiter }: { api: Api; recruiter: boolean }) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [published, setPublished] = useState<Job | null>(null)
  const [composer, setComposer] = useState(false)

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    setError('')
    for (const [name, value] of fields) {
      if (!String(value).trim()) {
        setError('所有字段均为必填，不能只填写空格。')
        form.querySelector<HTMLElement>(`[name="${name}"]`)?.focus()
        return
      }
    }
    setSending(true)
    try {
      const payload = Object.fromEntries(fields)
      const job = await api<Job>('/jobs', { method: 'POST', body: JSON.stringify(payload) })
      form.reset()
      setPublished(job)
      setComposer(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : '发布失败，请重试。')
    } finally {
      setSending(false)
    }
  }

  return <div className="jobs">
    <JobList key={published?.id} api={api} recruiter={recruiter} />
    <button type="button" className="job-fab" aria-label="投放岗位信息" title="投放岗位信息" onClick={() => setComposer(true)}>+</button>
    {composer && <div className="job-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setComposer(false) }}>
      <section className="job-compose" role="dialog" aria-modal="true" aria-labelledby="job-compose-title">
        <button type="button" className="job-close" onClick={() => setComposer(false)} aria-label="关闭岗位表单">×</button>
        <h2 id="job-compose-title">投放岗位信息</h2>
        <p className="note">任何登录用户都可以提交。提交后即公开显示，请勿填写私人敏感信息。</p>
        <form onSubmit={publish} onInput={() => setError('')}>
          <fieldset disabled={sending}>
            <label>公司名称<input name="company_name" required maxLength={120} autoComplete="organization" /></label>
            <label>岗位名称<input name="title" required maxLength={100} /></label>
            <label>工作地点<input name="location" required maxLength={100} placeholder="城市或办公地点" /></label>
            <label>岗位要求描述<textarea name="description" rows={5} required maxLength={5000} /></label>
            <label>联系方式<input name="contact" required maxLength={200} placeholder="邮箱或电话" /></label>
            <label>投递链接 / 邮箱<input name="delivery" required maxLength={300} placeholder="https://… 或邮箱" /></label>
          </fieldset>
          <div className="actions">
            <button className="primary" disabled={sending}>{sending ? '正在提交…' : '提交岗位'}</button>
            {error && <p role="alert">{error}</p>}
            {published && !sending && <p role="status" className="note">已发布「{published.title}」。</p>}
          </div>
        </form>
      </section>
    </div>}
  </div>
}
