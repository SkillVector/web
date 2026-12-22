import { useState, type FormEvent } from 'react'
import './resume.css'
type Contact = { phone: string; email: string; link: string }
type Experience = { kind: '工作经历' | '实习经历' | '项目经历'; name: string; period: string; details: string }
type Template = 'classic' | 'modern' | 'compact'
const blankContact: Contact = { phone: '', email: '', link: '' }
const blankExperience = (): Experience => ({ kind: '工作经历', name: '', period: '', details: '' })


export function Resume() {
  const [contact, setContact] = useState(blankContact)
  const [experiences, setExperiences] = useState<Experience[]>([blankExperience()])
  const [template, setTemplate] = useState<Template>('classic')
  const [notice, setNotice] = useState('')
  function updateExperience(index: number, patch: Partial<Experience>) {
    setExperiences(old => old.map((item, i) => i === index ? { ...item, ...patch } : item))
  }
  function reset(event: FormEvent) { event.preventDefault(); setNotice('简历内容已就绪；模板预览会随表单即时更新。') }
  return <section className="resume-builder">
    <form className="resume-form" onSubmit={reset}>
      <fieldset><legend>联系方式</legend>
        <label>手机号<input type="tel" autoComplete="tel" value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} /></label>
        <label>邮箱<input type="email" autoComplete="email" value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} /></label>
        <label>自定义链接<input type="url" placeholder="作品集、个人主页或社交主页" value={contact.link} onChange={e => setContact({ ...contact, link: e.target.value })} /></label>
      </fieldset>
      <div className="resume-section-heading"><h2>工作 / 实习 / 项目经历</h2><button type="button" onClick={() => setExperiences(old => [...old, blankExperience()])}>添加经历</button></div>
      {experiences.map((item, index) => <fieldset className="experience-form" key={index}><legend>经历 {index + 1}</legend>
        <label>经历类型<select value={item.kind} onChange={e => updateExperience(index, { kind: e.target.value as Experience['kind'] })}><option>工作经历</option><option>实习经历</option><option>项目经历</option></select></label>
        <label>公司名称 / 项目名称<input required value={item.name} onChange={e => updateExperience(index, { name: e.target.value })} /></label>
        <label>起止时间<input required placeholder="2024.06 — 2024.09" value={item.period} onChange={e => updateExperience(index, { period: e.target.value })} /></label>
        <label>详细内容<textarea required rows={4} value={item.details} onChange={e => updateExperience(index, { details: e.target.value })} placeholder="职责、使用的方法与可验证成果" /></label>
        {experiences.length > 1 && <button type="button" onClick={() => setExperiences(old => old.filter((_, i) => i !== index))}>删除经历</button>}
      </fieldset>)}
      <button className="primary" type="submit">更新简历预览</button>{notice && <p role="status" className="note">{notice}</p>}
    </form>
    <div className="resume-preview-wrap"><div className="resume-template-picker" role="group" aria-label="简历模板">
      <span>模板</span><button type="button" aria-pressed={template === 'classic'} onClick={() => setTemplate('classic')}>经典</button><button type="button" aria-pressed={template === 'modern'} onClick={() => setTemplate('modern')}>现代</button><button type="button" aria-pressed={template === 'compact'} onClick={() => setTemplate('compact')}>简洁</button>
    </div>
    <article className={`resume-preview template-${template}`} aria-label="简历预览">
      <header><h2>个人简历</h2><p>{[contact.phone, contact.email, contact.link].filter(Boolean).join('　|　') || '联系方式'}</p></header>
      <h3>经历</h3>{experiences.filter(item => item.name || item.details).map((item, index) => <section key={index}><div className="resume-entry-title"><b>{item.name || '名称'}</b><time>{item.period || '起止时间'}</time></div><small>{item.kind}</small><p>{item.details || '详细内容'}</p></section>)}
      {!experiences.some(item => item.name || item.details) && <p className="note">填写经历后在此预览。</p>}
    </article></div>
  </section>
}
