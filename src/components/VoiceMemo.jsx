import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import {
  UNSUPPORTED_NOTICE,
  appendDictation,
  getRecognitionCtor,
  speechErrorMessage,
} from '../lib/speech.js'

/**
 * 내 방문 메모용 음성 입력 훅.
 * 확정(isFinal)된 말만 campaign.memo 뒤에 이어 붙이고, 중간 결과는 화면에 미리 보여 준다.
 */
export function useMemoDictation({ onStop } = {}) {
  const { patch } = useApp()
  const [supported] = useState(() => Boolean(getRecognitionCtor()))
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState(null) // { tone: 'warn' | 'danger', text }
  const recRef = useRef(null)
  const wantRef = useRef(false)
  const onStopRef = useRef(onStop)
  onStopRef.current = onStop

  const stop = useCallback(() => {
    const wasListening = wantRef.current
    wantRef.current = false
    setListening(false)
    setInterim('')
    const rec = recRef.current
    if (rec) {
      try {
        rec.stop()
      } catch {}
    }
    // 사용자가 직접 멈췄을 때만 알린다 (오류·자동 종료는 제외).
    if (wasListening && typeof onStopRef.current === 'function') {
      setTimeout(() => onStopRef.current(), 400)
    }
  }, [])

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) {
      setNotice({ tone: 'warn', text: UNSUPPORTED_NOTICE })
      return false
    }

    // 이전 인식기가 남아 있으면 정리하고 새로 시작한다.
    if (recRef.current) {
      try {
        recRef.current.abort()
      } catch {}
      recRef.current = null
    }

    const rec = new Ctor()
    rec.lang = 'ko-KR'
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    recRef.current = rec
    wantRef.current = true
    setNotice(null)
    setInterim('')

    rec.onresult = (event) => {
      let live = ''
      let finals = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const text = result[0]?.transcript || ''
        if (result.isFinal) finals += text
        else live += text
      }
      if (finals.trim()) {
        patch((c) => ({ memo: appendDictation(c.memo, finals) }))
      }
      setInterim(live.trim())
    }

    rec.onerror = (event) => {
      const code = event?.error || ''
      wantRef.current = false
      setListening(false)
      setInterim('')
      const message = speechErrorMessage(code)
      setNotice(message ? { tone: 'danger', text: message } : null)
    }

    rec.onend = () => {
      // 연속 인식이 잠깐 끊기면(무음 구간 등) 듣던 상태를 이어 간다.
      if (wantRef.current) {
        try {
          rec.start()
          return
        } catch {
          wantRef.current = false
        }
      }
      recRef.current = null
      setListening(false)
      setInterim('')
    }

    try {
      rec.start()
      setListening(true)
      return true
    } catch {
      wantRef.current = false
      recRef.current = null
      setListening(false)
      setNotice({
        tone: 'danger',
        text: '마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.',
      })
      return false
    }
  }, [patch])

  const toggle = useCallback(() => {
    if (wantRef.current) stop()
    else start()
  }, [start, stop])

  const dismissNotice = useCallback(() => setNotice(null), [])

  useEffect(
    () => () => {
      wantRef.current = false
      const rec = recRef.current
      recRef.current = null
      if (rec) {
        try {
          rec.abort()
        } catch {}
      }
    },
    []
  )

  return { supported, listening, interim, notice, toggle, dismissNotice }
}

export function MicButton({ dictation, className = '' }) {
  const { listening, toggle } = dictation
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? '음성 입력 멈추기' : '음성으로 방문 메모 말하기'}
      className={`btn btn-sm ${className} ${
        listening
          ? 'border-transparent bg-[#e5484d] text-white hover:bg-[#cf3b40]'
          : 'btn-line'
      }`}
    >
      {listening ? '🔴 듣는 중… 누르면 멈춤' : '🎤 음성으로 말하기'}
    </button>
  )
}

export function DictationStatus({ dictation, className = '' }) {
  const { listening, interim, notice, dismissNotice } = dictation
  return (
    <>
      {listening && (
        <div className={`mt-2 rounded-xl border border-[#f6e3e1] bg-[#fdf6f5] px-3 py-2 ${className}`}>
          <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#b9473f]">
            <span className="h-[6px] w-[6px] animate-pulse rounded-full bg-[#e5484d]" />
            듣고 있어요 · 말이 끝나면 메모에 차곡차곡 붙여요
          </p>
          <p className="mt-1 min-h-[16px] text-[13.5px] leading-relaxed text-[#6b7684]">
            {interim ? (
              <span className="text-[#4e5968]">{interim}</span>
            ) : (
              <span className="text-[#b0b8c1]">이제 편하게 말해 주세요.</span>
            )}
          </p>
        </div>
      )}
      {notice && (
        <div
          className={`mt-2 rounded-xl border px-3 py-2 ${
            notice.tone === 'danger'
              ? 'border-[#f6e3e1] bg-[#fdf6f5]'
              : 'border-[#f3ead5] bg-[#fdf9ef]'
          }`}
        >
          <div className="flex items-start gap-2">
            <p
              className={`flex-1 text-[13.5px] leading-relaxed ${
                notice.tone === 'danger' ? 'text-[#b9473f]' : 'text-[#8f6623]'
              }`}
            >
              {notice.text}
            </p>
            <button
              type="button"
              onClick={dismissNotice}
              className={`flex-none rounded-md px-1 text-[13px] font-semibold ${
                notice.tone === 'danger'
                  ? 'text-[#b9473f]/70 hover:bg-[#f6e3e1]'
                  : 'text-[#8f6623]/70 hover:bg-[#f3ead5]'
              }`}
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * 사진별 소감(note)용 음성 입력 훅.
 * 확정된 말을 onFinal(text)로 넘긴다 — 화면 쪽에서 그 사진의 note에 이어 붙인다.
 * (방문 메모 훅과 같은 규칙: 앞에 쓴 글은 지우지 않고 뒤에 이어 붙인다)
 */
export function useNoteDictation({ onFinal, onStop } = {}) {
  const [supported] = useState(() => Boolean(getRecognitionCtor()))
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState(null)
  const recRef = useRef(null)
  const wantRef = useRef(false)
  const onFinalRef = useRef(onFinal)
  const onStopRef = useRef(onStop)
  onFinalRef.current = onFinal
  onStopRef.current = onStop

  const stop = useCallback(() => {
    const wasListening = wantRef.current
    wantRef.current = false
    setListening(false)
    setInterim('')
    const rec = recRef.current
    if (rec) {
      try {
        rec.stop()
      } catch {}
    }
    if (wasListening && typeof onStopRef.current === 'function') {
      setTimeout(() => onStopRef.current(), 400)
    }
  }, [])

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) {
      setNotice({ tone: 'warn', text: UNSUPPORTED_NOTICE })
      return false
    }
    if (recRef.current) {
      try {
        recRef.current.abort()
      } catch {}
      recRef.current = null
    }
    const rec = new Ctor()
    rec.lang = 'ko-KR'
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    recRef.current = rec
    wantRef.current = true
    setNotice(null)
    setInterim('')

    rec.onresult = (event) => {
      let live = ''
      let finals = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const text = result[0]?.transcript || ''
        if (result.isFinal) finals += text
        else live += text
      }
      if (finals.trim() && typeof onFinalRef.current === 'function') {
        onFinalRef.current(finals.trim())
      }
      setInterim(live.trim())
    }

    rec.onerror = (event) => {
      const code = event?.error || ''
      wantRef.current = false
      setListening(false)
      setInterim('')
      const message = speechErrorMessage(code)
      setNotice(message ? { tone: 'danger', text: message } : null)
    }

    rec.onend = () => {
      if (wantRef.current) {
        try {
          rec.start()
          return
        } catch {
          wantRef.current = false
        }
      }
      recRef.current = null
      setListening(false)
      setInterim('')
    }

    try {
      rec.start()
      setListening(true)
      return true
    } catch {
      wantRef.current = false
      recRef.current = null
      setListening(false)
      setNotice({ tone: 'danger', text: '마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.' })
      return false
    }
  }, [])

  const toggle = useCallback(() => {
    if (wantRef.current) stop()
    else start()
  }, [start, stop])

  const dismissNotice = useCallback(() => setNotice(null), [])

  useEffect(
    () => () => {
      wantRef.current = false
      const rec = recRef.current
      recRef.current = null
      if (rec) {
        try {
          rec.abort()
        } catch {}
      }
    },
    []
  )

  return { supported, listening, interim, notice, toggle, dismissNotice }
}

/** 사진별 소감 입력줄 아래에 붙는 작은 음성 버튼 */
export function NoteMicButton({ dictation, label = '🎤 말하기' }) {
  const { listening, toggle } = dictation
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? '이 사진 소감 말하기 멈추기' : '이 사진 소감 말하기'}
      className={`btn btn-xs flex-none ${
        listening
          ? 'border-transparent bg-[#e5484d] text-white hover:bg-[#cf3b40]'
          : 'btn-soft'
      }`}
    >
      {listening ? '🔴 듣는 중…' : label}
    </button>
  )
}
