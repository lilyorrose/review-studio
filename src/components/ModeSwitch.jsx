import React from 'react'
import { useApp } from '../context.js'
import { campaignMode } from '../lib/store.js'
import { Icon } from '../ui.jsx'

const MODES = [
  {
    id: 'review',
    emoji: '🍽️',
    label: '체험단 리뷰',
    desc: '안내문 붙이고 방문 후기',
  },
  {
    id: 'promo',
    emoji: '🏪',
    label: '가게·학원 홍보',
    desc: '상호 넣고 오늘 이야기',
  },
]

/**
 * 맨 위 모드 스위치 — 체험단 리뷰 / 가게·학원 홍보
 * 모드를 바꿔도 각 모드의 글은 그대로 남는다.
 */
export default function ModeSwitch() {
  const { state, mode, switchMode } = useApp()
  return (
    <div className="card p-1.5 sm:p-2" role="tablist" aria-label="글 종류 고르기">
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {MODES.map((m) => {
          const active = mode === m.id
          const count = (state.campaigns || []).filter((c) => campaignMode(c) === m.id).length
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchMode(m.id)}
              className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-3 text-left transition-colors sm:gap-2.5 sm:px-3.5 ${
                active
                  ? 'border-[#3182f6] bg-[#f2f7ff]'
                  : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
              }`}
            >
              <span
                className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg text-[19px] ${
                  active ? 'bg-white' : 'bg-[#f7f8fa]'
                }`}
                aria-hidden="true"
              >
                {m.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-[16px] font-bold leading-tight sm:text-[17px] ${
                    active ? 'text-[#1b64da]' : 'text-[#333d4b]'
                  }`}
                >
                  {m.label}
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] leading-tight text-[#8b95a1]">
                  {m.desc} · {count}개
                </span>
              </span>
              {active && (
                <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#3182f6] text-white">
                  <Icon name="check" className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
