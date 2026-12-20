import { useEffect, useState, type FormEvent } from 'react'
import readExcelFile, { type Row } from 'read-excel-file'
import type { Api } from './api'
import { isSchoolEmail, schoolSuffix } from './schoolEmail'
import './students.css'

type Identity = { display_name: string; student_no: string; email: string }
type ImportRow = Identity & { row: number }
type Student = Identity & { id: string; disabled: boolean; must_change_password: boolean }
type CreatedStudent = Student & { initial_password: string }

const path = '/teacher/students'
const batchLimit = 100

async function readStudents(file: File) {
  if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
    throw new Error('请选择不超过 2 MB 的 .xlsx 文件。')
  }
  let sheet: Row[]
  try {
    sheet = await readExcelFile(file)
  } catch {
    throw new Error('无法读取 Excel，请检查文件是否损坏或加密。')
  }
  const headers = sheet[0]?.map(value => String(value ?? '').trim()) ?? []
  const [name, number, email] = ['姓名', '学号', '邮箱'].map(label => {
    const index = headers.indexOf(label)
    if (index < 0 || index !== headers.lastIndexOf(label)) {
      throw new Error(`第 1 行：请确保表头中有且仅有一列「${label}」。`)
    }
    return index
  })
  const students: ImportRow[] = []
  for (let i = 1; i < sheet.length; i++) {
    const cells = sheet[i]
    if (cells.every(value => value == null || value === '')) continue
    if (students.length === batchLimit) throw new Error(`每批最多 ${batchLimit} 人，请拆分文件。`)
    const row = i + 1
    const displayName = cells[name]
    const address = cells[email]
    const studentNo = cells[number]
    if (typeof displayName !== 'string' || !displayName.trim() || displayName.length > 64) {
      throw new Error(`第 ${row} 行：姓名须为 1 至 64 个字符。`)
    }
    const numeric = typeof studentNo === 'number' && Number.isInteger(studentNo) && studentNo >= 0 && studentNo < 1e15
    if (!numeric && (typeof studentNo !== 'string' || !studentNo.trim() || studentNo.length > 32)) {
      throw new Error(`第 ${row} 行：学号须为 1 至 32 个字符，长学号请使用文本格式。`)
    }
    if (typeof address !== 'string' || !isSchoolEmail(address.trim())) {
      throw new Error(`第 ${row} 行：请填写完整的 ${schoolSuffix} 校园邮箱。`)
    }
    students.push({ row, display_name: displayName.trim(), student_no: String(studentNo).trim(), email: address.trim() })
  }
  if (!students.length) throw new Error('表头下没有学生数据。')
  return students
}

function identity(student: Identity) {
  return <div className="student-identity">
    <strong>{student.display_name}</strong> <span>{student.student_no}</span>
    <p className="note">{student.email}</p>
  </div>
}

function credentials(student: CreatedStudent) {
  return `姓名：${student.display_name}（学号：${student.student_no}）\n登录邮箱：${student.email}\n初始密码：${student.initial_password}\n请在首次登录时修改密码。`
}

function ImportResult({ students, onClose }: { students: CreatedStudent[]; onClose: () => void }) {
  const [message, setMessage] = useState('')
  async function copy(student?: CreatedStudent) {
    try {
      await navigator.clipboard.writeText(student ? credentials(student) : students.map(credentials).join('\n\n'))
      setMessage(student ? `已复制 ${student.display_name} 的登录信息。` : '已复制全部登录信息，请分别发送给本人。')
    } catch {
      setMessage('无法访问剪贴板，请手动选中下方登录信息复制。')
    }
  }

  return <section className="student-import">
    <h2>已注册 {students.length} 名学生</h2>
    <p>初始密码仅本次显示，离开页面后无法再次查看。请分别发给本人，首次登录时须改密。</p>
    <div className="actions">
      <button className="primary" onClick={() => copy()}>复制全部登录信息</button>
      <button onClick={onClose}>已保存，清除密码</button>
    </div>
    <p role="status" className="note">{message}</p>
    <ul className="student-batch">
      {students.map(student => <li key={student.id}>
        <div className="student-login">
          {identity(student)}
          <code>{student.initial_password}</code>
        </div>
        <button onClick={() => copy(student)} aria-label={`复制 ${student.display_name} 的登录信息`}>复制</button>
      </li>)}
    </ul>
  </section>
}

function StudentCreate({ api, onCreated }: { api: Api; onCreated: () => void }) {
  const [created, setCreated] = useState<CreatedStudent[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setBusy(true); setError('')
    try {
      const student = Object.fromEntries(new FormData(form))
      setCreated(await api<CreatedStudent[]>(`${path}/import`, {
        method: 'POST', body: JSON.stringify({ students: [{ ...student, row: 1 }] }),
      }))
      form.reset()
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : '开户失败，请重试。')
    } finally { setBusy(false) }
  }
  if (created.length) return <ImportResult students={created} onClose={() => setCreated([])} />
  return <section className="student-import">
    <h2>单独创建学生账号</h2>
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>姓名<input name="display_name" required maxLength={64} /></label>
        <label>学号<input name="student_no" required maxLength={32} /></label>
        <label>校园邮箱<input name="email" type="email" required placeholder={`student${schoolSuffix}`} /></label>
        <button className="primary">{busy ? '正在创建…' : '创建学生账号'}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  </section>
}

function StudentImport({ api, onCreated }: { api: Api; onCreated: () => void }) {
  const [preview, setPreview] = useState<ImportRow[]>([])
  const [created, setCreated] = useState<CreatedStudent[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function select(file: File) {
    setBusy('正在读取表格…')
    setPreview([])
    setError('')
    try {
      setPreview(await readStudents(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取表格失败。')
    } finally {
      setBusy('')
    }
  }

  async function register() {
    setBusy('正在批量注册，请勿离开本页…')
    setError('')
    try {
      const result = await api<CreatedStudent[]>(`${path}/import`, {
        method: 'POST',
        body: JSON.stringify({ students: preview }),
      })
      setCreated(result)
      setPreview([])
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败，请刷新名单后重试。')
    } finally {
      setBusy('')
    }
  }

  if (created.length) return <ImportResult students={created} onClose={() => setCreated([])} />
  return <section className="student-import">
    <h2>Excel 批量注册</h2>
    <p>首张工作表第一行须包含「姓名」「学号」「邮箱」。邮箱请填写完整的 {schoolSuffix} 地址，学号列请设为文本以保留开头的 0。</p>
    <p className="note">仅提交以上三列，每次最多 {batchLimit} 人。若有错误，整批不注册。</p>
    <label>选择 Excel 文件（.xlsx，2 MB 以内）
      <input type="file" accept=".xlsx" disabled={Boolean(busy)} onChange={event => {
        const file = event.currentTarget.files?.[0]
        if (file) void select(file)
        event.currentTarget.value = ''
      }} />
    </label>
    {preview.length > 0 && <>
      <ul className="student-batch" aria-label="注册预览">
        {preview.map(student => <li key={student.row}>
          <span className="note">第 {student.row} 行</span>{identity(student)}
        </li>)}
      </ul>
      <div className="actions">
        <button className="primary" disabled={Boolean(busy)} onClick={register}>确认注册 {preview.length} 人</button>
        <button disabled={Boolean(busy)} onClick={() => { setPreview([]); setError('') }}>取消</button>
      </div>
    </>}
    {busy && <p role="status" className="note">{busy}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}

function StudentList({ api }: { api: Api }) {
  const [students, setStudents] = useState<Student[]>([])
  const [search, setSearch] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)
    setError('')
    api<Student[]>(path, { signal }).then(data => {
      if (!signal.aborted) setStudents(data)
    }).catch(err => {
      if (!signal.aborted) setError(err instanceof Error ? err.message : '加载学生名单失败。')
    }).finally(() => {
      if (!signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [api, refresh])

  async function toggle(student: Student) {
    if (!student.disabled && !window.confirm(`停用 ${student.display_name}（${student.student_no}）的账号？该学生将立即退出登录。`)) return
    setUpdating(student.id)
    setError('')
    try {
      const { disabled } = await api<{ disabled: boolean }>(`${path}/${student.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ disabled: !student.disabled }),
      })
      setStudents(prev => prev.map(item => item.id === student.id ? { ...item, disabled } : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : '账号状态更新失败。')
    } finally {
      setUpdating('')
    }
  }

  const query = search.trim().toLowerCase()
  const matches = query ? students.filter(student =>
    [student.display_name, student.student_no, student.email].some(value => value.toLowerCase().includes(query)),
  ) : students
  const busy = loading || Boolean(updating)
  return <section aria-busy={busy}>
    <div className="student-list-header">
      <h2>我的学生 <span className="note">{query ? `${matches.length} / ` : ''}{students.length} 人</span></h2>
      <button disabled={busy} onClick={() => setRefresh(n => n + 1)}>刷新名单</button>
    </div>
    <input type="search" aria-label="搜索学生" placeholder="搜索姓名、学号或邮箱" maxLength={254}
      value={search} onChange={event => setSearch(event.target.value)} />
    {error && <p role="alert">{error}</p>}
    {loading && <p className="note" role="status">正在加载名单…</p>}
    {!loading && !error && !matches.length && <p className="note">{query ? '没有匹配的学生。' : '尚未导入学生。'}</p>}
    <ul>
      {matches.map(student => <li key={student.id}>
        {identity(student)}
        <span className="note">{student.disabled ? '已停用' : student.must_change_password ? '待首次改密' : '已启用'}</span>
        <button disabled={busy} onClick={() => toggle(student)}>
          {updating === student.id ? '处理中…' : student.disabled ? '启用' : '停用'}
        </button>
      </li>)}
    </ul>
  </section>
}

export function Students({ api }: { api: Api }) {
  const [batch, setBatch] = useState(0)
  return <div className="students">
    <p className="kicker">工作区 / 教职工</p>
    <h1>学生管理</h1>
    <p className="lead">为学生创建账号，管理你名下的学生名单和登录权限。</p>
    <StudentCreate api={api} onCreated={() => setBatch(n => n + 1)} />
    <StudentImport api={api} onCreated={() => setBatch(n => n + 1)} />
    <StudentList key={batch} api={api} />
  </div>
}
