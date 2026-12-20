import { useState, type FormEvent } from 'react'
import { login, type Session } from './api'
import { isSchoolEmail, schoolSuffix } from './schoolEmail'

type Props = {
  notice: string
  onLogin: (session: Session) => void
  onEnd: (reason: string) => void
  onRequestChange: (busy: boolean) => void
}

export function Auth({ notice, onLogin, onEnd, onRequestChange }: Props) {
  const [change, setChange] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState(notice)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = String(fields.get('email')).trim()
    const email = value.includes('@') ? value : value + schoolSuffix
    if (!isSchoolEmail(email)) {
      setInfo(''); setError(`请使用 ${schoolSuffix} 校园邮箱，只需输入邮箱前缀。`)
      return
    }
    fields.set('email', email)
    setBusy(true); setError(''); setInfo('')
    onRequestChange(true)
    try {
      const session = await login(fields, onEnd)
      if (session) onLogin(session)
      else setChange(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试。')
    } finally {
      setBusy(false)
      onRequestChange(false)
    }
  }

  return <form className="auth-form" onSubmit={submit}>
    <h1>{change ? '设置新密码' : '登录智向'}</h1>
    {change && <p className="note">首次登录须更换初始密码。</p>}
    <fieldset disabled={busy}>
      <label>邮箱
        <span className="school-email" data-suffix={schoolSuffix}>
          <input name="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
            required readOnly={change} placeholder=" " aria-label="邮箱" aria-describedby="email-suffix"
            onChange={({ currentTarget: input }) => {
              const address = input.value.trim()
              if (isSchoolEmail(address)) input.value = address.slice(0, -schoolSuffix.length)
            }} />
          <span id="email-suffix">{schoolSuffix}</span>
        </span>
      </label>
      <label hidden={change}>密码<input name="password" type="password" required
        autoComplete="current-password" readOnly={change} /></label>
      {change && <label>新密码<input type="password" name="new_password" required minLength={8} maxLength={128}
        autoComplete="new-password" placeholder="8 至 128 个字符" /></label>}
      {error && <p role="alert">{error}</p>}
      {info && <p role="status">{info}</p>}
      <button className="primary">{busy ? '正在处理…' : change ? '保存并登录' : '登录'}</button>
      {/* There is no self-service signup or password reset. Contact a teacher for a learner or recruiter account. */}
    </fieldset>
  </form>
}
