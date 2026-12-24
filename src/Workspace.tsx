import { Resume } from './Resume'
import type { Api, Role } from './api'
import { Jobs } from './Jobs'
import { SkillEntries } from './SkillEntries'
import { Students } from './Students'
import { Recruiters } from './Recruiters'
import { Interview } from './Interview'
import { Talent } from './Talent'

export const sections = {
  roles: { label: '就业资讯', lead: '浏览企业发布的岗位信息，点击卡片查看完整职位要求与联系方式。' },
  skills: { label: '自我评价', lead: '为每项能力创建词条，并用具体经历和证据完成自我评价。' },
  resume: { label: '生成简历', lead: '填写联系方式与经历，选择模板生成简历预览；也可从 AI 助手快速填入草稿。' },
  interview: { label: '模拟面试', lead: '先准备目标岗位和一个能说明你如何解决问题的案例。这里是面试准备区，不会启动录音或通话。' },
  students: { label: '学生管理' },
  hiring: { label: '企业招聘', lead: '选择你发布过的岗位，由 AI 检索学生填写的个人能力并筛选适合的学生，可快捷查看学生保存在本站的简历。' },
  recruiters: { label: '招聘者开户' },
} as const
export type Page = keyof typeof sections

export const accessible: Record<Role, readonly Page[]> = {
  student: ['roles', 'skills', 'resume', 'interview'],
  teacher: ['roles', 'students', 'recruiters'],
  recruiter: ['roles', 'hiring'],
}

export function Workspace({ page, api, userId }: { page: Page | null; api: Api; userId: string }) {
  if (page === null) return null
  if (page === 'skills') return <SkillEntries api={api} />
  if (page === 'resume') return <Resume api={api} userId={userId} />
  if (page === 'interview') return <Interview api={api} userId={userId} />
  if (page === 'students') return <Students api={api} />
  if (page === 'recruiters') return <Recruiters api={api} />
  if (page === 'roles') return <Jobs api={api} />
  if (page === 'hiring') return <Talent api={api} />
  return null
}
