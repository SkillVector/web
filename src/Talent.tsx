import { useEffect, useRef, useState } from 'react'
import type { Api } from './api'
import { parseSavedResume, resumeDocumentHtml } from './resumeDocument'
import './talent.css'

type TalentJob = { id: string; company_name: string; title: string; location: string; description: string; created_at: string }
type Skill = { name: string; description: string }
type Recommendation = { student_id: string; display_name: string; reason: string; skills: Skill[] }
type Archive = { id: string; name: string; created_at: string; updated_at: string }
type ArchiveDetail = Archive & { content: string }
type Viewer = { student: Recommendation; archives: Archive[] | null; activeId: string; html: string; error: string }

export function Talent({ api }: { api: Api }) {
  const [jobs, setJobs] = useState<TalentJob[] | null>(null)
  const [jobsError, setJobsError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<Recommendation[] | null>(null)
  const [error, setError] = useState('')
  const [viewer, setViewer] = useState<Viewer | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setJobsError('')
    api<TalentJob[]>('/talent/jobs', { signal }).then(data => {
      if (!signal.aborted) setJobs(data)
    }).catch(err => {
      if (!signal.aborted) setJobsError(err instanceof Error ? err.message : '岗位加载失败。')
    })
    return () => controller.abort()
  }, [api])

  async function recommend(job: TalentJob) {
    const id = ++requestId.current
    setSelectedId(job.id)
    setItems(null)
    setError('')
    setLoading(true)
    try {
      const data = await api<{ items: Recommendation[] }>('/talent/recommendations', { method: 'POST', body: JSON.stringify({ job_id: job.id }) })
      if (id === requestId.current) setItems(data.items)
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : '人才推荐失败，请重试。')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  function patchViewer(studentId: string, patch: Partial<Viewer>) {
    setViewer(current => current && current.student.student_id === studentId ? { ...current, ...patch } : current)
  }

  async function openResumes(student: Recommendation) {
    setViewer({ student, archives: null, activeId: '', html: '', error: '' })
    try {
      const archives = await api<Archive[]>(`/talent/students/${student.student_id}/resumes`)
      patchViewer(student.student_id, { archives })
      if (archives.length) void showArchive(student, archives[0].id)
    } catch (err) {
      patchViewer(student.student_id, { error: err instanceof Error ? err.message : '简历列表加载失败。' })
    }
  }

  async function showArchive(student: Recommendation, resumeId: string) {
    patchViewer(student.student_id, { activeId: resumeId, html: '', error: '' })
    try {
      const detail = await api<ArchiveDetail>(`/talent/students/${student.student_id}/resumes/${resumeId}`)
      const parsed = parseSavedResume(detail.content)
      if (!parsed) throw new Error('该简历内容无法读取。')
      const html = resumeDocumentHtml({ contact: parsed.contact, experiences: parsed.experiences, skills: parsed.skills, photoUrl: parsed.photoUrl, template: parsed.template })
      setViewer(current => current && current.student.student_id === student.student_id && current.activeId === resumeId ? { ...current, html } : current)
    } catch (err) {
      setViewer(current => current && current.student.student_id === student.student_id && current.activeId === resumeId ? { ...current, error: err instanceof Error ? err.message : '简历加载失败。' } : current)
    }
  }

  const loadingJobs = jobs === null && !jobsError
  return <div className="talent">
    <section className="talent-jobs" aria-busy={loadingJobs}>
      <div className="job-list-header">
        <h2>我发布的岗位</h2>
        <span className="note">选择岗位后由 AI 检索学生的个人能力</span>
      </div>
      {loadingJobs && <p className="note" role="status">正在加载岗位…</p>}
      {jobsError && <p role="alert">{jobsError}</p>}
      {jobs?.length === 0 && <p className="note">你还没有发布岗位，可在「就业资讯」栏目投放岗位信息。</p>}
      {jobs && jobs.length > 0 && <div className="talent-job-list">{jobs.map(job =>
        <button type="button" key={job.id} className="talent-job" aria-pressed={selectedId === job.id} onClick={() => recommend(job)}>
          <strong>{job.company_name}</strong>
          <span className="talent-job-title">{job.title}</span>
          <span className="note">{job.location}</span>
        </button>)}</div>}
    </section>
    {selectedId && <section className="talent-results" aria-busy={loading}>
      <h2>推荐学生</h2>
      {loading && <p className="note" role="status">AI 正在检索学生个人能力并筛选适合该岗位的学生…</p>}
      {error && <p role="alert">{error}</p>}
      {items?.length === 0 && !error && <p className="note">暂无填写个人能力且与岗位匹配的学生。</p>}
      {items && items.length > 0 && <div className="talent-cards">{items.map(item =>
        <article className="talent-card" key={item.student_id}>
          <div className="talent-card-head">
            <strong>{item.display_name}</strong>
            <button type="button" onClick={() => openResumes(item)}>查看简历</button>
          </div>
          <p>{item.reason}</p>
          {item.skills.length > 0 && <details>
            <summary>相关个人能力（{item.skills.length}）</summary>
            <ul>{item.skills.map((skill, index) => <li key={index}><b>{skill.name}</b>：{skill.description}</li>)}</ul>
          </details>}
        </article>)}</div>}
    </section>}
    {viewer && <div className="job-overlay talent-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setViewer(null) }}>
      <section className="talent-resume-dialog" role="dialog" aria-modal="true" aria-labelledby="talent-resume-title">
        <button type="button" className="job-close" onClick={() => setViewer(null)} aria-label="关闭简历预览">×</button>
        <h2 id="talent-resume-title">{viewer.student.display_name} 的简历</h2>
        {viewer.error && <p role="alert">{viewer.error}</p>}
        {viewer.archives === null && !viewer.error && <p className="note" role="status">正在加载简历列表…</p>}
        {viewer.archives?.length === 0 && <p className="note">该学生尚未保存简历。</p>}
        {viewer.archives && viewer.archives.length > 0 && <>
          <div className="talent-resume-tabs" role="group" aria-label="选择简历存档">
            {viewer.archives.map(archive => <button type="button" key={archive.id} aria-pressed={viewer.activeId === archive.id} onClick={() => showArchive(viewer.student, archive.id)}>{archive.name}</button>)}
          </div>
          {viewer.html ? <iframe className="talent-resume-frame" title={`${viewer.student.display_name} 的简历预览`} sandbox="" srcDoc={viewer.html} /> : !viewer.error && <p className="note" role="status">正在加载简历…</p>}
        </>}
      </section>
    </div>}
  </div>
}
