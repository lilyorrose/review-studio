import React, { useMemo, useState } from 'react'
import { useApp } from '../context.js'
import {
  analyzePains,
  buildPainSection,
  applyPainSection,
  removePainSection,
  samplePains,
  painSummary,
} from '../lib/painPoints.js'
import { Badge, Bar, Icon } from '../ui.jsx'

// 아쉬운 리뷰 TOP 5 → 안심·홍보 포인트
// 붙여넣은 리뷰는 유형·건수만 세고, 글에는 이 카드가 만든 내 문장만 들어간다.
export default function PainCard() {
  const { campaign, patch, showToast, copy } = useApp()
  const promo = campaign.promo || {}
  const text = String(promo.painReviews || '')
  const [open, setOpen] = useState(false)

  const report = useMemo(() => analyzePains(text, campaign), [text, campaign])
  const top = report.items[0]
  const applied = Boolean(promo.painOn) && report.items.length > 0

  const setText = (value) => patch((c) => ({ promo: { ...c.promo, painReviews: value, painOn: value ? c.promo.painOn : false } }))

  const apply = () => {
    if (!report.items.length) {
      showToast('붙여넣은 리뷰에서 불만 유형을 찾지 못했어요. 한 줄에 하나씩 붙여넣어 주세요.', 'danger')
      return
    }
    const section = buildPainSection(report, { max: 3 })
    const hasBody = String(campaign.draft?.body || '').trim().length > 0
    patch((c) => {
      const next = { promo: { ...c.promo, painOn: true } }
      if (String(c.draft?.body || '').trim()) {
        next.draft = { ...c.draft, body: applyPainSection(c.draft.body, section) }
      }
      return next
    })
    setOpen(true)
    showToast(
      hasBody
        ? '글 첫머리에 안심 문단을 넣었어요. 다시 뽑아도 유지돼요.'
        : '글을 뽑으면 첫머리에 안심 문단이 함께 들어가요.'
    )
  }

  const undo = () => {
    patch((c) => {
      const next = { promo: { ...c.promo, painOn: false } }
      if (String(c.draft?.body || '').trim()) {
        next.draft = { ...c.draft, body: removePainSection(c.draft.body) }
      }
      return next
    })
    showToast('안심 문단을 뺐어요.')
  }

  const copySection = () => {
    const section = buildPainSection(report, { max: 3 })
    if (!section) {
      showToast('먼저 리뷰를 붙여넣어 주세요.', 'danger')
      return
    }
    copy(section, '안심 문단을 복사했어요. 네이버 글쓰기에서 붙여넣으면 돼요.')
  }

  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
            아쉬운 리뷰 TOP 5 → 안심 포인트
            <Badge tone="gray">선택</Badge>
            {applied && <Badge tone="ok">초안에 반영됨</Badge>}
          </h2>
          <p className="hint mt-1">
            다른 가게·우리 가게의 <b className="font-semibold text-[#6b7684]">낮은 별점·아쉬운 리뷰</b>를 붙여넣으면
            불만 유형 TOP 5와 비율을 세고, 그 1위를 글 첫머리에서 먼저 답하는 안심 문장으로 바꿔요.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-line btn-sm"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? '접기' : report.items.length ? `${report.total}건 분석 · ${painSummary(report)}` : '열기'}
          <Icon name="chevron" className={`h-4 w-4 transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="mt-3">
          <textarea
            className="input min-h-[130px] resize-y text-[15px] leading-relaxed"
            placeholder={'리뷰를 한 줄에 하나씩 붙여넣어 주세요.\n예) 주차할 곳이 없어서 한참 돌았어요.\n예) 웨이팅이 길어서 40분 기다렸어요.'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => setText(samplePains(campaign))}
            >
              <Icon name="clipboard" className="h-4 w-4" />
              예시 붙여넣기
            </button>
            {text && (
              <button type="button" className="btn btn-line btn-xs" onClick={() => setText('')}>
                비우기
              </button>
            )}
            <span className="hint">
              {report.total
                ? `${report.counted}건 분류${report.unmatched ? ` · ${report.unmatched}건 기타` : ''}${
                    report.removedSensitive ? ` · 닉네임·연락처 ${report.removedSensitive}개 제외` : ''
                  }`
                : '붙여넣으면 바로 아래에 TOP 5가 나와요'}
            </span>
          </div>

          {report.items.length > 0 && (
            <>
              <ol className="mt-3 space-y-2">
                {report.items.map((item, i) => (
                  <li key={item.id} className="rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#e8f3ff] text-[12.5px] font-bold text-[#1b64da]">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold text-[#333d4b]">
                        <span className="mr-1" aria-hidden="true">
                          {item.emoji}
                        </span>
                        {item.label}
                      </span>
                      <span className="flex-none text-[13px] font-semibold text-[#6b7684]">
                        {item.count}건 · {item.pct}%
                      </span>
                    </div>
                    <Bar value={item.pct} tone={i === 0 ? 'brand' : 'gray'} className="mt-1.5" />
                    {i === 0 && (
                      <>
                        <p className="mt-2 text-[13.5px] leading-relaxed text-[#8b95a1]">
                          손님의 걱정 · {item.before}
                        </p>
                        <p className="mt-1 rounded-lg bg-white px-2.5 py-2 text-[14px] leading-relaxed text-[#333d4b]">
                          <b className="font-semibold text-[#2f855a]">먼저 답할 문장</b> · {item.after}
                        </p>
                      </>
                    )}
                  </li>
                ))}
              </ol>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button type="button" className="btn btn-primary btn-sm" onClick={apply}>
                  <Icon name="spark" className="h-4 w-4" />
                  ✨ 홍보 초안에 반영
                </button>
                <button type="button" className="btn btn-line btn-sm" onClick={copySection}>
                  <Icon name="copy" className="h-3.5 w-3.5" />
                  안심 문단 복사
                </button>
                {applied && (
                  <button type="button" className="btn btn-line btn-xs" onClick={undo}>
                    빼기
                  </button>
                )}
              </div>
              <p className="hint mt-1.5">
                반영하면 글 첫머리(첫 소제목 앞)에 문단이 들어가요. 남의 리뷰 원문·닉네임은 글에 넣지 않고,
                유형에 맞춘 제 문장만 써요. 확인 안 된 값은 [확인 필요]로 나가요.
              </p>
            </>
          )}

          {text && !report.items.length && (
            <p className="mt-3 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8f6623]">
              아쉬운 점을 찾지 못했어요. 리뷰를 한 줄에 하나씩, '주차·대기·가격·응대·청결' 같은 말이 들어가게
              붙여넣어 주세요.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
