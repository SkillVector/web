import { useEffect, useState } from 'react'
import type { Api, Role } from './api'
import { Jobs } from './Jobs'
import { Students } from './Students'
import { Recruiters } from './Recruiters'

export const sections = {
  roles: { label: '岗位需求', lead: '从一份岗位说明开始，标出职责、必需技能，以及能证明你具备这些技能的经历。', fields: ['目标岗位', '岗位说明', '必需技能'] },
  skills: { label: '技能档案', lead: '记录你能独立完成的任务，为每项自评附上项目证据。', fields: ['技能自评', '项目经历', '成果与证据'] },
  resume: { label: '简历', lead: '面向目标岗位，把项目写成可核实的职责和成果。', fields: ['个人简介', '项目职责', '项目成果'] },
  interview: { label: '模拟面试', lead: '先准备目标岗位和一个能说明你如何解决问题的案例。这里是面试准备区，不会启动录音或通话。', fields: ['应聘岗位', '准备回答的问题', '回答提纲'] },
  talent: { label: '人才推荐', lead: '根据岗位要求整理匹配条件，不在本地保存学生的个人资料。', fields: ['岗位名称', '关键能力', '筛选依据'] },
  students: { label: '学生管理' },
  hiring: { label: '企业招聘' },
  recruiters: { label: '招聘者开户' },
} as const
export type Page = keyof typeof sections

export const accessible: Record<Role, readonly Page[]> = {
  student: ['roles', 'skills', 'resume', 'interview'],
  teacher: ['students', 'recruiters', 'roles', 'talent'],
  recruiter: ['hiring'],
}

export function Workspace({ page, api }: { page: Page | null; api: Api }) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [artwork, setArtwork] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!artwork) { setPreview(''); return }
    const url = URL.createObjectURL(artwork)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [artwork])
  if (page === null) return null
  if (page === 'students') return <Students api={api} />
  if (page === 'recruiters') return <Recruiters api={api} />
  if (page === 'hiring') return <Jobs api={api} recruiter />
  const section = sections[page]
  return <>
    <p className="kicker">工作区 / {section.label}</p>
    <h1>{section.label}</h1>
    {page === 'roles' && <Jobs api={api} recruiter={false} />}
    <p className="lead">{section.lead}</p>
    <p className="note">本页笔记 · 切换栏目时保留，刷新后清空。</p>
    {section.fields.map((field, index) => {
      const key = `${page}:${field}`
      return <label className="note-field" key={key}>
        <span className="field-number">0{index + 1}</span> {field}
        <textarea rows={2} value={notes[key] ?? ''} onChange={event => setNotes({ ...notes, [key]: event.target.value })} />
      </label>
    })}
    {page === 'resume' && <section className="attachment">
      <h2>作品预览</h2><p className="note">仅在本机查看，不会上传。</p>
      <label>选择作品图片 <input type="file" accept="image/*" onChange={event => setArtwork(event.target.files?.[0] ?? null)} /></label>
      {artwork && preview && <figure><img src={preview} alt={artwork.name} /><figcaption>{artwork.name}</figcaption></figure>}
    </section>}
  </>
}
