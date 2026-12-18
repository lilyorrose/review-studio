import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import {
  CARD_SIZE,
  buildSummaryCards,
  paintSummaryCard,
  summaryCardFileName,
} from '../lib/summaryCard.js'

function CardPreview({ card, index, onCanvas }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ref.current) return
    paintSummaryCard(ref.current, card)
    onCanvas?.(index, ref.current)
  }, [card, index, onCanvas])
  return (
    <div className="overflow-hidden rounded-xl border border-[#e5e8eb] bg-white">
      <canvas
        ref={ref}
        width={CARD_SIZE}
        height={CARD_SIZE}
        data-testid={`summary-card-canvas-${index}`}
        className="block h-auto w-full"
        aria-label={`정리 카드 ${index + 1} ${card.kindLabel || ''}`}
      />
      <div className="flex items-center justify-between gap-1 border-t border-[#f2f4f6] px-2 py-1.5">
        <span className="truncate text-[12px] font-semibold text-[#4e5968]">
          {index + 1}. {card.kindLabel}
        </span>
        <span className="flex-none text-[11px] text-[#8b95a1]">PNG</span>
      </div>
    </div>
  )
}

/**
 * 정리 카드 인포그래픽 4종 — 표지·매장정보·메뉴가격·방문체크 (800×800 정사각 PNG).
 * '소소한 기록' 블로그 스타일을 체험단 글에 맞춘 것. 자료가 없는 종류는 자동으로 빠진다.
 */
export default function SummaryCardMaker() {
  const { campaign, patch, showToast } = useApp()
  const [cards, setCards] = useState([])
  const [saving, setSaving] = useState(false)
  const canvasesRef = useRef({})

  const setCanvas = useCallback((index, el) => {
    canvasesRef.current[index] = el
  }, [])

  const build = () => {
    const next = buildSummaryCards(campaign)
    setCards(next)
    showToast(
      next.length
        ? `정리 카드 ${next.length}장을 만들었어요. 미리보기를 보고 PNG로 저장하세요.`
        : '정리 카드에 넣을 정보가 아직 없어요. 1단계에서 매장 정보를 채워 주세요.'
    )
  }

  const saveAll = async () => {
    if (!cards.length) return
    setSaving(true)
    let saved = 0
    try {
      for (let i = 0; i < cards.length; i += 1) {
        const canvas = canvasesRef.current[i]
        if (!canvas) continue
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
        if (!blob) continue
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = summaryCardFileName(cards[i], i)
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 3000)
        saved += 1
        await new Promise((resolve) => setTimeout(resolve, 260))
      }
      if (saved) {
        patch((c) => ({
          summaryCard: { ...(c.summaryCard || {}), saved: true, savedAt: new Date().toISOString() },
        }))
      }
      showToast(
        saved
          ? `정리 카드 ${saved}장을 PNG로 저장했어요. 본문의 [정리 카드] 자리에 넣어 주세요.`
          : 'PNG로 저장하지 못했어요. 다시 시도해 주세요.'
      )
    } finally {
      setSaving(false)
    }
  }

  const insertSlot = () => {
    const body = String(campaign.draft?.body || '')
    if (!body.trim()) {
      showToast('먼저 글을 만들어 주세요.')
      return
    }
    if (/\[정리\s*카드/.test(body)) {
      showToast('이미 [정리 카드] 자리가 있어요.')
      return
    }
    const paras = body.split(/\n\s*\n/)
    let at = paras.findIndex((p) => /^\s*(■|##\s)/m.test(p))
    if (at < 0) at = Math.min(paras.length, 2)
    paras.splice(at, 0, '[정리 카드]')
    patch((c) => ({ draft: { ...c.draft, body: paras.join('\n\n') } }))
    showToast(
      '본문에 [정리 카드] 자리를 넣었어요. 서식 복사하면 "정리 카드 이미지를 여기에 넣어 주세요" 안내로 바뀌어요.'
    )
  }

  return (
    <div className="p-4" data-testid="summary-card-maker">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[16.5px] font-bold text-[#191f28]">🖼️ 정리 카드 인포그래픽 4종</p>
          <p className="hint mt-1 max-w-[64ch]">
            표지·매장정보·메뉴가격·방문체크를 800×800 정사각 카드로 만들어 PNG로 저장해요. 하단에 확인일·출처
            푸터가 들어가고, 자료가 없는 종류(메뉴·체크)는 자동으로 빠져요. 글 본문의{' '}
            <b className="font-semibold text-[#4e5968]">[정리 카드]</b> 자리에 넣으면 돼요.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            data-testid="summary-card-build"
            className="btn btn-primary btn-sm"
            onClick={build}
          >
            <Icon name="spark" className="h-4 w-4" />
            정리 카드 만들기
          </button>
          {cards.length > 0 && (
            <button
              type="button"
              data-testid="summary-card-save"
              className="btn btn-soft btn-sm"
              onClick={saveAll}
              disabled={saving}
            >
              <Icon name="download" className="h-3.5 w-3.5" />
              {saving ? '저장 중…' : `PNG ${cards.length}장 저장`}
            </button>
          )}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#d1d6db] bg-[#fbfcfd] px-3 py-4 text-center text-[13.5px] text-[#8b95a1]">
          「정리 카드 만들기」를 누르면 표지·매장정보·메뉴가격·방문체크 카드가 여기에 보여요.
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {cards.map((card, i) => (
              <CardPreview key={card.id} card={card} index={i} onCanvas={setCanvas} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" data-testid="summary-card-slot" className="btn btn-line btn-sm" onClick={insertSlot}>
              본문에 [정리 카드] 자리 넣기
            </button>
            <span className="hint">
              저장한 PNG는 네이버 글쓰기에서 사진으로 올린 뒤 [정리 카드] 자리에 넣어 주세요. (서식 복사하면 그 자리에
              안내 문단이 생겨요)
            </span>
          </div>
        </>
      )}
    </div>
  )
}
