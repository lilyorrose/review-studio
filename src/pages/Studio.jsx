import React from 'react'
import { useApp } from '../context.js'
import { Badge } from '../ui.jsx'
import Step1 from '../components/Step1.jsx'
import Step2 from '../components/Step2.jsx'

const STEPS = [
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
]

export default function Studio() {
  const { campaign, patch, analysis } = useApp()
  if (!campaign) return null
  const step = Number(campaign.step) === 2 ? 2 : 1

  return (
    <div className="space-y-3">
      <section className="card p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#191f28]">글 스튜디오</h1>
            <p className="hint mt-1">
              안내문만 붙여넣으면 조건과 매장 정보가 채워지고, 만들기 → 완성본 → 자동 검수·썸네일까지
              두 단계로 끝나요.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {campaign.sample && <Badge tone="warn">예시 데이터</Badge>}
            <Badge tone={analysis.pct === 100 ? 'ok' : 'brand'}>
              {analysis.done}/{analysis.total} · {analysis.pct}%
            </Badge>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:gap-2">
          {STEPS.map((s) => {
            const active = step === s.n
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

      {step === 1 && <Step1 />}
      {step === 2 && <Step2 />}
    </div>
  )
}
