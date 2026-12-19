import { useEffect, useRef, useState } from 'react'

type Result = ArrayLike<ArrayLike<{ transcript: string }>>
type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean
  onstart: (() => void) | null; onend: (() => void) | null
  onresult: ((event: { results: Result }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  start(): void; stop(): void; abort(): void
}
declare global {
  interface Window {
    SpeechRecognition?: new () => Recognizer
    webkitSpeechRecognition?: new () => Recognizer
  }
}

export function useDictation(append: (text: string) => void) {
  const current = useRef<Recognizer | null>(null)
  const [state, setState] = useState<'idle' | 'starting' | 'listening' | 'stopping'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')

  function cancel() {
    const session = current.current
    current.current = null // Ignore late results, including onend from a cancelled session.
    session?.abort()
    setState('idle')
  }
  useEffect(() => {
    window.addEventListener('pagehide', cancel)
    return () => { window.removeEventListener('pagehide', cancel); cancel() }
  }, [])
  useEffect(() => {
    if (state !== 'listening') return
    const started = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [state])

  function start() {
    if (current.current) return
    const Api = window.SpeechRecognition ?? window.webkitSpeechRecognition
    if (!Api) { setError('当前浏览器不支持语音听写，请使用键盘输入。'); return }
    setError(''); setSeconds(0)
    try {
      const session = new Api()
      current.current = session
      let transcript = ''
      session.lang = 'zh-CN'; session.continuous = true; session.interimResults = false
      session.onstart = () => { if (current.current === session) setState('listening') }
      session.onresult = ({ results }) => {
        if (current.current === session) transcript = Array.from(results, result => result[0].transcript).join(' ').trim()
      }
      session.onend = () => {
        if (current.current !== session) return
        current.current = null; setState('idle')
        if (transcript) append(transcript)
        else setError('未识别到语音，原草稿已保留。')
      }
      session.onerror = ({ error: reason }) => {
        if (current.current !== session) return
        cancel()
        setError(reason === 'audio-capture' ? '未找到可用麦克风。' : reason.includes('not-allowed') ? '麦克风未获授权，可继续键入内容。' : '语音识别不可用，可继续键入内容。')
      }
      setState('starting'); session.start()
    } catch { cancel(); setError('无法启动听写，请检查麦克风或使用键盘输入。') }
  }
  function stop() {
    if (!current.current) return
    setState('stopping'); current.current.stop() // onend commits final results after stop().
  }
  return { state, seconds, error, start, stop, cancel }
}
