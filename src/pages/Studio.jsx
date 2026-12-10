import React from 'react'
import { useApp } from '../context.js'
import { Badge } from '../ui.jsx'
import ModeSwitch from '../components/ModeSwitch.jsx'
import Step1 from '../components/Step1.jsx'
import PromoStep1 from '../components/PromoStep1.jsx'
import Step2 from '../components/Step2.jsx'
import QuickStart from '../components/QuickStart.jsx'
import PhotoStep1 from '../components/PhotoStep1.jsx'

const STEPS = {
  review: [
    {
      n: 0,
      label: '한 번에 시작',
      short: '0. 한 번에',
      desc: '말투·링크·길이·생성',
    },
    {
      n: 1,
      label: '안내문 · 메모 · 만들기',
      short: '1. 입력',
      desc: '안내문·플레이스·메모·생성',
    },
    {
      n: 2,
      label: '완성본 · 자동 검증 · 썸네일',
      short: '2. 완성본',
      desc: '원고·검수·썸네일',
    },
  ],
  promo: [
    {
      n: 1,
      label: '기본 설정 · 오늘 이야기 · 만들기',
      short: '1. 기본 설정',
      desc: '상호·키워드·메모·생성',
    },
    {
      n: 2,
      label: '완성본 · 자동 검증 · 썸네일',
      short: '2. 완성본',
      desc: '원고·검수·썸네일',
    },
  ],
  photo: [
    {
      n: 1,
      label: '사진 · 소감 · 만들기',
      short: '1. 사진·소감',
      desc: '사진·링크·음성·생성',
    },
    {
      n: 2,
      label: '완성본 · 자동 검증 · 썸네일',
      short: '2. 완성본',
      desc: '원고·검수·썸네일',
    },
  ],
}

export default function Studio() {
  const { campaign, patch, analysis, mode } = useApp()
  if (!campaign) return null
  const promo = mode === 'promo'
  const photo = mode === 'photo'
  const step = [0, 1, 2].includes(Number(campaign.step)) ? Number(campaign.step) : 1
  const steps = promo ? STEPS.promo : photo ? STEPS.photo : STEPS.review
  const current = photo && step === 0 ? 1 : step

  return (
    <div className="space-y-3">
      <ModeSwitch />

      <section className="card p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#191f28]">
              글 스튜디오
              <span className="ml-1.5 align-middle text-[13.5px] font-semibold text-[#8b95a1]">
                {promo ? '가게·학원 홍보' : photo ? '사진 넣고 쓰기' : '체험단 리뷰'}
              </span>
            </h1>
            <p className="hint mt-1">
              {promo
                ? '상호·지역 키워드와 오늘 있었던 일만 넣으면 홍보 글이 바로 나오고, 검수와 3단 썸네일까지 그대로 끝나요.'
                : photo
                ? '사진을 여러 장 올리고 말로 소감만 하면 블로그·영수증·클립·캡션까지 원샷으로 나와요. 올린 순서대로 [사진] 자리를 잡아 드려요.'
                : '안내문만 붙여넣으면 조건과 매장 정보가 채워지고, 만들기 → 완성본 → 자동 검수·썸네일까지 두 단계로 끝나요.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {campaign.sample && <Badge tone="warn">예시 데이터</Badge>}
            <Badge tone={analysis.pct === 100 ? 'ok' : 'brand'}>
              {analysis.done}/{analysis.total} · {analysis.pct}%
            </Badge>
          </div>
        </div>

        <div
          className={`mt-3 grid gap-1.5 sm:gap-2 ${
            steps.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {steps.map((s) => {
            const active = current === s.n
            return (
              <button
                key={s.n}
                type="button"
                onClick={() => patch({ step: s.n })}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
                }`}
                aria-current={active ? 'step' : undefined}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={`flex h-5 w-5 flex-none items-center justify-center rounded-full text-[13px] font-bold ${
                      active ? 'bg-[#3182f6] text-white' : 'bg-[#f2f4f6] text-[#6b7684]'
                    }`}
                  >
                    {s.n}
                  </span>
                  <span
                    className={`truncate text-[13.5px] font-semibold ${active ? 'text-[#1b64da]' : 'text-[#333d4b]'}`}
                  >
                    <span className="sm:hidden">{s.short}</span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </span>
                </span>
                <span className="hint mt-0.5 hidden truncate sm:block">{s.desc}</span>
              </button>
            )
          })}
        </div>
      </section>

      {(step === 1 || step === 0) &&
        (promo ? <PromoStep1 /> : photo ? <PhotoStep1 /> : step === 0 ? <QuickStart /> : <Step1 />)}
      {step === 2 && <Step2 />}
    </div>
  )
}
