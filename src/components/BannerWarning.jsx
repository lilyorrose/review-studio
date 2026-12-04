import React from 'react'
import { Badge, Icon } from '../ui.jsx'

const STEPS = [
  '폰 네이버 블로그 앱에서 글쓰기 화면을 연다.',
  "디너의여왕 배너 안내의 '코드복사'를 누른다.",
  "글쓰기 화면의 '링크' 기능에 그 주소를 붙여넣는다. 배너가 이미지로 들어온다.",
]

// 디너의여왕 '배너 미등록' 실수 방지 — 사진 업로드·글자 링크로 넣으면 자동 검수에서 막힌다.
export default function BannerWarning({ campaign, issues = [], compact = false }) {
  const cond = campaign?.conditions || {}
  const needed = cond.needBanner === true || cond.platform === '디너의여왕'
  const hasProblems = (issues || []).length > 0
  if (!needed && !hasProblems) return null

  return (
    <section className="card overflow-hidden border-[#f0c9c4]">
      <div className="flex items-center justify-between gap-2 border-b border-[#f7e2df] bg-[#fdf1ef] px-3.5 py-2.5">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#b9473f]">
          <Icon name="alert" className="h-4 w-4" />
          {compact ? '디너의여왕 배너 — 사진·글자 링크로 넣으면 등록이 막혀요' : '디너의여왕 배너 등록 방법 (배너 미등록 방지)'}
        </h3>
        <Badge tone="danger">자동 검수</Badge>
      </div>

      <div className="space-y-3 px-3.5 py-3">
        <p className="text-[14px] leading-[1.7] text-[#8a3c34]">
          디너의여왕은 배너를 <b className="font-semibold">자동 검수</b>해요. 배너 이미지 파일을 사진으로
          업로드하거나, 배너 주소를 일반 글자 링크로 붙이면 <b className="font-semibold">‘배너 미등록’</b>으로
          리뷰 등록이 막혀요.
        </p>

        <ol className="space-y-1.5">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-2 text-[14px] leading-[1.65] text-[#333d4b]">
              <span className="mt-[1px] flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#fbe4e1] text-[12.5px] font-bold text-[#b9473f]">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="grid gap-1.5 sm:grid-cols-2">
          <div className="rounded-lg bg-[#fdf6f5] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">
            <b className="font-semibold">이렇게 하면 안 돼요</b>
            <span className="mt-0.5 block">배너 이미지 파일 업로드 · 배너 주소를 글자로 붙여넣기</span>
          </div>
          <div className="rounded-lg bg-[#f1f7f3] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#2f855a]">
            <b className="font-semibold">이렇게 해요</b>
            <span className="mt-0.5 block">‘코드복사’ 주소 → 앱의 ‘링크’ 기능에 붙여넣기</span>
          </div>
        </div>

        {hasProblems && (
          <div className="rounded-lg border border-[#f0c9c4] bg-white px-2.5 py-2">
            <p className="text-[13.5px] font-semibold text-[#b9473f]">지금 원고에서 찾은 것</p>
            <ul className="mt-1 space-y-1">
              {issues.map((issue, i) => (
                <li key={`${issue.type}-${i}`} className="text-[13.5px] leading-relaxed text-[#8a3c34]">
                  · {issue.reason}
                  {issue.line ? <span className="mt-0.5 block break-words opacity-70">“{issue.line}”</span> : null}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8f6623]">
          <b className="font-semibold">발행 후 24시간 안에 본문을 크게 고치지 마세요.</b> 노출과 검수에 불리해요.
          배너·사진·지도를 먼저 다 넣고 한 번에 발행하는 게 안전해요.
        </p>
      </div>
    </section>
  )
}
