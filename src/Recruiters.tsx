import { useState, type FormEvent } from 'react'
import type { Api } from './api'
import { schoolSuffix } from './schoolEmail'
import './students.css'

type CreatedRecruiter = { display_name: string; email: string; initial_password: string }

export function Recruiters({ api }: { api: Api }) {
  const [created, setCreated] = useState<CreatedRecruiter | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const credentials = created ? `姓名：${created.display_name}\n登录邮箱：${created.email}\n初始密码：${created.initial_password}\n请在首次登录时修改密码。` : ''

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setBusy(true); setError(''); setMessage('')
    try {
      setCreated(await api<CreatedRecruiter>('/teacher/recruiters', {
        method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))),
      }))
      form.reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : '开户失败，请重试。')
    } finally { setBusy(false) }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(credentials)
      setMessage('已复制登录信息，请私下分发给本人。')
    } catch { setMessage('无法访问剪贴板，请手动复制登录信息。') }
  }

  return <div className="students">
    <p className="kicker">工作区 / 教职工</p>
    <h1>招聘者开户</h1>
    <p className="lead">为招聘者创建账号并分发登录信息。教职工账号由超级管理员创建。</p>
    {created ? <section className="student-import">
      <h2>账号已创建</h2>
      <p>初始密码仅本次显示，首次登录须改密。离开页面后无法再次查看。</p>
      <pre className="account-credentials">{credentials}</pre>
      <div className="actions">
        <button className="primary" onClick={copy}>复制登录信息</button>
        <button onClick={() => { setCreated(null); setMessage('') }}>已保存，清除密码</button>
      </div>
      {message && <p role="status">{message}</p>}
    </section> : <form className="student-import" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>姓名<input name="display_name" required maxLength={64} /></label>
        <label>校园邮箱<input name="email" type="email" required placeholder={`recruiter${schoolSuffix}`} /></label>
        <button className="primary">{busy ? '正在创建…' : '创建招聘者账号'}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>
}
