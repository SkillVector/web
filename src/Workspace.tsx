import { Resume } from './Resume'
import { useState } from 'react'
import type { Api, Role } from './api'
import { Jobs } from './Jobs'
import { SkillEntries } from './SkillEntries'
import { Students } from './Students'
import { Recruiters } from './Recruiters'
import { Interview } from './Interview'

export const sections = {
  roles: { label: '就业资讯', lead: '浏览企业发布的岗位信息，点击卡片查看完整职位要求与联系方式。', fields: [] },
  skills: { label: '自我评价', lead: '为每项能力创建词条，并用具体经历和证据完成自我评价。', fields: [] },
  resume: { label: '生成简历', lead: '填写联系方式与经历，选择模板生成简历预览；也可从 AI 助手快速填入草稿。', fields: [] },
  interview: { label: '模拟面试', lead: '先准备目标岗位和一个能说明你如何解决问题的案例。这里是面试准备区，不会启动录音或通话。', fields: ['应聘岗位', '准备回答的问题', '回答提纲'] },
  talent: { label: '人才推荐', lead: '根据岗位要求整理匹配条件，不在本地保存学生的个人资料。', fields: ['岗位名称', '关键能力', '筛选依据'] },
  students: { label: '学生管理' },
  hiring: { label: '企业招聘' },
  recruiters: { label: '招聘者开户' },
} as const
export type Page = keyof typeof sections

export const accessible: Record<Role, readonly Page[]> = {
  student: ['roles', 'skills', 'resume', 'interview'],
  teacher: ['roles', 'students', 'recruiters', 'talent'],
  recruiter: ['roles', 'hiring'],
}

export function Workspace({ page, api, userId }: { page: Page | null; api: Api; userId: string }) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  if (page === null) return null
  if (page === 'skills') return <SkillEntries api={api} />
  if (page === 'resume') return <Resume api={api} userId={userId} />
  if (page === 'interview') return <Interview api={api} userId={userId} />
  if (page === 'students') return <Students api={api} />
  if (page === 'recruiters') return <Recruiters api={api} />
  if (page === 'hiring' || page === 'roles') return <Jobs api={api} recruiter={page === 'hiring'} />
  const section = sections[page]
  return <div className="workspace-notes">
    <p className="note">本页笔记 · 切换栏目时保留，刷新后清空。</p>
    {section.fields.map((field, index) => {
      const key = `${page}:${field}`
      return <label className="note-field" key={key}>
        <span className="field-number">0{index + 1}</span> {field}
        <textarea rows={2} value={notes[key] ?? ''} onChange={event => setNotes({ ...notes, [key]: event.target.value })} />
      </label>
    })}
  </div>
}
