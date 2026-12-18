import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import {
  BLOG_PHOTO,
  LIMITS,
  MAX_STICKERS,
  STICKER_PRESETS,
  applyTone,
  autoEdit,
  drawStickers,
  editLabel,
  emptyEdit,
  makeSticker,
  normalizeDrag,
  normalizeEdit,
  normalizeRectOf,
  normalizeSticker,
  pushRect,
  scaledSize,
  sharpenPixels,
  sourceOf,
  stickerBox,
} from '../lib/photoEdit.js'

const PREVIEW_MAX = 760 // 폰에서도 빠르게 그리려고 미리보기는 줄여서 그린다 (저장은 860px)

const TONE_SLIDERS = [
  { key: 'brightness', label: '밝기' },
  { key: 'contrast', label: '대비' },
  { key: 'saturation', label: '채도' },
  { key: 'warmth', label: '따뜻한 톤' },
  { key: 'sharpen', label: '선명도' },
]

const TABS = [
  { id: 'tone', label: '✨ 보정' },
  { id: 'decor', label: '🎀 꾸미기' },
  { id: 'mosaic', label: '🩹 모자이크' },
]

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('사진을 읽지 못했어요.'))
    if (typeof src === 'string') {
      img.src = src
    } else {
      const url = URL.createObjectURL(src)
      img.onload = () => {
        resolve(img)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      img.src = url
    }
  })

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/**
 * 사진 한 장 다듬기 — 자동 보정(밝기·대비·채도·따뜻한 톤·선명도) + 꾸미기(말풍선·도장·화살표)
 * + 모자이크. 별도 앱 없이 여기서 끝내고, 저장하면 블로그용 가로 860px로 내보낸다.
 */
export default function PhotoEditor({ photo, index = 0, open, onClose, onSave }) {
  const { showToast } = useApp()
  const baseRef = useRef(null)
  const overlayRef = useRef(null)
  const imgRef = useRef(null)
  const dragRef = useRef(null)
  const pointersRef = useRef(new Map())
  const pinchRef = useRef(null)
  const [edit, setEdit] = useState(() => normalizeEdit(photo?.edit))
  const [tab, setTab] = useState('tone') // tone | decor | mosaic
  const [tool, setTool] = useState('area') // area | brush
  const [brush, setBrush] = useState(0.11)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tip, setTip] = useState('')
  const [slidersOpen, setSlidersOpen] = useState(false)
  const [selectedId, setSelectedId] = useState('')

  const hasSource = Boolean(photo && sourceOf(photo.id))
  const strength = useMemo(() => editLabel(edit), [edit])
  const stickers = edit.stickers || []
  const selected = stickers.find((s) => s.id === selectedId) || null

  useEffect(() => {
    if (!open) return
    setEdit(normalizeEdit(photo?.edit))
    setReady(false)
    setTip('')
    setSlidersOpen(false)
    setTab('tone')
    setSelectedId('')
  }, [open, photo?.id])

  /* 보정을 걸어 미리보기 캔버스를 그린다 */
  useEffect(() => {
    if (!open || !photo) return
    let alive = true
    const timer = setTimeout(async () => {
      try {
        const src = sourceOf(photo.id) || photo.thumb
        const image = await loadImage(src)
        if (!alive) return
        imgRef.current = image
        const canvas = baseRef.current
        if (!canvas) return
        const size = scaledSize(image.naturalWidth || image.width, image.naturalHeight || image.height, PREVIEW_MAX)
        canvas.width = size.width
        canvas.height = size.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0, size.width, size.height)
        const tone = normalizeEdit(edit)
        if (tone.on) {
          const pixels = ctx.getImageData(0, 0, size.width, size.height)
          applyTone(pixels, tone)
          sharpenPixels(pixels, tone.sharpen)
          ctx.putImageData(pixels, 0, 0)
        }
        setReady(true)
      } catch (err) {
        if (alive) setTip('사진을 읽지 못했어요. 다시 올려 주세요.')
      }
    }, 140)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [open, photo?.id, edit.on, edit.brightness, edit.contrast, edit.saturation, edit.warmth, edit.sharpen])

  /* 모자이크 영역 + 꾸미기 스티커를 미리보기 위에 그린다 */
  const paintOverlay = useCallback(
    (rects, rubber = null, stickerList = null, selected = '', decor = false) => {
      const base = baseRef.current
      const overlay = overlayRef.current
      if (!base || !overlay) return
      if (overlay.width !== base.width || overlay.height !== base.height) {
        overlay.width = base.width
        overlay.height = base.height
      }
      const ctx = overlay.getContext('2d')
      ctx.clearRect(0, 0, overlay.width, overlay.height)
      const tmp = document.createElement('canvas')
      ctx.imageSmoothingEnabled = false
      ;(rects || []).forEach((rect) => {
        const r = normalizeRectOf(rect)
        if (!r) return
        const sx = Math.round(r.x * base.width)
        const sy = Math.round(r.y * base.height)
        const sw = Math.max(1, Math.round(r.w * base.width))
        const sh = Math.max(1, Math.round(r.h * base.height))
        const cell = Math.max(4, Math.round(Math.min(sw, sh) / 9))
        tmp.width = Math.max(1, Math.round(sw / cell))
        tmp.height = Math.max(1, Math.round(sh / cell))
        const tctx = tmp.getContext('2d')
        if (!tctx) return
        tctx.imageSmoothingEnabled = true
        tctx.drawImage(base, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height)
        ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, sx, sy, sw, sh)
      })
      // 꾸미기 스티커 (선택한 스티커는 테두리·손잡이까지)
      if ((stickerList || []).length) {
        ctx.imageSmoothingEnabled = true
        drawStickers(ctx, stickerList, overlay.width, overlay.height, {
          selectedId: decor ? selected : '',
        })
      }
      if (rubber) {
        ctx.strokeStyle = '#3182f6'
        ctx.lineWidth = Math.max(2, base.width / 240)
        ctx.setLineDash([8, 6])
        ctx.strokeRect(
          rubber.x * base.width,
          rubber.y * base.height,
          rubber.w * base.width,
          rubber.h * base.height
        )
      }
    },
    []
  )

  useEffect(() => {
    if (!ready) return
    paintOverlay(edit.mosaic, null, edit.stickers, selectedId, tab === 'decor')
  }, [
    ready,
    edit.mosaic,
    edit.stickers,
    edit.on,
    edit.brightness,
    edit.contrast,
    edit.saturation,
    edit.warmth,
    edit.sharpen,
    selectedId,
    tab,
    paintOverlay,
  ])

  const pointOf = (event) => {
    const overlay = overlayRef.current
    if (!overlay) return null
    const box = overlay.getBoundingClientRect()
    if (!box.width || !box.height) return null
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
    }
  }

  /* ---------- 모자이크 ---------- */
  const dab = (point) => {
    const half = brush / 2
    const rect = normalizeRectOf({
      x: point.x - half,
      y: point.y - half,
      w: brush,
      h: brush,
    })
    if (!rect) return
    setEdit((prev) => {
      const next = pushRect(prev.mosaic, rect)
      return { ...prev, mosaic: next }
    })
  }

  /* ---------- 꾸미기 도우미 ---------- */
  const hitSticker = (point) => {
    const overlay = overlayRef.current
    if (!overlay) return null
    for (let i = stickers.length - 1; i >= 0; i -= 1) {
      const st = stickers[i]
      const box = stickerBox(st, overlay.width, overlay.height)
      if (!box) continue
      const dx = point.x * overlay.width - box.cx
      const dy = point.y * overlay.height - box.cy
      const rad = (st.rot * Math.PI) / 180
      const rx = dx * Math.cos(rad) + dy * Math.sin(rad)
      const ry = -dx * Math.sin(rad) + dy * Math.cos(rad)
      if (Math.abs(rx) <= box.w / 2 + 6 && Math.abs(ry) <= box.h / 2 + 6) return st
    }
    return null
  }

  const onResizeHandle = (point, st) => {
    const overlay = overlayRef.current
    if (!overlay || !st) return false
    const box = stickerBox(st, overlay.width, overlay.height)
    if (!box) return false
    const rad = (st.rot * Math.PI) / 180
    const hx = box.cx + (box.w / 2) * Math.cos(rad) - (box.h / 2) * Math.sin(rad)
    const hy = box.cy + (box.w / 2) * Math.sin(rad) + (box.h / 2) * Math.cos(rad)
    const handleR = Math.max(12, overlay.width / 26)
    return Math.hypot(point.x * overlay.width - hx, point.y * overlay.height - hy) <= handleR
  }

  const updateSticker = (id, patch) => {
    setEdit((prev) => ({
      ...prev,
      stickers: (prev.stickers || []).map((s) => (s.id === id ? normalizeSticker({ ...s, ...patch }) : s)),
    }))
  }

  const addSticker = (presetId) => {
    if (stickers.length >= MAX_STICKERS) {
      setTip(`스티커는 ${MAX_STICKERS}개까지 붙일 수 있어요.`)
      return
    }
    const st = makeSticker(presetId, { x: 0.5, y: 0.5 })
    setEdit((prev) => ({ ...prev, stickers: [...(prev.stickers || []), st] }))
    setSelectedId(st.id)
    setTip('')
  }

  const deleteSticker = (id) => {
    setEdit((prev) => ({ ...prev, stickers: (prev.stickers || []).filter((s) => s.id !== id) }))
    if (selectedId === id) setSelectedId('')
  }

  const clearStickers = () => {
    setEdit((prev) => ({ ...prev, stickers: [] }))
    setSelectedId('')
  }

  const bringToFront = (id) => {
    setEdit((prev) => {
      const list = prev.stickers || []
      const one = list.find((s) => s.id === id)
      if (!one) return prev
      return { ...prev, stickers: [...list.filter((s) => s.id !== id), one] }
    })
  }

  const onPointerDown = (event) => {
    if (!ready) return
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch (err) {
      // 포인터 캡처를 못 해도 손가락 이동은 계속 받는다
    }
    const point = pointOf(event)
    if (!point) return
    pointersRef.current.set(event.pointerId, point)
    if (tab === 'decor' && pointersRef.current.size === 2 && selected) {
      const pts = Array.from(pointersRef.current.values())
      const dx = pts[1].x - pts[0].x
      const dy = pts[1].y - pts[0].y
      pinchRef.current = {
        id: selected.id,
        dist: Math.max(0.001, Math.hypot(dx, dy)),
        angle: Math.atan2(dy, dx),
        s: selected.s,
        rot: selected.rot,
      }
      dragRef.current = null
      return
    }
    if (tab === 'mosaic') {
      dragRef.current = { start: point, last: point }
      if (tool === 'brush') dab(point)
      return
    }
    if (tab === 'decor') {
      if (selected && onResizeHandle(point, selected)) {
        dragRef.current = { mode: 'resize', id: selected.id }
        return
      }
      const hit = hitSticker(point)
      if (hit) {
        setSelectedId(hit.id)
        dragRef.current = { mode: 'move', id: hit.id, offX: point.x - hit.x, offY: point.y - hit.y }
      } else {
        setSelectedId('')
        dragRef.current = null
      }
    }
  }

  const onPointerMove = (event) => {
    if (pointersRef.current.has(event.pointerId)) {
      const p = pointOf(event)
      if (p) pointersRef.current.set(event.pointerId, p)
    }
    if (tab === 'decor' && pinchRef.current && pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values())
      const dx = pts[1].x - pts[0].x
      const dy = pts[1].y - pts[0].y
      const dist = Math.max(0.001, Math.hypot(dx, dy))
      const angle = Math.atan2(dy, dx)
      const pin = pinchRef.current
      const nextRot = pin.rot + ((angle - pin.angle) * 180) / Math.PI
      const nextS = clamp(pin.s * (dist / pin.dist), 0.08, 0.9)
      updateSticker(pin.id, { rot: nextRot, s: nextS })
      return
    }
    const drag = dragRef.current
    if (!drag) return
    if (event.pointerType === 'touch') event.preventDefault()
    const point = pointOf(event)
    if (!point) return
    if (tab === 'mosaic') {
      if (tool === 'brush') {
        const moved = Math.hypot(point.x - drag.last.x, point.y - drag.last.y)
        if (moved < brush * 0.5) return
        drag.last = point
        dab(point)
        return
      }
      const rubber = normalizeDrag(drag.start, point, 0.004)
      paintOverlay(edit.mosaic, rubber, edit.stickers, selectedId, false)
      return
    }
    if (tab === 'decor') {
      if (drag.mode === 'move') {
        updateSticker(drag.id, {
          x: clamp(point.x - drag.offX, 0, 1),
          y: clamp(point.y - drag.offY, 0, 1),
        })
      } else if (drag.mode === 'resize') {
        const st = stickers.find((s) => s.id === drag.id)
        const overlay = overlayRef.current
        if (!st || !overlay) return
        const base = Math.min(overlay.width, overlay.height)
        const px = point.x * overlay.width - st.x * overlay.width
        const py = point.y * overlay.height - st.y * overlay.height
        const nextS = clamp((Math.hypot(px, py) * 2) / base, 0.08, 0.9)
        updateSticker(drag.id, { s: nextS })
      }
    }
  }

  const onPointerUp = (event) => {
    const drag = dragRef.current
    pointersRef.current.delete(event.pointerId)
    if (pinchRef.current && pointersRef.current.size < 2) {
      pinchRef.current = null
      dragRef.current = null
      return
    }
    dragRef.current = null
    if (!drag) return
    if (tab === 'mosaic') {
      if (tool === 'brush') return
      const point = pointOf(event) || drag.start
      const rect = normalizeDrag(drag.start, point)
      if (!rect) {
        paintOverlay(edit.mosaic, null, edit.stickers, selectedId, false)
        return
      }
      setEdit((prev) => ({ ...prev, mosaic: pushRect(prev.mosaic, rect) }))
    }
  }

  const undo = () => setEdit((prev) => ({ ...prev, mosaic: prev.mosaic.slice(0, -1) }))
  const clearMosaic = () => setEdit((prev) => ({ ...prev, mosaic: [] }))

  const autoEnhance = () => setEdit((prev) => ({ ...autoEdit(), mosaic: prev.mosaic, stickers: prev.stickers }))

  const findFaces = async () => {
    const Detector = typeof window !== 'undefined' ? window.FaceDetector : null
    if (!Detector) {
      setTip('이 브라우저는 얼굴 자동 찾기를 지원하지 않아요. 얼굴 위를 손가락으로 문질러 가려 주세요.')
      return
    }
    const image = imgRef.current
    if (!image) return
    setBusy(true)
    setTip('')
    try {
      const detector = new Detector({ fastMode: false, maxDetectedFaces: 8 })
      const faces = await detector.detect(image)
      const iw = image.naturalWidth || image.width || 1
      const ih = image.naturalHeight || image.height || 1
      const rects = (faces || [])
        .map((face) => {
          const box = face.boundingBox
          if (!box) return null
          const padX = box.width * 0.12
          const padY = box.height * 0.16
          return normalizeRectOf({
            x: (box.x - padX) / iw,
            y: (box.y - padY) / ih,
            w: (box.width + padX * 2) / iw,
            h: (box.height + padY * 2) / ih,
          })
        })
        .filter(Boolean)
      if (!rects.length) {
        setTip('얼굴을 찾지 못했어요. 얼굴 위를 직접 문질러 주세요.')
        return
      }
      setEdit((prev) => ({
        ...prev,
        mosaic: rects.reduce((acc, rect) => pushRect(acc, rect), prev.mosaic),
      }))
      showToast(`얼굴 ${rects.length}곳을 가렸어요. 크기는 끌어서 더 넓힐 수 있어요.`)
    } catch (err) {
      setTip('얼굴을 찾지 못했어요. 얼굴 위를 직접 문질러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    onSave?.(normalizeEdit(edit))
    onClose?.()
  }

  if (!open || !photo) return null

  const textEditable = selected && ['bubble', 'stamp', 'best', 'first'].includes(selected.type)

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-[#191f28]/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`사진 ${index + 1} 보정·꾸미기·모자이크`}
        className="relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-[20px] bg-white shadow-xl sm:max-h-[90vh] sm:max-w-[560px] sm:rounded-[20px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e5e8eb] px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[16.5px] font-bold text-[#191f28]">
              사진 {index + 1} 다듬기
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-snug text-[#8b95a1]">
              블로그용 가로 {BLOG_PHOTO.width}px로 저장돼요 · {strength || '보정 없음'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-soft btn-xs !h-8 !w-8 !px-0" aria-label="닫기">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto px-4 py-3">
          <div className="relative mx-auto w-full overflow-hidden rounded-xl bg-[#f2f4f6]" style={{ maxWidth: PREVIEW_MAX }}>
            <canvas ref={baseRef} className="block h-auto w-full" />
            <canvas
              ref={overlayRef}
              data-testid="photo-editor-overlay"
              className="absolute inset-0 h-full w-full touch-none"
              style={{ pointerEvents: tab === 'tone' ? 'none' : 'auto' }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {!ready && (
              <div className="absolute inset-0 flex items-center justify-center text-[13.5px] text-[#8b95a1]">
                사진을 준비하는 중…
              </div>
            )}
          </div>

          {tip && (
            <p className="mt-2 rounded-lg bg-[#fff8ec] px-3 py-2 text-[13px] leading-relaxed text-[#8f6623]">{tip}</p>
          )}
          {!hasSource && (
            <p className="mt-2 rounded-lg bg-[#f5f9ff] px-3 py-2 text-[13px] leading-relaxed text-[#2b6fd6]">
              이 사진의 원본이 이 화면에 없어요. 미리보기로만 다듬어지고, 사진을 다시 올리면 더 선명하게 저장돼요.
            </p>
          )}

          {/* 탭 — 보정 | 꾸미기 | 모자이크 */}
          <div className="mt-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="사진 다듬기 도구">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                data-testid={`photo-tab-${t.id}`}
                onClick={() => {
                  setTab(t.id)
                  if (t.id !== 'decor') setSelectedId('')
                }}
                className={`btn min-w-0 text-[14px] ${tab === t.id ? 'btn-primary' : 'btn-line'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* ✨ 자동 보정 */}
          {tab === 'tone' && (
            <div className="mt-3 rounded-xl border border-[#e5e8eb] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-bold text-[#191f28]">✨ 자동 보정</p>
                  <p className="mt-0.5 text-[12.5px] text-[#8b95a1]">밝기·대비·채도·따뜻한 톤·선명도를 한 번에</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={edit.on}
                  onClick={() => setEdit((prev) => ({ ...prev, on: !prev.on }))}
                  className={`relative h-8 w-[58px] flex-none rounded-full transition-colors ${
                    edit.on ? 'bg-[#3182f6]' : 'bg-[#d1d6db]'
                  }`}
                  aria-label="자동 보정 켜기"
                >
                  <span
                    className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                      edit.on ? 'left-[30px]' : 'left-1'
                    }`}
                  />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" className="btn btn-soft btn-sm" onClick={autoEnhance}>
                  자동 보정값으로
                </button>
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  onClick={() => setEdit((prev) => ({ ...emptyEdit(), mosaic: prev.mosaic, stickers: prev.stickers }))}
                >
                  보정 끄기
                </button>
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  onClick={() => setSlidersOpen((v) => !v)}
                  aria-expanded={slidersOpen}
                >
                  직접 조절 {slidersOpen ? '접기' : '펼치기'}
                </button>
              </div>
              {slidersOpen && (
                <div className="mt-2 space-y-2">
                  {TONE_SLIDERS.map((slider) => (
                    <label key={slider.key} className="block">
                      <span className="flex items-center justify-between text-[13px] font-semibold text-[#4e5968]">
                        {slider.label}
                        <b className="text-[12.5px] font-bold text-[#3182f6]">{edit[slider.key]}</b>
                      </span>
                      <input
                        type="range"
                        className="mt-1 h-6 w-full accent-[#3182f6]"
                        min={LIMITS[slider.key][0]}
                        max={LIMITS[slider.key][1]}
                        step={1}
                        value={edit[slider.key]}
                        onChange={(e) =>
                          setEdit((prev) => ({ ...prev, on: true, [slider.key]: Number(e.target.value) }))
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 🎀 꾸미기 — 말풍선·도장·화살표·밑줄 */}
          {tab === 'decor' && (
            <div className="mt-3 rounded-xl border border-[#e5e8eb] p-3" data-testid="photo-decor-panel">
              <p className="text-[14.5px] font-bold text-[#191f28]">🎀 꾸미기 스티커</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#8b95a1]">
                사진 20장 중 2~3장만, 과하지 않게. 누르면 사진 가운데에 붙고, 끌어서 옮기고 오른쪽 아래
                파란 점을 끌면 크기가 바뀌어요. 두 손가락으로 돌릴 수 있어요.
              </p>

              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {STICKER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addSticker(p.id)}
                    data-testid={`sticker-${p.id}`}
                    className="rounded-lg border border-[#e5e8eb] bg-[#fbfcfd] px-2 py-2 text-left text-[13px] font-semibold text-[#333d4b] hover:border-[#3182f6] hover:bg-[#f5f9ff]"
                  >
                    <span className="block text-[12px] text-[#8b95a1]">
                      {p.type === 'bubble'
                        ? '💬 말풍선'
                        : p.type === 'stamp'
                        ? '🔴 도장'
                        : p.type === 'best'
                        ? '⭐ 별'
                        : p.type === 'first'
                        ? '🏷️ 배지'
                        : p.type === 'arrow'
                        ? '➡️ 화살표'
                        : '〰️ 밑줄'}
                    </span>
                    <span className="mt-0.5 block truncate">{p.label}</span>
                  </button>
                ))}
              </div>

              {selected && (
                <div className="mt-3 rounded-xl border border-[#cfe0fb] bg-[#f5f9ff] p-3" data-testid="sticker-selected">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13.5px] font-bold text-[#1b64da]">
                      선택한 스티커 · {selected.type === 'bubble' ? '말풍선' : selected.type === 'stamp' ? '도장' : selected.type === 'best' ? '별' : selected.type === 'first' ? '배지' : selected.type === 'arrow' ? '화살표' : '밑줄'}
                    </p>
                    <button type="button" className="btn btn-line btn-xs" onClick={() => setSelectedId('')}>
                      선택 해제
                    </button>
                  </div>
                  {textEditable && (
                    <label className="mt-2 block">
                      <span className="text-[13px] font-semibold text-[#4e5968]">문구</span>
                      <input
                        className="input input-sm mt-1"
                        maxLength={30}
                        value={selected.text || ''}
                        onChange={(e) => updateSticker(selected.id, { text: e.target.value })}
                        placeholder="스티커에 넣을 문구"
                      />
                    </label>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="flex items-center justify-between text-[12.5px] font-semibold text-[#4e5968]">
                        크기 <b className="text-[#1b64da]">{Math.round(selected.s * 100)}</b>
                      </span>
                      <input
                        type="range"
                        className="mt-1 h-6 w-full accent-[#3182f6]"
                        min={8}
                        max={90}
                        step={1}
                        value={Math.round(selected.s * 100)}
                        onChange={(e) => updateSticker(selected.id, { s: Number(e.target.value) / 100 })}
                      />
                    </label>
                    <label className="block">
                      <span className="flex items-center justify-between text-[12.5px] font-semibold text-[#4e5968]">
                        회전 <b className="text-[#1b64da]">{selected.rot}°</b>
                      </span>
                      <input
                        type="range"
                        className="mt-1 h-6 w-full accent-[#3182f6]"
                        min={-180}
                        max={180}
                        step={1}
                        value={selected.rot}
                        onChange={(e) => updateSticker(selected.id, { rot: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" className="btn btn-line btn-xs" onClick={() => bringToFront(selected.id)}>
                      맨 앞으로
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      onClick={() => deleteSticker(selected.id)}
                    >
                      이 스티커 지우기
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[12.5px] text-[#8b95a1]">붙인 스티커 {stickers.length}개</span>
                {stickers.length > 0 && (
                  <button type="button" className="btn btn-line btn-xs" onClick={clearStickers}>
                    스티커 모두 지우기
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 🩹 모자이크 */}
          {tab === 'mosaic' && (
            <div className="mt-3 rounded-xl border border-[#e5e8eb] p-3">
              <p className="text-[14.5px] font-bold text-[#191f28]">🩹 모자이크 (얼굴 가리기)</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#8b95a1]">
                사진 위에서 끌거나 문지르면 그 자리가 뭉개져요. 손님 얼굴은 정면이 보일 때만 가리면 돼요.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTool('area')}
                  aria-pressed={tool === 'area'}
                  className={`btn ${tool === 'area' ? 'btn-primary' : 'btn-line'} min-w-0 text-[14px]`}
                >
                  ⬚ 끌어서 영역
                </button>
                <button
                  type="button"
                  onClick={() => setTool('brush')}
                  aria-pressed={tool === 'brush'}
                  className={`btn ${tool === 'brush' ? 'btn-primary' : 'btn-line'} min-w-0 text-[14px]`}
                >
                  🖌️ 붓으로 문지르기
                </button>
              </div>
              {tool === 'brush' && (
                <label className="mt-2 block">
                  <span className="flex items-center justify-between text-[13px] font-semibold text-[#4e5968]">
                    붓 굵기
                    <b className="text-[12.5px] font-bold text-[#3182f6]">{Math.round(brush * 100)}</b>
                  </span>
                  <input
                    type="range"
                    className="mt-1 h-6 w-full accent-[#3182f6]"
                    min={5}
                    max={30}
                    step={1}
                    value={Math.round(brush * 100)}
                    onChange={(e) => setBrush(Number(e.target.value) / 100)}
                  />
                </label>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" className="btn btn-line btn-sm" onClick={findFaces} disabled={busy}>
                  {busy ? '찾는 중…' : '🙈 얼굴 자동 찾기'}
                </button>
                <button type="button" className="btn btn-line btn-sm" onClick={undo} disabled={!edit.mosaic.length}>
                  ↩︎ 되돌리기
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={clearMosaic}
                  disabled={!edit.mosaic.length}
                >
                  모두 지우기
                </button>
                <span className="ml-auto self-center text-[12.5px] text-[#8b95a1]">가린 곳 {edit.mosaic.length}개</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-[#e5e8eb] bg-[#fbfcfd] px-4 py-3">
          <button
            type="button"
            className="btn btn-line flex-none text-[14.5px]"
            onClick={() => setEdit(emptyEdit())}
          >
            원래대로
          </button>
          <button type="button" className="btn btn-primary h-[48px] flex-1 text-[16px] font-bold" onClick={save}>
            이 사진 저장
          </button>
        </div>
      </div>
    </div>
  )
}
