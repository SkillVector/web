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

  const loading = !result && !error
  return <section className="job-list" aria-busy={loading}>
    <div className="job-list-header">
      <h2>{recruiter ? '我发布的岗位' : '企业招聘岗位'}</h2>
      <button type="button" disabled={loading} onClick={() => setRefresh(n => n + 1)}>
        {error ? '重新加载' : '刷新'}
      </button>
    </div>
    {loading && <p className="note" role="status">正在加载岗位…</p>}
    {error && <p role="alert">{error}</p>}
    {result?.items.length === 0 && <p className="note">{recruiter ? '你还没有发布岗位。' : '暂无企业发布的岗位。'}</p>}
    {result?.items.map(job => {
      const date = job.created_at.replace(' ', 'T') + 'Z'
      return <details key={job.id}>
        <summary>
          <strong>{job.title}</strong>
          <span className="job-meta note">
            <span>{job.company_name} · {job.location}</span>
            <time dateTime={date}>{new Date(date).toLocaleDateString('zh-CN')} 发布</time>
          </span>
        </summary>
        <p className="job-description">{job.description}</p>
        <p>联系方式：{job.contact}</p>
      </details>
    })}
    {(page > 1 || result?.has_more) && <div className="actions">
      <button type="button" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>上一页</button>
      <span className="note">第 {page} 页</span>
      <button type="button" disabled={!result?.has_more} onClick={() => setPage(page + 1)}>下一页</button>
    </div>}
  </section>
}

export function Jobs({ api, recruiter }: { api: Api; recruiter: boolean }) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [published, setPublished] = useState<Job | null>(null)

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
      const job = await api<Job>('/jobs', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fields)),
      })
      form.reset()
      setPublished(job)
    } catch (err) {
      setError(err instanceof Error ? err.message : '发布失败，请重试。')
    } finally {
      setSending(false)
    }
  }

  return <div className="jobs">
    {recruiter && <>
      <p className="kicker">工作区 / 企业招聘</p>
      <h1>发布招聘信息</h1>
      <p className="lead">请填写本企业的岗位信息。发布后，学生和教师都能查看岗位详情及联系方式。</p>
      <form onSubmit={publish} onInput={() => setError('')}>
        <fieldset disabled={sending}>
          <label>企业名称<input name="company_name" required maxLength={120} autoComplete="organization" /></label>
          <label>岗位名称<input name="title" required maxLength={100} /></label>
          <label>工作地点<input name="location" required maxLength={100} placeholder="城市或远程办公" /></label>
          <label>联系方式<input name="contact" required maxLength={200} placeholder="招聘邮箱、电话或其他投递方式" /></label>
          <label className="job-description-field">岗位描述
            <textarea name="description" rows={5} required maxLength={5000} placeholder="介绍工作职责、技能要求和到岗时间，最多 5000 字。" />
          </label>
        </fieldset>
        <div className="actions">
          <button className="primary" disabled={sending}>{sending ? '正在发布…' : '发布岗位'}</button>
          {error ? <p role="alert">{error}</p> : published && !sending && <p className="note" role="status">已发布「{published.title}」。</p>}
        </div>
      </form>
    </>}
    <JobList key={published?.id} api={api} recruiter={recruiter} />
  </div>
}
