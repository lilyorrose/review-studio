import React, { useState } from 'react'
import { useApp } from '../context.js'
import { stripMarkers } from '../lib/checks.js'
import { toSentenceLines, toShortLines } from '../lib/shortline.js'
import { Badge, Icon, Seg } from '../ui.jsx'
import BlogPreview from './BlogPreview.jsx'
import ReviewRail from './ReviewRail.jsx'
import ThumbnailMaker from './ThumbnailMaker.jsx'

const VIEWS = [
  { value: 'editor', label: '원고' },
  { value: 'pc', label: '블로그 PC' },
  { value: 'mobile', label: '모바일' },
]

export default function Step3() {
  const { campaign, analysis, patch, copy, showToast, saveVersion } = useApp()
  const [view, setView] = useState('editor')
  const [undoBody, setUndoBody] = useState(null)
  const [thumbOpen, setThumbOpen] = useState(false)
  const draft = campaign.draft

  const convert = (fn, message) => {
    const { text, changed } = fn(draft.body)
    if (!changed) {
      showToast('이미 그 형태로 되어 있어요.')
      return
    }
    setUndoBody(draft.body)
    patch((c) => ({ draft: { ...c.draft, body: text } }))
    showToast(message)
  }

  const aiCount = analysis.aiHits.length + analysis.forbiddenHits.length + analysis.certaintyHits.length

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        <section className="card overflow-hidden">
          <button
            type="button"
            onClick={() => setThumbOpen((v) => !v)}
            aria-expanded={thumbOpen}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-[15px] font-bold text-[#191f28]">포항 맛집 3단 썸네일</span>
                <Badge tone="brand">ph_theflower 형식</Badge>
              </span>
              <span className="hint mt-0.5 block">
                사진 1장 + 주황 라벨·매장명·한 줄 후킹 → 1080×1080 JPG
              </span>
            </span>
            <span className="flex flex-none items-center gap-1.5">
              <span className="hidden text-[11.5px] font-semibold text-[#3182f6] sm:inline">
                {thumbOpen ? '접기' : '썸네일 만들기'}
              </span>
              <Icon
                name="chevronDown"
                className={`h-4 w-4 text-[#8b95a1] transition-transform ${thumbOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>
          {thumbOpen && (
            <div className="border-t border-[#e5e8eb]">
              <ThumbnailMaker />
            </div>
          )}
        </section>

        <section className="card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Seg options={VIEWS} value={view} onChange={setView} />
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="btn btn-line btn-xs"
                onClick={() => convert(toShortLines, '모바일 짧은 줄형으로 바꿨어요.')}
              >
                <Icon name="refresh" className="h-3.5 w-3.5" />
                짧은 줄로
              </button>
              <button
                type="button"
                className="btn btn-line btn-xs"
                onClick={() => convert(toSentenceLines, '문장형으로 바꿨어요.')}
              >
                문장형으로
              </button>
              <button
                type="button"
                className="btn btn-soft btn-xs"
                onClick={() =>
                  showToast(
                    aiCount
                      ? `AI 티 나는 표현 ${aiCount}종을 찾았어요. 오른쪽 검수 레일에서 바로 바꿀 수 있어요.`
                      : '걸리는 것이 없어요. AI 상투구·금지어를 찾지 못했어요.'
                  )
                }
              >
                <Icon name="target" className="h-3.5 w-3.5" />
                AI 상투구 찾기
              </button>
              {undoBody !== null && (
                <button
                  type="button"
                  className="btn btn-line btn-xs"
                  onClick={() => {
                    patch((c) => ({ draft: { ...c.draft, body: undoBody } }))
                    setUndoBody(null)
                    showToast('바꾸기 전으로 되돌렸어요.')
                  }}
                >
                  되돌리기
                </button>
              )}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#f2f4f6] pt-2">
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => copy(draft.title, '제목을 복사했어요.')}
            >
              제목 복사
            </button>
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => copy(stripMarkers(draft.body), '본문을 복사했어요. 사진 자리 표시는 남겨 두었어요.')}
            >
              본문 복사
            </button>
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => copy(draft.hashtags, '해시태그를 복사했어요.')}
            >
              해시태그 복사
            </button>
            <span className="mx-1 hidden h-3 w-px bg-[#e5e8eb] sm:block" />
            <button type="button" className="btn btn-line btn-xs" onClick={saveVersion}>
              <Icon name="archive" className="h-3.5 w-3.5" />
              보관함에 저장
            </button>
            <button
              type="button"
              className="btn btn-line btn-xs"
              onClick={() =>
                patch({ status: campaign.status === '게시 완료' ? '검수 중' : '게시 완료' })
              }
            >
              <Icon name={campaign.status === '게시 완료' ? 'refresh' : 'check'} className="h-3.5 w-3.5" />
              {campaign.status === '게시 완료' ? '게시 완료 취소' : '게시 완료로 표시'}
            </button>
            <span className="ml-auto flex items-center gap-1.5 text-[11px] text-[#8b95a1]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2f855a]" />
              자동 저장됨
            </span>
          </div>
        </section>

        {view === 'editor' && (
          <section className="card overflow-hidden">
            <div className="border-b border-[#e5e8eb] px-4 py-3">
              <textarea
                rows={2}
                className="w-full resize-none bg-transparent text-[17px] font-bold leading-snug text-[#191f28] outline-none placeholder:text-[#b0b8c1] sm:text-[18px]"
                value={draft.title}
                placeholder="제목을 입력하세요"
                onChange={(e) => patch((c) => ({ draft: { ...c.draft, title: e.target.value } }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault()
                }}
              />
              {draft.titleCandidates?.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {draft.titleCandidates.map((t, i) => (
                    <button
                      key={`${t}-${i}`}
                      type="button"
                      className="chip hover:bg-[#e8f3ff]"
                      onClick={() =>
                        patch((c) => ({ draft: { ...c.draft, title: t } }))
                      }
                      title="이 제목으로 바꾸기"
                    >
                      후보 {i + 1}. {t.length > 26 ? `${t.slice(0, 26)}…` : t}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <textarea
              className="input thin-scroll min-h-[520px] resize-y rounded-none border-0 px-4 py-4 text-[14px] leading-[1.9] focus:shadow-none"
              value={draft.body}
              placeholder={'## 소제목 (필수 키워드)\n본문…\n[사진] 사진 설명\n[지도] 네이버 지도'}
              onChange={(e) => patch((c) => ({ draft: { ...c.draft, body: e.target.value } }))}
            />

            <div className="border-t border-[#e5e8eb] px-4 py-3">
              <label className="mb-1 block text-[11.5px] font-semibold text-[#6b7684]">해시태그</label>
              <input
                className="input input-sm"
                value={draft.hashtags}
                placeholder="#포항맛집 #포항데이트"
                onChange={(e) => patch((c) => ({ draft: { ...c.draft, hashtags: e.target.value } }))}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#f2f4f6] bg-[#fbfcfd] px-4 py-2.5">
              <Badge tone="gray">본문 {analysis.chars.noSpace.toLocaleString()}자</Badge>
              <Badge tone="gray">사진 자리 {analysis.counts.photos}</Badge>
              <Badge tone="gray">소제목 {analysis.counts.headings}</Badge>
              <span className="hint ml-auto">
                소제목은 <b className="font-semibold">## </b>로 표시해요. 복사할 때는 빠집니다.
              </span>
            </div>
          </section>
        )}

        {view === 'pc' && <BlogPreview campaign={campaign} mode="pc" />}
        {view === 'mobile' && <BlogPreview campaign={campaign} mode="mobile" />}
      </div>

      <aside className="lg:sticky lg:top-[92px] lg:max-h-[calc(100vh-108px)] lg:self-start lg:overflow-y-auto lg:pr-0.5 thin-scroll">
        <ReviewRail campaign={campaign} analysis={analysis} />
        <p className="hint mt-3 px-1">
          이 검수는 브라우저에서 글자만 보고 판정해요. 사진 장수·지도·공개 범위는 올리기 전에 직접
          확인해 주세요.
        </p>
      </aside>
    </div>
  )
}
