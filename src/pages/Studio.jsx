import React, { useRef } from 'react'
import { useApp } from '../context.js'
import { Badge } from '../ui.jsx'
import ModeSwitch from '../components/ModeSwitch.jsx'
import PixelIcon from '../components/PixelIcon.jsx'
import Step1 from '../components/Step1.jsx'
import PromoStep1 from '../components/PromoStep1.jsx'
import Step2 from '../components/Step2.jsx'
import QuickStart from '../components/QuickStart.jsx'
import PhotoStep1 from '../components/PhotoStep1.jsx'
import { demoFillPatch, nextDemoIndex } from '../lib/demoExamples.js'

const STEPS = {
  review: [
    {
      n: 0,
      label: '한 번에 시작',
      short: '0. 한 번에',
      desc: '말투·링크·길이·생성',
      icon: 'spark',
    },
    {
      n: 1,
      label: '안내문 · 메모 · 만들기',
      short: '1. 입력',
      desc: '안내문·플레이스·메모·생성',
      icon: 'note',
    },
    {
      n: 2,
      label: '원고 검수 · 썸네일',
      short: '2. 검수',
      desc: '원고·검수·썸네일',
      icon: 'check',
    },
  ],
  promo: [
    {
      n: 1,
      label: '기본 설정 · 오늘 이야기 · 만들기',
      short: '1. 기본 설정',
      desc: '상호·키워드·메모·생성',
      icon: 'store',
    },
    {
      n: 2,
      label: '원고 검수 · 썸네일',
      short: '2. 검수',
      desc: '원고·검수·썸네일',
      icon: 'check',
    },
  ],
  photo: [
    {
      n: 1,
      label: '사진 · 소감 · 만들기',
      short: '1. 사진·소감',
      desc: '사진·링크·음성·생성',
      icon: 'camera',
    },
    {
      n: 2,
      label: '원고 검수 · 썸네일',
      short: '2. 검수',
      desc: '원고·검수·썸네일',
      icon: 'check',
    },
  ],
}

export default function Studio() {
  const { campaign, patch, analysis, mode, theme, showToast } = useApp()
  const demoIndex = useRef(-1)
  if (!campaign) return null
  const promo = mode === 'promo'
  const photo = mode === 'photo'
  const review = mode === 'review'
  const step = [0, 1, 2].includes(Number(campaign.step)) ? Number(campaign.step) : 1
  const steps = promo ? STEPS.promo : photo ? STEPS.photo : STEPS.review
  const current = photo && step === 0 ? 1 : step

  // ✨ 예시로 바로 채우기 — 누를 때마다 맛집 → 카페 → 체험 예시를 차례로 채워요.
  // 0단계 입력칸에 바로 채워지고, 빠른 틀 초안까지 바로 보여 시연할 때 한 번에 결과가 나와요.
  const fillExample = () => {
    demoIndex.current = nextDemoIndex(demoIndex.current)
    const fill = demoFillPatch(campaign, demoIndex.current)
    patch(fill.patch)
    showToast(
      `예시 ${fill.index + 1}/${fill.total} · ${fill.label}을 채우고 빠른 초안까지 만들었어요. ⚡ 한 번에 글쓰기를 누르면 AI가 말투로 다듬어요.`
    )
    window.scrollTo({ top: 0 })
  }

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
                : '안내문만 붙여넣으면 조건과 매장 정보가 채워지고, 만들기 → 검수·썸네일까지 두 단계로 끝나요.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {review && (
              <button
                type="button"
                data-testid="demo-fill"
                className="btn btn-soft btn-sm !font-bold !text-[#1b64da]"
                onClick={fillExample}
                title="누를 때마다 맛집·카페·체험 예시로 입력칸을 채우고 빠른 초안까지 만들어요"
              >
                ✨ 예시로 바로 채우기
              </button>
            )}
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
                data-active={active}
                className={`dot-tile rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
                }`}
                aria-current={active ? 'step' : undefined}
              >
                {theme === 'dot' ? (
                  <>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="dot-tile-icon dot-tile-icon-sm">
                        <PixelIcon name={s.icon || 'spark'} className="h-[13px] w-[13px]" />
                      </span>
                      <span className="dot-tile-label min-w-0 truncate">
                        <span className="sm:hidden">{s.short}</span>
                        <span className="hidden sm:inline">{s.label}</span>
                      </span>
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-1">
                      <span className="dot-tile-desc min-w-0 truncate">{s.desc}</span>
                      <span className="dot-stage-no flex-none">STAGE {s.n}</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`flex h-5 w-5 flex-none items-center justify-center rounded-full text-[13px] font-bold ${
                          active ? 'bg-[#3182f6] text-white' : 'bg-[#f2f4f6] text-[#6b7684]'
                        }`}
                      >
                        {s.n}
                      </span>
                      <span
                        className={`min-w-0 truncate text-[13.5px] font-semibold ${active ? 'text-[#1b64da]' : 'text-[#333d4b]'}`}
                      >
                        <span className="sm:hidden">{s.short}</span>
                        <span className="hidden sm:inline">{s.label}</span>
                      </span>
                    </span>
                    <span className="hint mt-0.5 hidden truncate sm:block">{s.desc}</span>
                  </>
                )}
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
