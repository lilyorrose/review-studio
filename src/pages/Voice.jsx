import React, { useState } from 'react'
import { useApp } from '../context.js'
import { AI_PHRASES } from '../lib/checks.js'
import { INDUSTRIES, industryPhotoTemplate } from '../lib/templates.js'
import { Badge, Field, Icon, Seg, Toggle } from '../ui.jsx'

export default function Voice() {
  const { state, setSetting, setVoice, campaign, patch, showToast } = useApp()
  const [forbiddenInput, setForbiddenInput] = useState('')
  const [pair, setPair] = useState({ find: '', suggest: '' })
  const [industry, setIndustry] = useState(campaign?.industry || 'food')
  const settings = state.settings
  const template = industryPhotoTemplate(industry)

  const addForbidden = () => {
    const value = forbiddenInput.trim()
    if (!value) return
    if (settings.forbidden.includes(value)) {
      showToast('이미 들어 있어요.')
      return
    }
    setSetting('forbidden', [...settings.forbidden, value])
    setForbiddenInput('')
    showToast('금지어를 추가했어요.')
  }

  const removeForbidden = (word) => {
    setSetting(
      'forbidden',
      settings.forbidden.filter((w) => w !== word)
    )
  }

  const addPair = () => {
    if (!pair.find.trim()) return
    setSetting('customPhrases', [
      ...(settings.customPhrases || []),
      { find: pair.find.trim(), suggest: pair.suggest.trim() },
    ])
    setPair({ find: '', suggest: '' })
    showToast('대체 표현을 추가했어요.')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <h1 className="text-[21px] font-bold tracking-tight text-[#191f28]">내 말투·템플릿</h1>
          <p className="hint mt-1">
            한 번 정해 두면 모든 프롬프트와 검수에 그대로 들어가요. 글마다 다시 말하지 않아도 됩니다.
          </p>
        </div>
        <Badge tone="brand">
          프롬프트에 자동 반영
        </Badge>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
        <div className="space-y-3">
          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">내 말투 참고 글</h2>
              <span className="hint">{(state.voice.samples || '').length.toLocaleString()}자</span>
            </div>
            <p className="hint mt-1">
              지난 글 2~3편을 붙여넣어 두세요. 프롬프트에 "이 말투를 참고하되 내용은 가져오지 말 것"으로
              들어갑니다. 길면 앞 4,000자만 써요.
            </p>
            <textarea
              className="input mt-3 min-h-[200px] resize-y text-[15px] leading-relaxed"
              placeholder="예전에 쓴 체험단 글을 그대로 붙여넣기"
              value={state.voice.samples}
              onChange={(e) => setVoice('samples', e.target.value)}
            />
            <p className="hint mt-2">
              개인적인 내용(가족 이름·연락처)은 넣지 마세요. 여기 쓴 글은 내 작업공간에 함께 저장돼 다른 기기에서도 보입니다.
            </p>
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">금지어</h2>
              <Badge tone="gray">{settings.forbidden.length}개</Badge>
            </div>
            <p className="hint mt-1">
              본문·제목·해시태그에서 찾아 빨갛게 표시해요. 검수 레일에서 바로 지울 수 있습니다.
            </p>
            <div className="mt-3 flex gap-1.5">
              <input
                className="input"
                placeholder="예: 최저가, 보장, 1위"
                value={forbiddenInput}
                onChange={(e) => setForbiddenInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addForbidden()}
              />
              <button type="button" className="btn btn-soft flex-none" onClick={addForbidden}>
                <Icon name="plus" className="h-4 w-4" />
                추가
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {settings.forbidden.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => removeForbidden(word)}
                  className="chip chip-danger hover:opacity-80"
                  title="눌러서 지우기"
                >
                  {word}
                  <Icon name="x" className="h-3 w-3" />
                </button>
              ))}
              {settings.forbidden.length === 0 && <span className="hint">등록된 금지어가 없어요.</span>}
            </div>
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">AI 상투구 대체어</h2>
              <Badge tone="gray">기본 {(AI_PHRASES.length + (settings.customPhrases?.length || 0))}쌍</Badge>
            </div>
            <p className="hint mt-1">
              찾으면 한 번에 바꿀 수 있는 대체 표현이에요. 자주 쓰는 표현이 있으면 직접 추가하세요.
            </p>

            <div className="mt-3 grid gap-1.5 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className="input input-sm"
                placeholder="찾을 표현 (예: 정말 최고)"
                value={pair.find}
                onChange={(e) => setPair({ ...pair, find: e.target.value })}
              />
              <input
                className="input input-sm"
                placeholder="바꿀 표현 (예: 좋았어요)"
                value={pair.suggest}
                onChange={(e) => setPair({ ...pair, suggest: e.target.value })}
              />
              <button type="button" className="btn btn-soft btn-sm" onClick={addPair}>
                추가
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {AI_PHRASES.map((p) => (
                <span key={p.find} className="chip">
                  {p.find} <span className="text-[#b0b8c1]">→</span> {p.suggest}
                </span>
              ))}
            </div>
            {settings.customPhrases?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {settings.customPhrases.map((p, i) => (
                  <button
                    key={`${p.find}-${i}`}
                    type="button"
                    className="chip chip-brand hover:opacity-80"
                    title="눌러서 지우기"
                    onClick={() =>
                      setSetting(
                        'customPhrases',
                        settings.customPhrases.filter((_, idx) => idx !== i)
                      )
                    }
                  >
                    {p.find} <span className="opacity-60">→</span> {p.suggest || '지우기'}
                    <Icon name="x" className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">업종별 사진 {template.length}컷 템플릿</h2>
            <p className="hint mt-1">
              프롬프트에 이 순서가 들어가고, 본문의 [사진] 자리도 이 순서로 잡아 줍니다.
            </p>
            <div className="mt-3">
              <Seg
                options={INDUSTRIES.map((i) => ({ value: i.id, label: i.label }))}
                value={industry}
                onChange={setIndustry}
              />
            </div>
            <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {template.map((shot, i) => (
                <li key={shot} className="flex items-center gap-2 rounded-lg bg-[#f9fafb] px-2.5 py-1.5">
                  <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-white text-[12.5px] font-bold text-[#6b7684]">
                    {i + 1}
                  </span>
                  <span className="text-[13.5px] text-[#333d4b]">{shot}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
          <section className="card p-4">
            <h2 className="text-[16px] font-bold text-[#191f28]">지금 캠페인 문체</h2>
            <p className="hint mt-1">
              {campaign?.name}에만 적용돼요. 새 캠페인은 짧은 줄형 · 존댓말로 시작합니다.
            </p>
            <div className="mt-3">
              <p className="label">줄바꿈</p>
              <Seg
                size="sm"
                options={[
                  { value: 'short', label: '짧은 줄형' },
                  { value: 'sentence', label: '문장형' },
                ]}
                value={campaign?.tone?.lineMode || 'short'}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, lineMode: v } }))}
              />
            </div>
            <div className="mt-3">
              <p className="label">말투</p>
              <Seg
                size="sm"
                options={[
                  { value: 'polite', label: '존댓말 구어체' },
                  { value: 'plain', label: '담백한 구어체' },
                ]}
                value={campaign?.tone?.speech || 'polite'}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, speech: v } }))}
              />
            </div>
            <div className="mt-3 border-t border-[#f2f4f6] pt-3">
              <Toggle
                checked={campaign?.tone?.soften ?? true}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, soften: v } }))}
                label="단정 표현 완화"
                hint="검수에서 단정 표현도 찾아요."
              />
            </div>
          </section>

          <section className="card bg-[#f9fafb] p-4">
            <p className="text-[14px] font-bold text-[#191f28]">기억해 두면 좋아요</p>
            <ul className="mt-2 space-y-1.5">
              {[
                '금지어는 캠페인마다 따로 두지 않고 한 번만 관리해요.',
                'AI 리뷰 금지 캠페인은 결과를 그대로 쓰지 말고 본인 말투로 다듬어요.',
                '해시태그는 한 글자도 바꾸지 않아요.',
              ].map((t) => (
                <li key={t} className="flex gap-1.5 text-[13.5px] leading-relaxed text-[#6b7684]">
                  <span className="mt-[6px] h-1 w-1 flex-none rounded-full bg-[#b0b8c1]" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
