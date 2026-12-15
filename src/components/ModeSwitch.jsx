import React from 'react'
import { useApp } from '../context.js'
import { campaignMode } from '../lib/store.js'
import { Icon } from '../ui.jsx'
import PixelIcon from './PixelIcon.jsx'

const MODES = [
  {
    id: 'review',
    emoji: '🍽️',
    pixel: 'dish',
    label: '체험단 리뷰',
    desc: '안내문 붙이고 방문 후기',
  },
  {
    id: 'photo',
    emoji: '📸',
    pixel: 'camera',
    label: '사진 넣고 쓰기',
    desc: '사진 올리고 말로 소감',
  },
  {
    id: 'promo',
    emoji: '🏪',
    pixel: 'store',
    label: '가게·학원 홍보',
    desc: '상호 넣고 오늘 이야기',
  },
]

/**
 * 맨 위 모드 스위치 — 체험단 리뷰 / 사진 넣고 쓰기 / 가게·학원 홍보
 * 모드를 바꿔도 각 모드의 글은 그대로 남는다.
 * 폰에서는 세 줄로 쌓아 글씨를 크게 유지한다.
 * 감성 도트 테마에서는 도트 아이콘과 나무 카드로 보인다.
 */
export default function ModeSwitch() {
  const { state, mode, switchMode, theme } = useApp()
  return (
    <div className="dot-panel card p-1.5 sm:p-2" role="tablist" aria-label="글 종류 고르기">
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2">
        {MODES.map((m) => {
          const active = mode === m.id
          const count = (state.campaigns || []).filter((c) => campaignMode(c) === m.id).length
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              onClick={() => switchMode(m.id)}
              className={`dot-tile relative flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left transition-colors sm:px-3.5 ${
                active
                  ? 'border-[#3182f6] bg-[#f2f7ff]'
                  : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
              }`}
            >
              {theme === 'dot' ? (
                <span className="dot-tile-icon">
                  <PixelIcon name={m.pixel} className="h-[18px] w-[18px]" />
                </span>
              ) : (
                <span
                  className={`flex h-10 w-10 flex-none items-center justify-center rounded-lg text-[20px] ${
                    active ? 'bg-white' : 'bg-[#f7f8fa]'
                  }`}
                  aria-hidden="true"
                >
                  {m.emoji}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span
                  className={`dot-tile-label block truncate text-[16px] font-bold leading-tight sm:text-[16.5px] ${
                    active ? 'text-[#1b64da]' : 'text-[#333d4b]'
                  }`}
                >
                  {m.label}
                </span>
                <span className="dot-tile-desc mt-0.5 block truncate text-[13px] leading-tight text-[#8b95a1]">
                  {m.desc} · {count}개
                </span>
              </span>
              {active && (
                <span className="dot-tile-check flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#3182f6] text-white">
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
