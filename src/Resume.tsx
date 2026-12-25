import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type PointerEvent } from 'react'
import type { Api } from './api'
import './resume.css'
type Contact = { name: string; target: string; school: string; education: string; phone: string; email: string; link: string }
type Experience = { kind: '工作经历' | '实习经历' | '项目经历'; name: string; period: string; details: string }
type SkillEntry = { id: string; name: string; description: string; created_at: string; updated_at: string }
type Template = 'classic' | 'modern' | 'compact'
const blankContact: Contact = { name: '', target: '', school: '', education: '', phone: '', email: '', link: '' }
const educationOptions = ['高中 / 中专', '大专', '本科', '硕士', '博士', '其他']
const blankExperience = (): Experience => ({ kind: '工作经历', name: '', period: '', details: '' })
const experienceKinds: Experience['kind'][] = ['工作经历', '实习经历', '项目经历']

function SelectField({ label, value, options, placeholder, onChange }: { label: string; value: string; options: readonly string[]; placeholder?: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(Math.max(0, options.indexOf(value)))
  const trigger = useRef<HTMLButtonElement>(null)
  function choose(index: number) {
    onChange(options[index])
    setActive(index)
    setOpen(false)
    trigger.current?.focus()
  }
  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { setOpen(true); setActive(Math.max(0, options.indexOf(value))); return }
      setActive(index => (index + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setActive(event.key === 'Home' ? 0 : options.length - 1)
      setOpen(true)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault()
      choose(active)
    }
  }
  const listId = `resume-select-${label.replaceAll(' ', '-')}`
  return <div className="resume-select-field" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <span className="resume-select-label">{label}</span>
    <button ref={trigger} type="button" className="resume-select-trigger" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open ? `${listId}-option-${active}` : undefined} onClick={() => setOpen(current => !current)} onKeyDown={onKeyDown}>
      <span className={value ? '' : 'resume-select-placeholder'}>{value || placeholder}</span><span className="resume-select-chevron" aria-hidden="true" />
    </button>
    {open && <div id={listId} className="resume-select-menu" role="listbox" aria-label={label}>{options.map((option, index) => <button id={`${listId}-option-${index}`} key={option} type="button" role="option" aria-selected={value === option} className={index === active ? 'is-active' : ''} onMouseEnter={() => setActive(index)} onClick={() => choose(index)}>{option}</button>)}</div>}
  </div>
}

type PageItem =
  | { type: 'skill'; skill: SkillEntry; weight: number }
  | { type: 'experience'; kind: Experience['kind']; experience: Experience; weight: number }

function pagesFor(experiences: Experience[], skills: SkillEntry[]) {
  const items: PageItem[] = [
    ...skills.map(skill => ({ type: 'skill' as const, skill, weight: skill.name.length + skill.description.length + 90 })),
    ...experienceKinds.flatMap(kind => experiences
      .filter(item => item.kind === kind && (item.name || item.details))
      .map(experience => ({ type: 'experience' as const, kind, experience, weight: experience.name.length + experience.details.length + 100 }))),
  ]
  const pages: PageItem[][] = [[]]
  let weight = 0
  for (const item of items) {
    if (weight >= 2600 && pages[pages.length - 1].length) { pages.push([]); weight = 0 }
    pages[pages.length - 1].push(item)
    weight += item.weight
  }
  return pages
}

type StoredResume = { contact: Contact; experiences: Experience[]; selectedSkills: string[]; template: Template; photoUrl: string }
const templates: Template[] = ['classic', 'modern', 'compact']

function loadResume(userId: string): StoredResume | null {
  try {
    const raw = localStorage.getItem(`resume-builder:${userId}`)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<StoredResume>
    const contact = data.contact && typeof data.contact === 'object' ? data.contact as Record<string, unknown> : null
    if (!contact || Object.keys(blankContact).some(key => typeof contact[key] !== 'string')) return null
    const experiences = Array.isArray(data.experiences) ? data.experiences.filter((item): item is Experience =>
      !!item && typeof item === 'object' && experienceKinds.includes(item.kind) && typeof item.name === 'string' && typeof item.period === 'string' && typeof item.details === 'string') : []
    return {
      contact: contact as Contact,
      experiences: experiences.length ? experiences : [blankExperience()],
      selectedSkills: Array.isArray(data.selectedSkills) ? data.selectedSkills.filter((id): id is string => typeof id === 'string') : [],
      template: templates.includes(data.template as Template) ? data.template as Template : 'classic',
      photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
    }
  } catch { return null }
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)
const withBreaks = (value: string) => escapeHtml(value).replaceAll('\n', '<br>')

function resumeDocumentHtml({ contact, experiences, skills, photoUrl, template }: { contact: Contact; experiences: Experience[]; skills: SkillEntry[]; photoUrl: string; template: Template }) {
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

function downloadWord(html: string, fileName: string) {
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${fileName}.doc`
  anchor.click()
  URL.revokeObjectURL(url)
}

function printResume(html: string) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  if (!doc) { frame.remove(); return }
  frame.onload = () => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
  }
  frame.contentWindow?.addEventListener('afterprint', () => frame.remove(), { once: true })
  setTimeout(() => frame.remove(), 60000)
  doc.open(); doc.write(html); doc.close()
}

export function Resume({ api, userId }: { api: Api; userId: string }) {
  const storageKey = `resume-builder:${userId}`
  const [stored] = useState(() => loadResume(userId))
  const [contact, setContact] = useState(stored?.contact ?? blankContact)
  const [experiences, setExperiences] = useState<Experience[]>(stored?.experiences ?? [blankExperience()])
  const [skills, setSkills] = useState<SkillEntry[]>([])
  const [selectedSkills, setSelectedSkills] = useState<string[]>(stored?.selectedSkills ?? [])
  const [template, setTemplate] = useState<Template>(stored?.template ?? 'classic')
  const [notice, setNotice] = useState('')
  const [photoUrl, setPhotoUrl] = useState(stored?.photoUrl ?? '')
  const [cropUrl, setCropUrl] = useState('')
  const [cropPosition, setCropPosition] = useState({ x: 50, y: 50 })
  const [cropScale, setCropScale] = useState(0.75)
  const cropStage = useRef<HTMLDivElement>(null)
  const cropDrag = useRef<{ pointerId: number; x: number; y: number; startX: number; startY: number; startScale: number; mode: 'move' | 'resize' } | null>(null)
  const [cropDimensions, setCropDimensions] = useState({ width: 1, height: 1 })
  const photoInput = useRef<HTMLInputElement>(null)
  const previewPages = useRef<HTMLDivElement>(null)
  const previewPage = useRef<HTMLElement>(null)
  const [previewScale, setPreviewScale] = useState(1)
  useEffect(() => {
    const container = previewPages.current
    const page = previewPage.current
    if (!container || !page) return
    // Measure the unscaled A4 width so container changes only affect magnification.
    const pageWidth = Number.parseFloat(getComputedStyle(page).width)
    const observer = new ResizeObserver(([entry]) => {
      setPreviewScale(Math.min(1, entry.contentRect.width / pageWidth))
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let active = true
    void api<SkillEntry[]>('/me/skill-entries').then(entries => { if (active) setSkills(entries) }).catch(() => { if (active) setNotice('能力词条暂时无法加载。') })
    return () => { active = false }
  }, [api])
  useEffect(() => () => { if (cropUrl) URL.revokeObjectURL(cropUrl) }, [cropUrl])
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ contact, experiences, selectedSkills, template, photoUrl }))
    } catch { /* storage blocked or full: keep editing in memory */ }
  }, [storageKey, contact, experiences, selectedSkills, template, photoUrl])
  function updateExperience(index: number, patch: Partial<Experience>) {
    setExperiences(old => old.map((item, i) => i === index ? { ...item, ...patch } : item))
  }
  function reset(event: FormEvent) { event.preventDefault(); setNotice('简历内容已就绪；模板预览会随表单即时更新。') }
  const selectedSkillEntries = skills.filter(skill => selectedSkills.includes(skill.id))
  const pages = pagesFor(experiences, selectedSkillEntries)
  function exportWord() {
    const html = resumeDocumentHtml({ contact, experiences, skills: selectedSkillEntries, photoUrl, template })
    downloadWord(html, `${(contact.name.trim() || '简历').replace(/[\\/:*?"<>|]/g, '_')}-简历`)
  }
  function exportPdf() {
    printResume(resumeDocumentHtml({ contact, experiences, skills: selectedSkillEntries, photoUrl, template }))
  }
  return <section className="resume-builder">
    <form className="resume-form" onSubmit={reset}>
      <fieldset><legend>个人信息</legend>
        <label>姓名<input required value={contact.name} onChange={e => setContact({ ...contact, name: e.target.value })} /></label>
        <label>求职意向<input value={contact.target} placeholder="目标岗位" onChange={e => setContact({ ...contact, target: e.target.value })} /></label>
        <label>手机号<input type="tel" autoComplete="tel" value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} /></label>
        <label>邮箱<input type="email" autoComplete="email" value={contact.email} placeholder="name@example.com" onChange={e => setContact({ ...contact, email: e.target.value })} /></label>
        <label>个人主页<input type="url" autoComplete="url" value={contact.link} placeholder="https://…" onChange={e => setContact({ ...contact, link: e.target.value })} /></label>
        <label>毕业院校<input value={contact.school} onChange={e => setContact({ ...contact, school: e.target.value })} /></label>
        <SelectField label="学历" value={contact.education} options={educationOptions} placeholder="请选择学历" onChange={education => setContact({ ...contact, education })} />
        <div className="resume-photo-upload">
          <button type="button" onClick={() => photoInput.current?.click()}>上传头像</button>
          <input ref={photoInput} type="file" accept="image/*" aria-label="选择头像图片" onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0]
            if (file) { setCropPosition({ x: 50, y: 50 }); setCropScale(0.75); setCropDimensions({ width: 1, height: 1 }); setCropUrl(URL.createObjectURL(file)) }
            event.target.value = ''
          }} />
        </div>
      </fieldset>
      {cropUrl && <div className="resume-crop-overlay" role="dialog" aria-modal="true" aria-labelledby="resume-crop-title">
        <div className="resume-crop-dialog">
          <h2 id="resume-crop-title">裁切头像</h2>
          <p>拖动正方形选框选择头像范围；确认后如需再次调整，请重新上传图片。</p>
          <div className="resume-crop-stage" ref={cropStage} style={{ aspectRatio: `${cropDimensions.width} / ${cropDimensions.height}` }}>
            <img className="resume-crop-image" src={cropUrl} alt="头像裁切取景" draggable={false} onLoad={event => setCropDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
            <div className="resume-crop-selection" style={{ width: `${Math.min(1, cropDimensions.height / cropDimensions.width) * cropScale * 100}%`, height: `${Math.min(1, cropDimensions.width / cropDimensions.height) * cropScale * 100}%`, left: `${cropPosition.x * Math.max(0, 1 - Math.min(1, cropDimensions.height / cropDimensions.width) * cropScale)}%`, top: `${cropPosition.y * Math.max(0, 1 - Math.min(1, cropDimensions.width / cropDimensions.height) * cropScale)}%` }} onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
              cropDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, startX: cropPosition.x, startY: cropPosition.y, startScale: cropScale, mode: 'move' }
              event.currentTarget.setPointerCapture(event.pointerId)
              event.preventDefault()
            }} onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
              const drag = cropDrag.current
              const stage = cropStage.current
              if (!drag || drag.mode !== 'move' || drag.pointerId !== event.pointerId || !stage) return
              const rect = stage.getBoundingClientRect()
              const cropWidth = Math.min(rect.width, rect.height * cropDimensions.width / cropDimensions.height) * cropScale
              const cropHeight = Math.min(rect.height, rect.width * cropDimensions.height / cropDimensions.width) * cropScale
              const maxX = rect.width - cropWidth
              const maxY = rect.height - cropHeight
              setCropPosition({ x: maxX ? Math.min(100, Math.max(0, drag.startX + (event.clientX - drag.x) / maxX * 100)) : 0, y: maxY ? Math.min(100, Math.max(0, drag.startY + (event.clientY - drag.y) / maxY * 100)) : 0 })
            }} onPointerUp={() => { cropDrag.current = null }} onPointerCancel={() => { cropDrag.current = null }} aria-label="拖动裁切选框">
              <span className="resume-crop-resize" role="slider" aria-label="调整裁切选框尺寸" aria-valuemin={20} aria-valuemax={100} aria-valuenow={Math.round(cropScale * 100)} onPointerDown={(event: PointerEvent<HTMLSpanElement>) => {
                event.stopPropagation()
                cropDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, startX: cropPosition.x, startY: cropPosition.y, startScale: cropScale, mode: 'resize' }
                event.currentTarget.setPointerCapture(event.pointerId)
              }} onPointerMove={(event: PointerEvent<HTMLSpanElement>) => {
                const drag = cropDrag.current
                const stage = cropStage.current
                if (!drag || drag.mode !== 'resize' || drag.pointerId !== event.pointerId || !stage) return
                const rect = stage.getBoundingClientRect()
                const baseSide = Math.min(rect.width, rect.height)
                setCropScale(Math.min(1, Math.max(0.2, drag.startScale + ((event.clientX - drag.x) + (event.clientY - drag.y)) / (2 * baseSide))))
              }} onPointerUp={() => { cropDrag.current = null }} onPointerCancel={() => { cropDrag.current = null }} />
            </div>
          </div>
          <div className="resume-crop-actions">
            <button type="button" onClick={() => setCropUrl('')}>取消</button>
            <button type="button" className="primary" onClick={() => {
              const image = new Image()
              image.onload = () => {
                const sourceWidth = image.naturalWidth
                const sourceHeight = image.naturalHeight
                const side = Math.min(sourceWidth, sourceHeight)
                const sx = (sourceWidth - side) * cropPosition.x / 100
                const sy = (sourceHeight - side) * cropPosition.y / 100
                const canvas = document.createElement('canvas')
                canvas.width = 512; canvas.height = 512
                const context = canvas.getContext('2d')
                if (!context) return
                context.drawImage(image, sx, sy, side, side, 0, 0, 512, 512)
                setPhotoUrl(canvas.toDataURL('image/jpeg', 0.9))
                setCropUrl('')
              }
              image.src = cropUrl
            }}>确认裁切</button>
          </div>
        </div>
      </div>}
      <fieldset><legend>个人能力</legend>
        {skills.length ? <div className="resume-skill-options">{skills.map(skill => <label key={skill.id}>
          <input type="checkbox" role="switch" className="resume-skill-toggle" checked={selectedSkills.includes(skill.id)} aria-checked={selectedSkills.includes(skill.id)} onChange={event => setSelectedSkills(old => event.target.checked ? [...old, skill.id] : old.filter(id => id !== skill.id))} aria-label={`选择能力：${skill.name}`} />
          <span><b>{skill.name}</b><small>{skill.description}</small></span>
        </label>)}</div> : <p className="note">请先在“自我评价”栏目创建能力词条。</p>}
      </fieldset>
      <div className="resume-section-heading"><h2>工作 / 实习 / 项目经历</h2><button type="button" onClick={() => setExperiences(old => [...old, blankExperience()])}>添加经历</button></div>
      {experiences.map((item, index) => <details className="experience-form" key={index} open={index === experiences.length - 1}>
        <summary>{item.name.trim() || `经历 ${index + 1}`}<span>{item.kind}</span></summary>
        <div className="experience-fields">
          <SelectField label="经历类型" value={item.kind} options={experienceKinds} onChange={kind => updateExperience(index, { kind: kind as Experience['kind'] })} />
          <label>公司名称 / 项目名称<input required value={item.name} onChange={e => updateExperience(index, { name: e.target.value })} /></label>
          <label>起止时间<input required placeholder="2024.06 — 2024.09" value={item.period} onChange={e => updateExperience(index, { period: e.target.value })} /></label>
          <label>详细内容<textarea required rows={4} value={item.details} onChange={e => updateExperience(index, { details: e.target.value })} placeholder="职责、使用的方法与可验证成果" /></label>
          {experiences.length > 1 && <button type="button" onClick={() => setExperiences(old => old.filter((_, i) => i !== index))}>删除经历</button>}
        </div>
      </details>)}
      <button className="primary" type="submit">更新简历预览</button>{notice && <p role="status" className="note">{notice}</p>}
    </form>
    <div className="resume-preview-wrap"><div className="resume-toolbar"><div className="resume-template-picker" role="group" aria-label="简历模板">
      <span>模板</span><button type="button" aria-pressed={template === 'classic'} onClick={() => setTemplate('classic')}>经典</button><button type="button" aria-pressed={template === 'modern'} onClick={() => setTemplate('modern')}>现代</button><button type="button" aria-pressed={template === 'compact'} onClick={() => setTemplate('compact')}>简洁</button>
    </div><div className="resume-export"><button type="button" onClick={exportWord}>导出 Word</button><button type="button" onClick={exportPdf}>导出 PDF</button></div></div>
    <div ref={previewPages} className={`resume-pages template-${template}`} style={{ '--resume-preview-scale': previewScale } as React.CSSProperties} aria-label="简历预览">
      {pages.map((page, pageIndex) => <div className="resume-page-frame" key={pageIndex}><article ref={pageIndex === 0 ? previewPage : undefined} className="resume-preview">
        {pageIndex === 0 && <header><div className="resume-header-info"><div><h1>{contact.name || '姓名'}</h1><h2>{contact.target || '个人简历'}</h2>{(contact.school || contact.education) && <p className="resume-education">{[contact.school, contact.education].filter(Boolean).join('　|　')}</p>}</div><div className="resume-contact">{(contact.phone || contact.email || contact.link ? [contact.phone, contact.email, contact.link].filter(Boolean) : ['手机号', '邮箱', '个人主页']).map((line, index) => <p key={index}>{line}</p>)}</div></div>{photoUrl && <img className="resume-photo" src={photoUrl} alt="个人头像" />}</header>}
        {page.some(item => item.type === 'skill') && <section className="resume-block"><h3>个人能力</h3>{page.filter(item => item.type === 'skill').map(item => item.type === 'skill' && <div className="resume-skill" key={item.skill.id}><b>{item.skill.name}</b><p>{item.skill.description}</p></div>)}</section>}
        {experienceKinds.map(kind => {
          const entries = page.filter(item => item.type === 'experience' && item.kind === kind)
          return entries.length > 0 && <section className="resume-block" key={kind}><h3>{kind}</h3>{entries.map((item, index) => item.type === 'experience' && <section className="resume-experience" key={`${item.experience.name}-${index}`}><div className="resume-entry-title"><b>{item.experience.name}</b><time>{item.experience.period}</time></div><p>{item.experience.details}</p></section>)}</section>
        })}
        {pageIndex === 0 && !page.length && <p className="resume-empty">选择能力词条并填写经历，简历内容会显示在这里。</p>}
        {pages.length > 1 && <footer>{pageIndex + 1} / {pages.length}</footer>}
      </article></div>)}
    </div></div>
  </section>
}
