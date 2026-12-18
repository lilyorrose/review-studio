import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { effectiveThumb, pickThumbPhoto } from '../lib/thumb.js'
import { sourceOf } from '../lib/photoEdit.js'
import { Icon } from '../ui.jsx'

const SIZE = 1080
const PAD = 72
const YELLOW = '#F5C400'
const CREAM = '#F6EFE2'
const RED = '#d9372b'
const FONT =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif'

const PRESETS = [
  { id: 'dark', label: '해폭칼형 (다크)', desc: '하단 어두운 그라데이션 + 노란 선 + 노란 상호명' },
  { id: 'cream', label: '크림 프레임형', desc: '상단 크림 띠 + 핀 + 빨간 상호명 + 노란 밑줄' },
]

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

/** 사진을 주어진 칸에 꽉 차게(가운데 자르기) 그린다 */
function drawPhotoCover(ctx, img, x, y, w, h) {
  if (img && img.complete && img.naturalWidth) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    // 영역 밖으로 넘치는 부분은 잘라 낸다 (크림 프레임에서 사진이 상단 띠를 덮지 않게)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
    ctx.restore()
    return true
  }
  const bg = ctx.createLinearGradient(x, y, x + w, y + h)
  bg.addColorStop(0, '#2b3038')
  bg.addColorStop(1, '#15181d')
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.34)'
  ctx.font = `600 38px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText('사진을 올리면 여기에 썸네일이 보여요', x + w / 2, y + h / 2 - 10)
  ctx.font = `500 28px ${FONT}`
  ctx.fillText('1080 × 1080 · JPG로 저장', x + w / 2, y + h / 2 + 44)
  ctx.textAlign = 'left'
  return false
}

/** 좌상단 알약 배지 — 솔직컨슈머 · 내돈내산 / 협찬 */
function drawBadge(ctx, x, y, text, { bg, color, size, h }) {
  ctx.save()
  ctx.font = `700 ${size}px ${FONT}`
  const w = Math.min(SIZE - x * 2, ctx.measureText(text).width + size * 1.5)
  ctx.fillStyle = bg
  roundRect(ctx, x, y, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.72, y + h / 2 + 1)
  ctx.restore()
}

function drawPin(ctx, cx, cy, r) {
  ctx.save()
  ctx.fillStyle = RED
  ctx.beginPath()
  ctx.arc(cx, cy, r, Math.PI, 0)
  ctx.lineTo(cx, cy + r * 1.9)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** 해폭칼형(다크) — 사진 위 하단 그라데이션 + 노란 선 + 흰 지역명·노란 상호명 + 흰 후킹 */
function drawDark(ctx, img, fields) {
  const { label, store, hook, badge, dark } = fields
  if (img && img.complete && img.naturalWidth) {
    ctx.fillStyle = '#1b1d21'
    ctx.fillRect(0, 0, SIZE, SIZE)
    drawPhotoCover(ctx, img, 0, 0, SIZE, SIZE)
  } else {
    drawPhotoCover(ctx, null, 0, 0, SIZE, SIZE)
  }

  // 하단 어두운 그라데이션
  const gradTop = SIZE * 0.34
  const g = ctx.createLinearGradient(0, gradTop, 0, SIZE)
  g.addColorStop(0, 'rgba(8,10,14,0)')
  g.addColorStop(0.45, `rgba(8,10,14,${0.34 * dark})`)
  g.addColorStop(0.75, `rgba(8,10,14,${0.62 * dark})`)
  g.addColorStop(1, `rgba(8,10,14,${0.86 * dark})`)
  ctx.fillStyle = g
  ctx.fillRect(0, gradTop, SIZE, SIZE - gradTop)

  // 좌상단 알약 배지
  drawBadge(ctx, PAD, PAD, badge, { bg: 'rgba(18,20,24,0.82)', color: '#ffffff', size: 30, h: 58 })

  if (!label && !store && !hook) return

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const maxTextW = SIZE - PAD * 2
  const hookSize = 44
  const hookLh = 58
  ctx.font = `600 ${hookSize}px ${FONT}`
  let hookLines = hook ? wrapLines(ctx, hook, maxTextW) : []
  if (hookLines.length > 2) {
    hookLines = hookLines.slice(0, 2)
    hookLines[1] = `${hookLines[1].replace(/\s+\S*$/, '')}…`
  }

  const line1 = [label, store].filter(Boolean).join(' ')
  const lineSize = line1
    ? fitFont(ctx, line1, { maxWidth: maxTextW, max: 104, min: 42, weight: 800 })
    : 0
  const lineH = lineSize * 0.98
  const barH = 10
  const barGap = 26
  const hookGap = 18
  const blockH = barH + barGap + lineH + (hook ? hookGap + hookLines.length * hookLh : 0)
  let y = SIZE - 96 - blockH

  // 노란 짧은 선
  ctx.fillStyle = YELLOW
  roundRect(ctx, PAD, y, 88, barH, barH / 2)
  ctx.fill()
  y += barH + barGap

  // 1줄 — 지역(흰) + 상호(노랑) 2색 강조
  if (line1) {
    ctx.save()
    ctx.font = `800 ${lineSize}px ${FONT}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.5px'
    const strokeW = Math.max(4, lineSize * 0.055)
    const drawPart = (text, x, fill) => {
      if (!text) return 0
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = 26
      ctx.shadowOffsetY = 8
      ctx.lineJoin = 'round'
      ctx.strokeStyle = 'rgba(0,0,0,0.26)'
      ctx.lineWidth = strokeW
      ctx.strokeText(text, x, y + lineSize * 0.86)
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = fill
      ctx.fillText(text, x, y + lineSize * 0.86)
      return ctx.measureText(text).width
    }
    let x = PAD
    if (label) {
      const w = drawPart(label, x, '#ffffff')
      x += w + ctx.measureText(' ').width
    }
    if (store) drawPart(store, x, YELLOW)
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    ctx.restore()
    y += lineH
  }

  // 2줄 — 흰색 후킹
  if (hook && hookLines.length) {
    y += hookGap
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
}

/** 크림 프레임형 — 상단 크림 띠 + 핀 + 검정 지역명 + 빨간 상호·후킹 + 노란 밑줄 */
function drawCream(ctx, img, fields) {
  const { label, store, hook, badge } = fields
  const bandH = 356
  // 상단 크림 띠
  ctx.fillStyle = CREAM
  ctx.fillRect(0, 0, SIZE, bandH)
  // 하단 사진
  ctx.fillStyle = '#e6dfd0'
  ctx.fillRect(0, bandH, SIZE, SIZE - bandH)
  drawPhotoCover(ctx, img, 0, bandH, SIZE, SIZE - bandH)

  // 좌상단 작은 회색 알약 배지
  drawBadge(ctx, PAD, 46, badge, { bg: 'rgba(27,31,38,0.10)', color: '#4e5968', size: 28, h: 52 })

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const maxTextW = SIZE - PAD * 2

  // 1줄 — 핀 + 지역명(검정)
  drawPin(ctx, PAD + 20, 168, 20)
  ctx.fillStyle = '#191f28'
  const labelSize = fitFont(ctx, label || '포항 맛집', { maxWidth: maxTextW - 70, max: 56, min: 34, weight: 800 })
  ctx.font = `800 ${labelSize}px ${FONT}`
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-1px'
  ctx.fillText(label || '포항 맛집', PAD + 62, 188)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'

  // 2줄 — 상호 + 후킹(빨강) + 노란 밑줄 (길면 두 줄로 나눠 356px 띠 안에 넣는다)
  const line2 = [store, hook].filter(Boolean).join(' ')
  if (line2) {
    let size2 = fitFont(ctx, line2, { maxWidth: maxTextW, max: 78, min: 38, weight: 800 })
    ctx.font = `800 ${size2}px ${FONT}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.5px'
    let lines2 = [line2]
    if (ctx.measureText(line2).width > maxTextW) {
      size2 = Math.max(34, Math.round(size2 * 0.86))
      ctx.font = `800 ${size2}px ${FONT}`
      lines2 = wrapLines(ctx, line2, maxTextW).slice(0, 2)
      if (lines2.length === 2 && wrapLines(ctx, line2, maxTextW).length > 2) {
        lines2[1] = `${lines2[1].replace(/\s+\S*$/, '')}…`
      }
    }
    const baseY = 188 + 26 + size2 * 0.92
    ctx.fillStyle = RED
    lines2.forEach((ln, i) => ctx.fillText(ln, PAD, baseY + i * size2 * 1.08))
    const lastW = Math.min(maxTextW, ctx.measureText(lines2[lines2.length - 1]).width)
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    const underlineY = baseY + (lines2.length - 1) * size2 * 1.08 + 16
    ctx.fillStyle = YELLOW
    roundRect(ctx, PAD, underlineY, Math.max(120, lastW * 0.55), 10, 5)
    ctx.fill()
  }
}

function drawFrame(canvas, img, fields) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.clearRect(0, 0, SIZE, SIZE)
  const clean = {
    label: String(fields.label || '').trim(),
    store: String(fields.store || '').trim(),
    hook: String(fields.hook || '').trim(),
    badge: String(fields.badge || '솔직컨슈머 · 내돈내산').trim(),
    dark: Math.max(0.5, Math.min(1, Number(fields.dark) || 1)),
  }
  if (fields.preset === 'cream') drawCream(ctx, img, clean)
  else drawDark(ctx, img, clean)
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
  const [manual, setManual] = useState(null) // { key, name, url } — 직접 고른 사진
  const [hasImage, setHasImage] = useState(false)
  const [ready, setReady] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [fontTick, setFontTick] = useState(0)

  // ★대표사진 → 없으면 첫 사진 → 리뷰 미디어 첫 이미지 순으로 자동으로 쓴다.
  const autoPhoto = pickThumbPhoto(campaign)
  const autoKey = autoPhoto?.id || autoPhoto?.thumb || ''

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
      preset: eff.preset,
      badge: eff.badge,
    })
  }, [eff.label, eff.store, eff.hook, thumb.dark, eff.preset, eff.badge, ready, fontTick])

  useEffect(() => {
    if (!document.fonts?.ready) return
    document.fonts.ready.then(() => setFontTick((n) => n + 1))
  }, [])

  useEffect(
    () => () => {
      if (manual?.url) URL.revokeObjectURL(manual.url)
    },
    [manual]
  )

  // 자동 사진(★대표사진)을 불러와 캔버스에 올린다. 직접 고른 사진이 있으면 그쪽을 우선한다.
  useEffect(() => {
    let cancelled = false
    let revoke = ''
    const src = (() => {
      if (manual?.url) return manual.url
      if (!autoPhoto) return ''
      const file = sourceOf(autoPhoto.id)
      if (file) {
        try {
          revoke = URL.createObjectURL(file)
          return revoke
        } catch (err) {
          // 아래 미리보기로 넘어간다
        }
      }
      return autoPhoto.thumb || ''
    })()
    if (!src) {
      imgRef.current = null
      setHasImage(false)
      setReady((n) => n + 1)
      return undefined
    }
    const img = new Image()
    img.onload = () => {
      if (revoke) setTimeout(() => URL.revokeObjectURL(revoke), 1000)
      if (cancelled) return
      imgRef.current = img
      setHasImage(true)
      setReady((n) => n + 1)
    }
    img.onerror = () => {
      if (revoke) URL.revokeObjectURL(revoke)
      if (cancelled) return
      imgRef.current = null
      setHasImage(false)
      setReady((n) => n + 1)
    }
    img.src = src
    return () => {
      cancelled = true
    }
  }, [manual?.url, autoKey])

  const loadFile = useCallback(
    (file) => {
      if (!file || !/^image\//.test(file.type)) {
        showToast('사진 파일(JPG·PNG)을 골라 주세요.')
        return
      }
      const url = URL.createObjectURL(file)
      setManual((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url)
        return { key: Date.now(), name: file.name, url }
      })
    },
    [showToast]
  )

  const useAutoPhoto = () => {
    setManual((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
    showToast('★대표사진(없으면 첫 사진)을 썸네일 배경으로 씁니다.')
  }

  const save = () => {
    const canvas = canvasRef.current
    if (!canvas || !hasImage) {
      showToast('사진을 먼저 올려 주세요. 1단계에서 사진을 올리거나 ★대표사진을 지정하면 자동으로 들어와요.')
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
        patch((c) => ({
          thumb: { ...(c.thumb || {}), saved: true, savedAt: new Date().toISOString() },
        }))
        showToast(
          `1080×1080 ${name}_썸네일.jpg로 저장했어요. 네이버 글쓰기에서 '대표사진'으로 지정하세요.`
        )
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
    <div className="p-4" data-testid="thumbnail-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="hint max-w-[60ch]">
          <b className="font-semibold text-[#4e5968]">해폭칼형 통일 썸네일</b> — 1080×1080 규격 하나로 모든 글이
          같은 옷을 입게 해요. <b className="font-semibold text-[#7a5c00]">★대표사진</b>이 자동으로 들어가고,
          글씨 위치·색·글꼴은 고정이에요(바꾸는 건 문구 3칸뿐). 저장한 JPG는 네이버 글쓰기에서{' '}
          <b className="font-semibold text-[#4e5968]">대표사진</b>으로 지정해 주세요. 사진은 이 브라우저 안에서만 쓰고
          어디로도 보내지 않아요.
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

      {/* 프리셋 2종 — 해폭칼형(다크) / 크림 프레임형 */}
      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="썸네일 프리셋">
        {PRESETS.map((p) => {
          const active = eff.preset === p.id
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`thumb-preset-${p.id}`}
              onClick={() => setThumb('preset', p.id)}
              aria-pressed={active}
              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#f9fafb]'
              }`}
            >
              <span className={`block text-[13.5px] font-bold ${active ? 'text-[#1b64da]' : 'text-[#333d4b]'}`}>
                {active ? '✓ ' : ''}
                {p.label}
              </span>
              <span className="hint mt-0.5 block leading-snug">{p.desc}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 space-y-2.5 sm:order-1">
          {/* 배경 사진 — ★대표사진 자동 */}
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
              <span className="chip chip-warn bg-[#fff3bf] text-[#7a5c00]">
                {manual ? '📷 직접 고른 사진' : '★ 대표사진 자동 사용'}
              </span>
              <span className="hint min-w-0 flex-1 truncate">
                {manual
                  ? manual.name
                  : autoPhoto
                  ? `${autoPhoto.caption || autoPhoto.name || '대표사진'}${autoPhoto.starred ? ' (★대표)' : ' (첫 사진)'}`
                  : '1단계에서 사진을 올리거나 ★대표사진을 지정하면 여기에 자동으로 들어와요'}
              </span>
              <label className="btn btn-soft btn-xs cursor-pointer">
                <Icon name="upload" className="h-3.5 w-3.5" />
                다른 사진 올리기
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
              {manual && (
                <button type="button" className="btn btn-line btn-xs" onClick={useAutoPhoto}>
                  ★대표사진으로 되돌리기
                </button>
              )}
            </div>
            <p className="hint mt-1.5">
              ★대표사진 바꾸기: 1단계 사진 카드에서 <b className="font-semibold">☆ 대표</b>를 누르면 이 썸네일이
              바로 그 사진으로 바뀌어요. 새로고침 뒤에는 미리보기 사진으로 그려지니, 선명하게 저장하려면 사진을
              다시 올려 주세요.
            </p>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                {eff.preset === 'cream' ? '지역명 (검정 큰 글씨)' : '지역·업종 (흰 글씨)'}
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
              data-testid="thumb-field-label"
            />
            {eff.filled.label && eff.auto.label && (
              <p className="hint mt-1">비워 두면 “{eff.auto.label}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                {eff.preset === 'cream' ? '상호명 (빨간 큰 글씨)' : '상호명 (노란 강조 글씨)'}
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
              data-testid="thumb-field-store"
            />
            {eff.filled.store && eff.auto.store && (
              <p className="hint mt-1">비워 두면 “{eff.auto.store}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#6b7684]">
                한 줄 후킹 ({eff.preset === 'cream' ? '빨간 글씨' : '작은 흰 글씨'})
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
              data-testid="thumb-field-hook"
            />
            {eff.filled.hook && eff.auto.hook && (
              <p className="hint mt-1">비워 두면 “{eff.auto.hook}”로 자동으로 들어가요.</p>
            )}
          </div>
          <div className="rounded-xl bg-[#f7f9fc] px-2.5 py-2 text-[13px] text-[#4e5968]">
            좌상단 알약 배지: <b className="font-semibold">{eff.badge}</b>
            <span className="hint mt-0.5 block">
              {eff.badge.includes('협찬')
                ? '공정위 표기(제공받음)가 있는 체험단 글이면 협찬으로 나가요.'
                : '제공받은 내용이 없는 글은 내돈내산으로 나가요.'}
            </span>
          </div>
          {eff.preset === 'dark' && (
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
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              id="thumb-save-btn"
              data-testid="thumb-save-btn"
              className="btn btn-primary"
              onClick={save}
              disabled={!hasImage}
              title={hasImage ? 'JPG로 저장' : '사진을 먼저 올려 주세요'}
            >
              <Icon name="download" className="h-4 w-4" />
              {eff.preset === 'cream' ? '크림 썸네일 JPG 저장' : '해폭칼 썸네일 JPG 저장'}
            </button>
            <span className="hint">1080 × 1080 · JPG · {thumb.saved ? '저장함 ✓' : '저장 전'}</span>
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
              data-testid="thumb-canvas"
            />
          </div>
          <p className="hint mt-1.5">
            블로그 목록 카드에 보이는 정사각형(1080×1080) 규격이에요. 상호명이 길면 글씨가 자동으로 줄어들어요.
            사진을 본문 첫 장에 넣는 것만으로는 목록 썸네일이 바뀌지 않으니, 저장한 JPG를 네이버 글쓰기에서{' '}
            <b className="font-semibold">대표사진</b>으로 꼭 지정해 주세요.
          </p>
        </div>
      </div>
    </div>
  )
}
