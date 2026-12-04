import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { effectiveThumb } from '../lib/thumb.js'
import { Icon } from '../ui.jsx'

const SIZE = 1080
const PAD = 72
const ORANGE = '#f26b21'
const FONT =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif'

const roundRect = (ctx, x, y, w, h, r) => {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.arcTo(x + w, y, x + w, y + rad, rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad)
  ctx.lineTo(x + rad, y + h)
  ctx.arcTo(x, y + h, x, y + h - rad, rad)
  ctx.lineTo(x, y + rad)
  ctx.arcTo(x, y, x + rad, y, rad)
  ctx.closePath()
}

// 한 줄에 들어가도록 글자를 줄이고, 그래도 넘치면 말줄임
function fitFont(ctx, text, { maxWidth, max, min, weight }) {
  for (let size = max; size >= min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`
    if (ctx.measureText(text).width <= maxWidth) return size
  }
  return min
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean)
  const lines = []
  let current = ''
  words.forEach((w) => {
    const next = current ? `${current} ${w}` : w
    if (ctx.measureText(next).width <= maxWidth) current = next
    else {
      if (current) lines.push(current)
      current = w
    }
  })
  if (current) lines.push(current)
  return lines
}

function drawFrame(canvas, img, fields) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const label = (fields.label || '').trim()
  const store = (fields.store || '').trim()
  const hook = (fields.hook || '').trim()
  const dark = Math.max(0.5, Math.min(1, Number(fields.dark) || 1))

  ctx.save()
  ctx.clearRect(0, 0, SIZE, SIZE)

  // 1) 사진 — 정사각형으로 가운데를 채운다
  ctx.fillStyle = '#1b1d21'
  ctx.fillRect(0, 0, SIZE, SIZE)
  if (img && img.complete && img.naturalWidth) {
    const scale = Math.max(SIZE / img.naturalWidth, SIZE / img.naturalHeight)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    ctx.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
  } else {
    const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    bg.addColorStop(0, '#2b3038')
    bg.addColorStop(1, '#15181d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = 'rgba(255,255,255,0.34)'
    ctx.font = `600 38px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText('사진을 올리면 여기에 썸네일이 보여요', SIZE / 2, SIZE / 2 - 10)
    ctx.font = `500 28px ${FONT}`
    ctx.fillText('1080 × 1080 · JPG로 저장', SIZE / 2, SIZE / 2 + 44)
    ctx.textAlign = 'left'
  }

  // 2) 하단 어두운 그라데이션 — 글씨 가독성
  const gradTop = SIZE * 0.34
  const g = ctx.createLinearGradient(0, gradTop, 0, SIZE)
  g.addColorStop(0, 'rgba(8,10,14,0)')
  g.addColorStop(0.45, `rgba(8,10,14,${0.34 * dark})`)
  g.addColorStop(0.75, `rgba(8,10,14,${0.62 * dark})`)
  g.addColorStop(1, `rgba(8,10,14,${0.86 * dark})`)
  ctx.fillStyle = g
  ctx.fillRect(0, gradTop, SIZE, SIZE - gradTop)

  if (!label && !store && !hook) {
    ctx.restore()
    return
  }

  // 3) 3단 텍스트 — 아래에서부터 쌓는다
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const maxTextW = SIZE - PAD * 2
  const hookSize = 42
  const hookLh = 56
  ctx.font = `600 ${hookSize}px ${FONT}`
  let hookLines = hook ? wrapLines(ctx, hook, maxTextW) : []
  if (hookLines.length > 2) {
    hookLines = hookLines.slice(0, 2)
    hookLines[1] = `${hookLines[1].replace(/\s+\S*$/, '')}…`
  }

  const storeSize = store
    ? fitFont(ctx, store, { maxWidth: maxTextW, max: 140, min: 58, weight: 800 })
    : 0
  const pillH = label ? 62 : 0
  const pillFont = 30

  const blockH =
    pillH + (label && store ? 34 : 0) + (store ? storeSize * 0.98 : 0) + (hook ? 20 + hookLines.length * hookLh : 0)
  let y = SIZE - 96 - blockH

  // 주황 알약 라벨
  if (label) {
    ctx.font = `700 ${pillFont}px ${FONT}`
    const textW = ctx.measureText(label).width
    const pillW = Math.min(maxTextW, textW + 56)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 4
    ctx.fillStyle = ORANGE
    roundRect(ctx, PAD, y, pillW, pillH, pillH / 2)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, PAD + 28, y + pillH / 2 + 1)
    ctx.textBaseline = 'alphabetic'
    y += pillH + 34
  }

  // 매장명 — 큰 흰 글씨
  if (store) {
    ctx.save()
    ctx.font = `800 ${storeSize}px ${FONT}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.5px'
    // 밝은 사진 위에서도 또렷하게 — 얇은 어두운 테두리 + 그림자
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 26
    ctx.shadowOffsetY = 8
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(0,0,0,0.26)'
    ctx.lineWidth = Math.max(4, storeSize * 0.055)
    ctx.strokeText(store, PAD, y + storeSize * 0.86)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(store, PAD, y + storeSize * 0.86)
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    ctx.restore()
    y += storeSize * 0.98
  }

  // 한 줄 후킹 — 작은 흰 글씨
  if (hook && hookLines.length) {
    y += 20
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 4
    ctx.fillStyle = 'rgba(255,255,255,0.96)'
    ctx.font = `600 ${hookSize}px ${FONT}`
    hookLines.forEach((lineText, i) => {
      ctx.fillText(lineText, PAD, y + hookSize * 0.86 + i * hookLh)
    })
    ctx.restore()
  }

  ctx.restore()
}

function AutoBadge() {
  return (
    <span className="rounded bg-[#e8f3ff] px-1 py-[1px] text-[11.5px] font-bold text-[#1b64da]">자동</span>
  )
}

export default function ThumbnailMaker() {
  const { campaign, patch, showToast } = useApp()
  const thumb = campaign.thumb || {}
  const eff = effectiveThumb(campaign)
  const canvasRef = useRef(null)
  const imgRef = useRef(null)
  const [photo, setPhoto] = useState(null) // { url, name }
  const [ready, setReady] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [fontTick, setFontTick] = useState(0)

  const setThumb = (key, value) =>
    patch((c) => ({ thumb: { ...(c.thumb || {}), [key]: value } }))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    drawFrame(canvas, imgRef.current, {
      label: eff.label,
      store: eff.store,
      hook: eff.hook,
      dark: thumb.dark ?? 1,
    })
  }, [eff.label, eff.store, eff.hook, thumb.dark, ready, fontTick])

  useEffect(() => {
    if (!document.fonts?.ready) return
    document.fonts.ready.then(() => setFontTick((n) => n + 1))
  }, [])

  useEffect(
    () => () => {
      if (photo?.url) URL.revokeObjectURL(photo.url)
    },
    [photo]
  )

  const loadFile = useCallback(
    (file) => {
      if (!file || !/^image\//.test(file.type)) {
        showToast('사진 파일(JPG·PNG)을 골라 주세요.')
        return
      }
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        imgRef.current = img
        setReady((n) => n + 1)
      }
      img.onerror = () => showToast('사진을 열지 못했어요. 다른 파일로 해 보세요.')
      img.src = url
      setPhoto((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url)
        return { url, name: file.name }
      })
    },
    [showToast]
  )

  const save = () => {
    const canvas = canvasRef.current
    if (!canvas || !imgRef.current) {
      showToast('사진을 먼저 올려 주세요.')
      return
    }
    const name = (eff.store || '리뷰').trim().replace(/[\\/:*?"<>|]/g, '')
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast('JPG로 만들지 못했어요. 다시 시도해 주세요.')
          return
        }
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${name}_썸네일.jpg`
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 3000)
        showToast(`1080×1080 ${name}_썸네일.jpg로 저장했어요.`)
      },
      'image/jpeg',
      0.94
    )
  }

  // 자동값을 입력칸에 고정해 두면 그 뒤로는 직접 고친 값이 쓰인다.
  const applyAuto = () => {
    const auto = eff.auto
    patch((c) => ({
      thumb: {
        ...(c.thumb || {}),
        store: c.thumb?.store || auto.store,
        label: c.thumb?.label || auto.label,
        hook: c.thumb?.hook || auto.hook,
      },
    }))
    showToast('1·2단계 정보에서 만든 값을 칸에 넣었어요. 그대로 고쳐도 돼요.')
  }

  const clearAll = () => {
    patch((c) => ({ thumb: { ...(c.thumb || {}), label: '', store: '', hook: '' } }))
    showToast('직접 넣은 값을 비웠어요. 자동값으로 다시 채워집니다.')
  }

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="hint max-w-[54ch]">
          사진 1장 위에 주황 라벨·매장명·한 줄 후킹을 얹어 1080×1080 JPG로 저장해요. 칸을 비우면
          1·2단계 정보로 자동으로 채워지고, 직접 고친 값이 있으면 그 값을 써요. 사진은 이 브라우저
          안에서만 쓰고 어디로도 보내지 않아요.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn btn-soft btn-xs" onClick={applyAuto}>
            <Icon name="spark" className="h-3.5 w-3.5" />
            자동값 칸에 넣기
          </button>
          <button type="button" className="btn btn-line btn-xs" onClick={clearAll}>
            <Icon name="refresh" className="h-3.5 w-3.5" />
            자동으로 되돌리기
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 space-y-2.5 sm:order-1">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              loadFile(e.dataTransfer.files?.[0])
            }}
            className={`rounded-xl border border-dashed px-3 py-3 transition-colors ${
              dragging ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#d1d6db] bg-[#fbfcfd]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn btn-soft btn-sm cursor-pointer">
                <Icon name="upload" className="h-3.5 w-3.5" />
                사진 올리기
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    loadFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <span className="hint min-w-0 flex-1 truncate">
                {photo ? photo.name : '여기로 사진을 끌어다 놓아도 돼요 (JPG·PNG 1장)'}
              </span>
              {photo && (
                <button
                  type="button"
                  className="btn btn-line btn-xs"
                  onClick={() => {
                    if (photo.url) URL.revokeObjectURL(photo.url)
                    imgRef.current = null
                    setPhoto(null)
                    setReady((n) => n + 1)
                  }}
                >
                  사진 비우기
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                지역·업종 (주황 라벨)
                {eff.filled.label && <AutoBadge />}
              </span>
              <span className="hint flex-none">{(thumb.label || '').length}/20</span>
            </div>
            <input
              className="input input-sm"
              maxLength={20}
              placeholder={eff.auto.label || '포항 물회 맛집'}
              value={thumb.label || ''}
              onChange={(e) => setThumb('label', e.target.value)}
            />
            {eff.filled.label && eff.auto.label && (
              <p className="hint mt-1">비워 두면 “{eff.auto.label}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                매장명 (큰 흰 글씨)
                {eff.filled.store && <AutoBadge />}
              </span>
              <span className="hint flex-none">{(thumb.store || '').length}/16</span>
            </div>
            <input
              className="input input-sm text-[16.5px] font-bold"
              maxLength={16}
              placeholder={eff.auto.store || '퐝물회'}
              value={thumb.store || ''}
              onChange={(e) => setThumb('store', e.target.value)}
            />
            {eff.filled.store && eff.auto.store && (
              <p className="hint mt-1">비워 두면 “{eff.auto.store}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                한 줄 후킹 (작은 흰 글씨)
                {eff.filled.hook && <AutoBadge />}
              </span>
              <span className="hint flex-none">{(thumb.hook || '').length}/26</span>
            </div>
            <input
              className="input input-sm"
              maxLength={26}
              placeholder={eff.auto.hook || '물회에 오징어통숙회까지!'}
              value={thumb.hook || ''}
              onChange={(e) => setThumb('hook', e.target.value)}
            />
            {eff.filled.hook && eff.auto.hook && (
              <p className="hint mt-1">비워 두면 “{eff.auto.hook}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-[13.5px] font-semibold text-[#6b7684]">아래 어둡기</span>
              <span className="hint">{Math.round((Number(thumb.dark) || 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1"
              step="0.05"
              className="w-full accent-[#3182f6]"
              value={thumb.dark ?? 1}
              onChange={(e) => setThumb('dark', Number(e.target.value))}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              className="btn btn-primary"
              onClick={save}
              disabled={!photo}
              title={photo ? 'JPG로 저장' : '사진을 먼저 올려 주세요'}
            >
              <Icon name="download" className="h-4 w-4" />
              썸네일 JPG 저장
            </button>
            <span className="hint">1080 × 1080 · JPG</span>
          </div>
        </div>

        <div className="order-1 sm:order-2 sm:sticky sm:top-[92px] sm:self-start">
          <div className="overflow-hidden rounded-xl border border-[#e5e8eb] bg-[#f2f4f6]">
            <canvas
              ref={canvasRef}
              width={SIZE}
              height={SIZE}
              className="block h-auto w-full"
              aria-label="썸네일 미리보기"
            />
          </div>
          <p className="hint mt-1.5">
            블로그 목록 카드에 보이는 비율(정사각형)로 만들어요. 매장명이 길면 글씨가 자동으로
            줄어들어요.
          </p>
        </div>
      </div>
    </div>
  )
}
