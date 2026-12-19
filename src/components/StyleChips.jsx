import React from 'react'
import { useApp } from '../context.js'
import { VOICE_STYLES, DEFAULT_VOICE, voiceStyle } from '../lib/voiceStyle.js'
import { LENGTH_PRESETS } from '../lib/length.js'
import { HEADING_COUNT_OPTIONS, headingCountOption } from '../lib/headings.js'

/**
 * 원터치 칩 선택 UI — 말투 · 글 길이 · 소제목 개수
 *  · 드롭다운·숨은 설정 대신 한눈에 보이고 바로 누르는 칩 버튼
 *  · rows 로 필요한 줄만 고른다 (['voice'], ['length','headings'] 등)
 *  · lengthMode="promo" 이면 글 길이 칩이 홍보 글 목표 글자 수(minChars)를 바꿔요.
 */
export default function StyleChips({
  rows = ['voice', 'length', 'headings'],
  lengthMode = 'length',
  className = '',
}) {
  const { campaign, patch } = useApp()
  const tone = campaign?.tone || {}
  const voiceId = tone.voice || DEFAULT_VOICE
  const lengthId = campaign?.length || 'normal'
  const minChars = Number(campaign?.conditions?.minChars) || 0
  const promoLengthId =
    minChars === 1000 ? 'short' : minChars === 1500 ? 'normal' : minChars === 2000 ? 'long' : ''
  const activeLength = lengthMode === 'promo' ? promoLengthId : lengthId
  const headingOpt = headingCountOption(campaign?.headingCount ?? 'auto')

  const pickVoice = (id) => patch((c) => ({ tone: { ...(c.tone || {}), voice: id } }))
  const pickLength = (l) =>
    patch((c) =>
      lengthMode === 'promo'
        ? { length: l.id, conditions: { ...c.conditions, minChars: l.chars } }
        : { length: l.id }
    )
  const pickHeading = (o) => patch({ headingCount: o.id })

  return (
    <div className={`space-y-3 ${className}`} data-testid="style-chips">
      {rows.includes('voice') && (
        <div data-testid="voice-chips">
          <p className="label">말투</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {VOICE_STYLES.map((s) => {
              const active = voiceId === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  data-testid={`voice-chip-${s.id}`}
                  aria-pressed={active}
                  title={s.desc}
                  onClick={() => pickVoice(s.id)}
                  className="pick-chip"
                >
                  {s.label}
                </button>
              )
            })}
          </div>
          <p className="hint mt-1.5">{voiceStyle(voiceId).desc}</p>
        </div>
      )}

      {rows.includes('length') && (
        <div data-testid="length-chips">
          <p className="label">{lengthMode === 'promo' ? '목표 글자 수' : '글 길이'}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {LENGTH_PRESETS.map((l) => {
              const active = activeLength === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  data-testid={`length-chip-${l.id}`}
                  aria-pressed={active}
                  title={l.desc}
                  onClick={() => pickLength(l)}
                  className="pick-chip"
                >
                  {l.chipLabel}
                </button>
              )
            })}
          </div>
          <p className="hint mt-1.5">
            글을 뽑을 때의 작성 목표예요. 체험단 통과 기준은 안내문의 최소 글자 수예요.
          </p>
        </div>
      )}

      {rows.includes('headings') && (
        <div data-testid="heading-chips">
          <p className="label">소제목 개수</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {HEADING_COUNT_OPTIONS.map((o) => {
              const active = headingOpt.id === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  data-testid={`heading-chip-${o.id}`}
                  aria-pressed={active}
                  onClick={() => pickHeading(o)}
                  className="pick-chip"
                >
                  {o.label}
                </button>
              )
            })}
          </div>
          <p className="hint mt-1.5">
            {headingOpt.value
              ? `소제목을 ${headingOpt.value}개로 맞춰요. 남는 내용은 소제목 표시만 빼고 앞 내용에 이어 붙여요.`
              : '자동 — 글 길이에 맞춰 필요한 만큼 소제목을 써요.'}
          </p>
        </div>
      )}
    </div>
  )
}
