import { useEffect, useState, type FormEvent } from 'react'
import type { Api } from './api'
import './skill-entries.css'

type Entry = { id: string; name: string; description: string; created_at: string; updated_at: string }
type Draft = { name: string; description: string }
const empty: Draft = { name: '', description: '' }

export function SkillEntries({ api }: { api: Api }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [draft, setDraft] = useState<Draft>(empty)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    try { setEntries(await api<Entry[]>('/me/skill-entries')) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '加载词条失败。') }
  }
  useEffect(() => { void load() }, [api])
  function startEdit(entry: Entry) {
    setDraft({ name: entry.name, description: entry.description }); setEditing(entry.id); setError(''); setNotice('')
  }
  function reset() { setDraft(empty); setEditing(null) }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const entry = await api<Entry>(editing ? `/me/skill-entries/${encodeURIComponent(editing)}` : '/me/skill-entries', {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(draft),
      })
      setEntries(old => editing ? old.map(item => item.id === entry.id ? entry : item) : [entry, ...old])
      setNotice(editing ? '词条已更新。' : '词条已加入自我评价词条库。'); reset()
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存词条失败。') }
    finally { setBusy(false) }
  }


  return <section className="skill-entries">
    <h2>{editing ? '编辑能力词条' : '创建能力词条'}</h2>
    <p className="note">每个词条记录一项技能。描述中写明掌握程度、实际做法、项目例子与可验证成果。</p>
    <form onSubmit={save}>
      <label>词条名称<input required maxLength={120} value={draft.name} placeholder="例如：Python 数据处理" onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
      <label>自我评价描述<textarea required maxLength={5000} rows={6} value={draft.description} placeholder="描述你能独立完成什么、使用过哪些方法，以及项目中的实际成果。" onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
      <div className="actions"><button className="primary" disabled={busy}>{busy ? '保存中…' : editing ? '保存修改' : '加入词条库'}</button>{editing && <button type="button" disabled={busy} onClick={reset}>取消编辑</button>}</div>
    </form>
    {error && <p role="alert" className="notice">{error}</p>}{notice && <p role="status" className="note">{notice}</p>}
    <div className="skill-entry-list"><h2>我的能力词条</h2>{entries.length ? entries.map(entry => <article key={entry.id}>
      <div className="skill-entry-heading"><h3>{entry.name}</h3><button onClick={() => startEdit(entry)}>编辑</button></div>
      <p>{entry.description}</p>
    </article>) : <p className="note">还没有词条，使用上方表单创建，或在 AI 对话中请助手协助撰写后粘贴编辑。</p>}</div>
  </section>
}
