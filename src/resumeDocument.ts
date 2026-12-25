export type Contact = { name: string; target: string; school: string; education: string; phone: string; email: string; link: string }
export type Experience = { kind: '工作经历' | '实习经历' | '项目经历'; name: string; period: string; details: string }
export type ResumeSkill = { id: string; name: string; description: string }
export type SkillEntry = ResumeSkill & { created_at: string; updated_at: string }
export type Template = 'classic' | 'modern' | 'compact'
export const blankContact: Contact = { name: '', target: '', school: '', education: '', phone: '', email: '', link: '' }
export const educationOptions = ['高中 / 中专', '大专', '本科', '硕士', '博士', '其他']
export const blankExperience = (): Experience => ({ kind: '工作经历', name: '', period: '', details: '' })
export const experienceKinds: Experience['kind'][] = ['工作经历', '实习经历', '项目经历']
export const templates: Template[] = ['classic', 'modern', 'compact']
export type SavedResumeContent = { contact: Contact; experiences: Experience[]; skills: ResumeSkill[]; template: Template; photoUrl: string }

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)
export const withBreaks = (value: string) => escapeHtml(value).replaceAll('\n', '<br>')

export function resumeDocumentHtml({ contact, experiences, skills, photoUrl, template }: { contact: Contact; experiences: Experience[]; skills: ResumeSkill[]; photoUrl: string; template: Template }) {
  const compact = template === 'compact'
  const modern = template === 'modern'
  const headingColor = modern ? '#0f766e' : '#1d4ed8'
  const headingRule = modern ? '#99f6e4' : '#bfdbfe'
  const headerRule = modern ? '#14b8a6' : '#2563eb'
  const contactLines = [contact.phone, contact.email, contact.link].filter(Boolean)
  const education = [contact.school, contact.education].filter(Boolean).join('　|　')
  let firstBlock = true
  const block = (title: string, body: string) => { const titleClass = firstBlock ? 'block-title block-title-first' : 'block-title'; firstBlock = false; return `<div class="block"><div class="${titleClass}">${title}</div>${body}</div>` }
  const skillsBody = skills.length ? block('个人能力', skills.map(skill => `<div class="entry"><div class="entry-title">${escapeHtml(skill.name)}</div><div class="entry-detail">${withBreaks(skill.description)}</div></div>`).join('')) : ''
  const experienceBody = experienceKinds.map(kind => {
    const items = experiences.filter(item => item.kind === kind && (item.name || item.details))
    return items.length ? block(kind, items.map(item => `<div class="entry"><table class="entry-head"><tr><td class="entry-title">${escapeHtml(item.name)}</td><td class="entry-period">${escapeHtml(item.period)}</td></tr></table><div class="entry-detail">${withBreaks(item.details)}</div></div>`).join('')) : ''
  }).join('')
  return `<!doctype html><html lang="zh-CN" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeHtml(contact.name || '简历')}</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]--><style>
@page { size: A4; margin: ${compact ? '13mm 15mm' : '16mm 17mm'}; }
@page WordSection1 { size: 21cm 29.7cm; margin: ${compact ? '13mm 15mm' : '16mm 17mm'}; mso-page-orientation: portrait; }
div.WordSection1 { page: WordSection1; }
body, div.WordSection1 { margin: 0; color: #172033; font-family: Arial; mso-fareast-font-family: "Microsoft YaHei"; font-size: ${compact ? '9pt' : '10.5pt'}; line-height: ${compact ? '132%' : '142%'}; }
table { border-collapse: collapse; width: 100%; }
td { padding: 0; vertical-align: top; }
.header-wrap { margin-bottom: ${compact ? '8.25pt' : '12pt'}; }
table.header td { vertical-align: bottom; padding: 0 0 ${compact ? '6pt' : '9pt'}; border-bottom: 1.5pt solid ${headerRule}; }
td.photo { width: 26mm; padding-left: 9pt; text-align: right; }
td.photo img { width: 26mm; height: 26mm; }
td.contact { text-align: right; color: #475569; font-size: 9pt; padding-left: 12pt; white-space: nowrap; }
td.contact div { margin: 0 0 1.5pt; }
.resume-name { margin: 0 0 3pt; color: #172033; font-size: ${compact ? '21pt' : '25pt'}; line-height: 115%; font-weight: 700; }
.resume-target { margin: 0; color: #2563eb; font-size: 12pt; }
.resume-education { margin: 3pt 0 0; color: #475569; font-size: 9pt; }
.block { margin-bottom: ${compact ? '6.75pt' : '10.5pt'}; }
.block-title { margin: 0 0 6.75pt; padding-top: 3pt; color: ${headingColor}; font-size: 12pt; font-weight: 700; border-top: 0.75pt solid ${headingRule}; }
.block-title-first { border-top: none; padding-top: 0; }
.entry { margin: 0 0 ${compact ? '4.5pt' : '7.5pt'}; }
.entry-title { font-weight: 700; }
.entry-period { text-align: right; color: #64748b; font-size: 9pt; white-space: nowrap; padding-left: 9pt; }
.entry-detail { margin: 3pt 0 0; }
</style></head><body><div class="WordSection1">
<div class="header-wrap"><table class="header"><tr>
<td><div class="resume-name">${escapeHtml(contact.name || '姓名')}</div><div class="resume-target">${escapeHtml(contact.target || '个人简历')}</div>${education ? `<div class="resume-education">${escapeHtml(education)}</div>` : ''}</td>
<td class="contact">${contactLines.map(line => `<div>${escapeHtml(line)}</div>`).join('')}</td>
${photoUrl ? `<td class="photo"><img src="${escapeHtml(photoUrl)}" alt="个人头像" width="98" height="98"></td>` : ''}
</tr></table></div>
${skillsBody}${experienceBody}
</div></body></html>`
}


export function parseSavedResume(content: string): SavedResumeContent | null {
  try {
    const data = JSON.parse(content) as Partial<SavedResumeContent>
    const contact = data.contact && typeof data.contact === 'object' ? data.contact as Record<string, unknown> : null
    if (!contact || Object.keys(blankContact).some(key => typeof contact[key] !== 'string')) return null
    const experiences = Array.isArray(data.experiences) ? data.experiences.filter((item): item is Experience =>
      !!item && typeof item === 'object' && experienceKinds.includes(item.kind) && typeof item.name === 'string' && typeof item.period === 'string' && typeof item.details === 'string') : []
    const skills = Array.isArray(data.skills) ? data.skills.filter((item): item is ResumeSkill =>
      !!item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.description === 'string') : []
    return {
      contact: contact as Contact,
      experiences,
      skills,
      template: templates.includes(data.template as Template) ? data.template as Template : 'classic',
      photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
    }
  } catch { return null }
}
