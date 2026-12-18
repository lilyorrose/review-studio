// 정리 카드 인포그래픽 4종 — 표지 · 매장정보 · 메뉴가격 · 방문체크 (800×800 정사각 PNG)
//
// '소소한 기록(angeldrese)' 블로그의 정리 카드 스타일을 체험단 글에 맞게 옮겼다.
//  · 둥근 사각형 테두리 + 안쪽 점선 테두리, 글 주제 색 1개로 통일
//  · 상단 빨간 알약 배지 (번호 + 항목명)
//  · 큰 제목 2줄 → 표/점선 목록 → 강조 숫자
//  · 하단 회색 푸터: '솔직컨슈머 · 2026.12.18 확인 기준 · 방문일·체험단 안내'
//  · 값이 없는 행은 [확인 필요]를 넣지 않고 그 행 자체를 뺀다.
//  · 모든 그림은 도형과 글자로만 그린다 (저작권 걱정 없음).

export const CARD_SIZE = 800

const FONT =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif'

export const CARD_PALETTES = {
  food: { bg: '#F8F4EA', line: '#E3D9C6', accent: '#B45309', soft: '#FDF6E9', navy: '#1F3251', badge: '#D9372B', ink: '#2B241A', muted: '#8A7F6D' },
  cafe: { bg: '#F8F4EA', line: '#E3D9C6', accent: '#B45309', soft: '#FDF6E9', navy: '#1F3251', badge: '#D9372B', ink: '#2B241A', muted: '#8A7F6D' },
  beauty: { bg: '#F4F1FA', line: '#DDD5EC', accent: '#7C3AED', soft: '#F1ECFB', navy: '#2A2145', badge: '#D9372B', ink: '#2B2340', muted: '#857D99' },
  activity: { bg: '#F2F7FE', line: '#D5E2F5', accent: '#2563EB', soft: '#E9F2FE', navy: '#1F3251', badge: '#D9372B', ink: '#1E2A3D', muted: '#7A879B' },
  party: { bg: '#F2F7FE', line: '#D5E2F5', accent: '#2563EB', soft: '#E9F2FE', navy: '#1F3251', badge: '#D9372B', ink: '#1E2A3D', muted: '#7A879B' },
  product: { bg: '#F2F7FE', line: '#D5E2F5', accent: '#2563EB', soft: '#E9F2FE', navy: '#1F3251', badge: '#D9372B', ink: '#1E2A3D', muted: '#7A879B' },
  edu: { bg: '#F8F4EA', line: '#E3D9C6', accent: '#B45309', soft: '#FDF6E9', navy: '#1F3251', badge: '#D9372B', ink: '#2B241A', muted: '#8A7F6D' },
  shop: { bg: '#F8F4EA', line: '#E3D9C6', accent: '#B45309', soft: '#FDF6E9', navy: '#1F3251', badge: '#D9372B', ink: '#2B241A', muted: '#8A7F6D' },
}

export const paletteOf = (campaign) =>
  CARD_PALETTES[campaign?.industry] || CARD_PALETTES.food

const pad2 = (n) => String(n).padStart(2, '0')
export const dateLabel = (now = new Date()) => {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`
}

const clean = (v) => String(v ?? '').trim()
const usable = (v) => {
  const t = clean(v)
  if (!t) return false
  if (/확인\s*필요/.test(t)) return false
  if (/^\[.*\]$/.test(t)) return false
  return true
}

/** 하단 푸터 — 솔직컨슈머 · 2026.12.18 확인 기준 · 방문일·체험단 안내 */
export function cardFooter(campaign, { today = new Date() } = {}) {
  const cond = campaign?.conditions || {}
  const visit = clean(cond.visitWindow)
  const visitText = visit ? `방문일 ${visit.split(/\s*~\s*/)[0]}` : '방문일·체험단 안내'
  const date = dateLabel(today)
  return `솔직컨슈머 · ${date ? `${date} ` : ''}확인 기준 · ${visitText}`
}

/** 제목을 큰 글씨 2줄로 나눈다 (25자 안팎) */
export function splitTitleLines(title, maxLen = 15) {
  const t = clean(title)
  if (!t) return ['다녀온 후기']
  if (t.length <= maxLen) return [t]
  const words = t.split(' ')
  if (words.length > 1) {
    const lines = []
    let cur = ''
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w
      if (next.length <= maxLen || !cur) cur = next
      else {
        lines.push(cur)
        cur = w
      }
      if (lines.length === 2) break
    }
    if (cur && lines.length < 2) lines.push(cur)
    if (lines.length) return lines.slice(0, 2)
  }
  const mid = Math.ceil(t.length / 2)
  return [t.slice(0, mid).trim(), t.slice(mid).trim()].filter(Boolean)
}

const provideFirst = (text) =>
  clean(text)
    .split(/[+·★]|,(?!\d{3}(?!\d))/)[0]
    .trim()

/** 메뉴·가격 줄 — placeInfo.menus 또는 business.menus 글에서 (메뉴명, 가격)을 뽑는다 */
export function menuRows(campaign) {
  const place = campaign?.placeInfo || {}
  const biz = campaign?.business || {}
  const rows = []
  const push = (name, price) => {
    const n = clean(name)
    const p = clean(price)
    if (!n) return
    if (rows.some((r) => r.name === n)) return
    rows.push({ name: n.slice(0, 22), price: p })
  }
  if (Array.isArray(place.menus)) {
    place.menus.forEach((m) => {
      if (!m) return
      push(m.name || m.title, m.price || m.priceText || '')
    })
  }
  if (!rows.length && clean(biz.menus)) {
    // 쉼표는 가격의 천 단위(120,000원)일 때가 많아서 구분자로 쓰지 않는다.
    const parts = clean(biz.menus)
      .split(/\s*(?:·|\/|\n|;|\||,(?!\d{3}(?!\d)))\s*/)
      .filter(Boolean)
    parts.forEach((part) => {
      const m = part.match(/^(.+?)\s*([0-9][0-9,]*\s*원)(?:\s|$)/)
      if (m) push(m[1], m[2])
      else {
        const m2 = part.match(/^(.+?)\s+([0-9][0-9,]*)$/)
        if (m2) push(m2[1], `${m2[2]}원`)
        else push(part, '')
      }
    })
  }
  return rows.slice(0, 5)
}

function storeInfoRows(campaign) {
  const biz = campaign?.business || {}
  const cond = campaign?.conditions || {}
  const place = campaign?.placeInfo || {}
  const raw = [
    ['주소', biz.address || cond.place || place.roadAddress || place.address],
    ['전화', biz.phone || place.phone],
    ['영업시간', biz.hours || place.hoursText],
    ['휴무', biz.holiday || place.holiday],
    ['주차', biz.parking || place.parking],
    ['예약', cond.reservation],
  ]
  return raw
    .filter(([, v]) => usable(v))
    .map(([label, v]) => ({ label, value: clean(v) }))
}

function visitCheckItems(campaign) {
  const body = String(campaign?.draft?.body || '')
  const lines = body.split('\n').map((l) => l.trim())
  const out = []
  const push = (text) => {
    const t = clean(text).replace(/^[・·•\-]\s*/, '')
    if (t.length < 2) return
    // 초안의 임시 자리표시([직접 보완]·해 주세요 등)는 카드에 넣지 않는다
    if (/^\[(직접\s*보완|확인\s*필요)\]|해\s*주세요|확인\s*필요/.test(t)) return
    if (out.some((x) => x === t)) return
    out.push(t.slice(0, 34))
  }
  // 3줄 요약 불릿
  const sumAt = lines.findIndex((l) => /3\s*줄\s*요약/.test(l))
  if (sumAt >= 0) {
    for (let i = sumAt + 1; i < Math.min(lines.length, sumAt + 10); i += 1) {
      if (/^[・·•]\s+/.test(lines[i])) push(lines[i])
      else if (out.length && /^■/.test(lines[i])) break
      if (out.length >= 3) break
    }
  }
  // 아쉬운 점
  const consAt = lines.findIndex((l) => /^아쉬운\s*점$/.test(l.replace(/^■\s*/, '')))
  if (consAt >= 0) {
    const next = lines.slice(consAt + 1, consAt + 4).find((l) => /^\d+\.\s+/.test(l))
    if (next) push(next.replace(/^\d+\.\s+/, ''))
  }
  // 주차·웨이팅·예약 실경험 (메모에서)
  const memo = String(campaign?.memo || '')
  memo
    .split('\n')
    .map((l) => l.replace(/^[\s\-•·*]+/, '').trim())
    .filter((l) => /(주차|웨이팅|대기|주말|예약|붐비|혼잡)/.test(l))
    .slice(0, 2)
    .forEach((l) => push(l))
  return out.slice(0, 5)
}

/** 카드 4종 데이터 — 자료가 없는 종류(메뉴·체크)는 빼고 돌려준다. */
export function buildSummaryCards(campaign, { today = new Date() } = {}) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || {}
  const palette = paletteOf(c)
  const footer = cardFooter(c, { today })
  const store = clean(biz.name || place.name || c.name) || '가게'
  const title = clean(c.draft?.title) || `${store} 다녀온 솔직 후기`
  const cards = []

  /* 1) 표지 */
  const provide = provideFirst(cond.provide)
  const visit = clean(cond.visitWindow)
  const boxLines = []
  if (provide) boxLines.push(`제공 내역 · ${provide}`)
  if (visit) boxLines.push(`방문 기간 · ${visit}`)
  const core = clean(cond.cautions) ? clean(cond.cautions).split(/[·/]/)[0].trim() : ''
  cards.push({
    id: 'cover',
    kind: 'cover',
    kindLabel: '표지',
    badge: cond.needFairTrade === false ? '솔직 리뷰' : '체험단 리뷰',
    title,
    titleLines: splitTitleLines(title),
    core,
    boxLines: boxLines.length ? boxLines : [store],
    footer,
    palette,
    store,
  })

  /* 2) 매장 정보 */
  const infoRows = storeInfoRows(c)
  if (infoRows.length) {
    cards.push({
      id: 'info',
      kind: 'info',
      kindLabel: '매장정보',
      badge: '01 매장 정보',
      title: '어디에 있나요',
      subtitle: store,
      rows: infoRows,
      footer,
      palette,
      store,
    })
  }

  /* 3) 메뉴·가격 — 자료가 있을 때만 */
  const menus = menuRows(c)
  if (menus.length) {
    cards.push({
      id: 'menu',
      kind: 'menu',
      kindLabel: '메뉴가격',
      badge: '02 메뉴·가격',
      title: '뭐가 얼마예요',
      subtitle: store,
      rows: menus,
      footer,
      palette,
      store,
    })
  }

  /* 4) 방문 전 체크 — 내용이 있을 때만 */
  const checks = visitCheckItems(c)
  if (checks.length) {
    cards.push({
      id: 'check',
      kind: 'check',
      kindLabel: '방문체크',
      badge: '03 방문 전 체크',
      title: '가기 전에 알아두세요',
      subtitle: store,
      rows: checks.map((text) => ({ label: '', value: text })),
      footer,
      palette,
      store,
    })
  }

  return cards
}

/** 저장 파일 이름 — 01_표지_상호.png … */
export function summaryCardFileName(card, index = 0) {
  const safe = String(card?.store || '리뷰')
    .replace(/[\\/:*?"<>|\s]/g, '')
    .trim()
    .slice(0, 14)
  return `${pad2(index + 1)}_${card?.kindLabel || '정리'}_${safe || '리뷰'}.png`
}

/* ------------------------------------------------------------------ */
/* 캔버스 그리기                                                       */
/* ------------------------------------------------------------------ */

const roundRectPath = (ctx, x, y, w, h, r) => {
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

function fitFont(ctx, text, { maxWidth, max, min, weight }) {
  for (let size = max; size >= min; size -= 1) {
    ctx.font = `${weight} ${size}px ${FONT}`
    if (ctx.measureText(text).width <= maxWidth) return size
  }
  return min
}

function wrapToLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width <= maxWidth || !cur) cur = next
    else {
      lines.push(cur)
      cur = w
      if (lines.length >= maxLines) break
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1]
    while (last.length > 2 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[maxLines - 1] = `${last}…`
  }
  return lines
}

/** 카드 한 장을 800×800 캔버스에 그린다. */
export function drawSummaryCard(ctx, card, size = CARD_SIZE) {
  if (!ctx || !card) return
  const p = card.palette || CARD_PALETTES.food
  const S = size
  const PAD = Math.round(S * 0.075)
  ctx.save()
  ctx.clearRect(0, 0, S, S)

  // 배경
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, S, S)

  // 바깥 둥근 테두리 + 안쪽 점선 테두리
  ctx.strokeStyle = p.line
  ctx.lineWidth = Math.max(2, S * 0.004)
  roundRectPath(ctx, S * 0.035, S * 0.035, S * 0.93, S * 0.93, S * 0.035)
  ctx.stroke()
  if (ctx.setLineDash) ctx.setLineDash([S * 0.012, S * 0.01])
  ctx.strokeStyle = p.line
  ctx.lineWidth = Math.max(1, S * 0.0025)
  roundRectPath(ctx, S * 0.052, S * 0.052, S * 0.896, S * 0.896, S * 0.025)
  ctx.stroke()
  if (ctx.setLineDash) ctx.setLineDash([])

  // 상단 빨간 알약 배지
  ctx.font = `700 ${Math.round(S * 0.03)}px ${FONT}`
  const badgeText = String(card.badge || '')
  const badgeW = Math.min(S - PAD * 2, ctx.measureText(badgeText).width + S * 0.055)
  const badgeH = S * 0.06
  ctx.fillStyle = p.badge
  roundRectPath(ctx, PAD, PAD, badgeW, badgeH, badgeH / 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(badgeText, PAD + S * 0.027, PAD + badgeH / 2 + 1)

  const innerW = S - PAD * 2
  ctx.textBaseline = 'alphabetic'

  if (card.kind === 'cover') {
    // 큰 제목 2줄
    let ty = S * 0.3
    const lines = card.titleLines || splitTitleLines(card.title)
    const size1 = fitFont(ctx, lines[0] || '', { maxWidth: innerW, max: Math.round(S * 0.085), min: Math.round(S * 0.045), weight: 800 })
    ctx.fillStyle = p.ink
    ctx.font = `800 ${size1}px ${FONT}`
    lines.forEach((line, i) => {
      ctx.fillText(line, PAD, ty + i * size1 * 1.22)
    })
    let y = ty + (lines.length - 1) * size1 * 1.22 + S * 0.075
    // 핵심 한 줄 (빨간 글씨)
    if (card.core) {
      const fs = fitFont(ctx, card.core, { maxWidth: innerW, max: Math.round(S * 0.045), min: Math.round(S * 0.026), weight: 700 })
      ctx.fillStyle = p.badge
      ctx.font = `700 ${fs}px ${FONT}`
      ctx.fillText(card.core, PAD, y)
      y += S * 0.06
    }
    // 남색 박스 (흰 2~3줄)
    const boxTop = Math.max(y + S * 0.02, S * 0.57)
    const boxH = S * 0.9 - boxTop - S * 0.09
    ctx.fillStyle = p.navy
    roundRectPath(ctx, PAD, boxTop, innerW, boxH, S * 0.022)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    const boxFs = Math.round(S * 0.03)
    const boxLines = (card.boxLines || []).slice(0, 3)
    const lineH = boxFs * 1.7
    const startY = boxTop + boxH / 2 - ((boxLines.length - 1) * lineH) / 2 + boxFs * 0.35
    boxLines.forEach((line, i) => {
      const fs = fitFont(ctx, line, { maxWidth: innerW - S * 0.08, max: boxFs, min: Math.round(S * 0.022), weight: 600 })
      ctx.font = `600 ${fs}px ${FONT}`
      ctx.fillText(line, PAD + S * 0.04, startY + i * lineH)
    })
  } else {
    // 큰 제목
    const fs = fitFont(ctx, card.title || '', { maxWidth: innerW, max: Math.round(S * 0.06), min: Math.round(S * 0.036), weight: 800 })
    ctx.fillStyle = p.ink
    ctx.font = `800 ${fs}px ${FONT}`
    ctx.fillText(card.title || '', PAD, S * 0.2)
    let y = S * 0.27
    if (card.subtitle) {
      ctx.fillStyle = p.muted
      ctx.font = `600 ${Math.round(S * 0.028)}px ${FONT}`
      ctx.fillText(card.subtitle, PAD, y)
      y += S * 0.05
    }

    if (card.kind === 'menu' && Array.isArray(card.rows)) {
      // 표 — 남색 헤더 + 줄무늬 + 마지막 강조 행은 노란 배경
      const tableH = S * 0.045
      ctx.fillStyle = p.navy
      roundRectPath(ctx, PAD, y, innerW, tableH * 1.3, S * 0.012)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = `700 ${Math.round(S * 0.026)}px ${FONT}`
      ctx.fillText('메뉴', PAD + S * 0.025, y + tableH * 0.98)
      ctx.textAlign = 'right'
      ctx.fillText('가격', PAD + innerW - S * 0.025, y + tableH * 0.98)
      ctx.textAlign = 'left'
      y += tableH * 1.3
      const rowH = Math.min(S * 0.075, (S * 0.9 - y - S * 0.085) / Math.max(1, card.rows.length))
      card.rows.forEach((row, i) => {
        const ry = y + i * rowH
        ctx.fillStyle = i === card.rows.length - 1 ? '#fff1b8' : i % 2 ? p.soft : '#ffffff'
        ctx.fillRect(PAD, ry, innerW, rowH)
        ctx.strokeStyle = p.line
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(PAD, ry + rowH)
        ctx.lineTo(PAD + innerW, ry + rowH)
        ctx.stroke()
        const nameSize = fitFont(ctx, row.name, { maxWidth: innerW * 0.64, max: Math.round(S * 0.03), min: Math.round(S * 0.022), weight: 600 })
        ctx.fillStyle = p.ink
        ctx.font = `600 ${nameSize}px ${FONT}`
        ctx.fillText(row.name, PAD + S * 0.025, ry + rowH * 0.64)
        if (row.price) {
          const priceSize = fitFont(ctx, row.price, { maxWidth: innerW * 0.28, max: Math.round(S * 0.03), min: Math.round(S * 0.022), weight: 700 })
          ctx.fillStyle = i === card.rows.length - 1 ? p.badge : p.accent
          ctx.font = `700 ${priceSize}px ${FONT}`
          ctx.textAlign = 'right'
          ctx.fillText(row.price, PAD + innerW - S * 0.025, ry + rowH * 0.64)
          ctx.textAlign = 'left'
        }
      })
    } else {
      // 라벨(빨강) + 내용 / 점선 목록
      const rows = card.rows || []
      const maxBottom = S * 0.9 - S * 0.075
      const rowGap = Math.min(S * 0.1, (maxBottom - y) / Math.max(1, rows.length))
      rows.forEach((row, i) => {
        const ry = y + i * rowGap
        if (row.label) {
          ctx.fillStyle = p.badge
          ctx.font = `700 ${Math.round(S * 0.024)}px ${FONT}`
          ctx.fillText(row.label, PAD, ry)
          const valueLines = wrapToLines(ctx, row.value, innerW - S * 0.02, 1)
          ctx.fillStyle = p.ink
          ctx.font = `600 ${Math.round(S * 0.03)}px ${FONT}`
          ctx.fillText(valueLines[0] || '', PAD, ry + S * 0.04)
        } else {
          // 불릿 줄
          ctx.fillStyle = p.badge
          ctx.beginPath()
          ctx.arc(PAD + S * 0.012, ry - S * 0.008, S * 0.009, 0, Math.PI * 2)
          ctx.fill()
          const lines = wrapToLines(ctx, row.value, innerW - S * 0.045, 2)
          ctx.fillStyle = p.ink
          ctx.font = `600 ${Math.round(S * 0.03)}px ${FONT}`
          lines.forEach((line, k) => ctx.fillText(line, PAD + S * 0.04, ry + k * S * 0.04))
        }
        if (i < rows.length - 1) {
          ctx.strokeStyle = p.line
          ctx.lineWidth = Math.max(1, S * 0.002)
          if (ctx.setLineDash) ctx.setLineDash([S * 0.008, S * 0.008])
          ctx.beginPath()
          ctx.moveTo(PAD, ry + rowGap - S * 0.022)
          ctx.lineTo(PAD + innerW, ry + rowGap - S * 0.022)
          ctx.stroke()
          if (ctx.setLineDash) ctx.setLineDash([])
        }
      })
    }
  }

  // 하단 푸터 (확인일·출처)
  const fText = card.footer || ''
  const fSize = fitFont(ctx, fText, { maxWidth: innerW, max: Math.round(S * 0.022), min: Math.round(S * 0.015), weight: 500 })
  ctx.fillStyle = p.muted
  ctx.font = `500 ${fSize}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(fText, S / 2, S * 0.93)
  ctx.textAlign = 'left'
  ctx.restore()
}

/** 화면 미리보기용 — card 하나를 캔버스에 그린다 (브라우저에서만) */
export function paintSummaryCard(canvas, card) {
  if (!canvas || !card) return
  if (canvas.width !== CARD_SIZE) canvas.width = CARD_SIZE
  if (canvas.height !== CARD_SIZE) canvas.height = CARD_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  drawSummaryCard(ctx, card, CARD_SIZE)
}
