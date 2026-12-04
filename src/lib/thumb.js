import { industryLabel } from './templates.js'

// 3단 썸네일 문구를 캠페인 정보에서 자동으로 만든다.
// 사용자가 직접 넣은 값이 있으면 그 값이 우선이고, 빈 칸만 여기서 채운다.

const NOISE_RE = /(체험단|모집|후기|리뷰|선정|안내|공고|이벤트|협찬|업체|방문형|배송형)/g

const cut = (text, max) => {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  const sliced = t.slice(0, max - 1)
  const atSpace = sliced.lastIndexOf(' ')
  return `${(atSpace > max * 0.55 ? sliced.slice(0, atSpace) : sliced).trim()}…`
}

export function cleanStoreName(raw, address = '') {
  let s = String(raw || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(NOISE_RE, ' ')
    .replace(/^[\s\-–—|·:：]+|[\s\-–—|·:：]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  // 주소에 나온 지역명(포항시 → 포항)을 상호 앞에서 떼어 낸다.
  const regions = (String(address || '').match(/[가-힣]{2,5}(?:시|군|구)/g) || []).map((r) =>
    r.replace(/(시|군|구)$/, '')
  )
  for (const region of regions) {
    if (region.length >= 2 && s.startsWith(region)) {
      const rest = s
        .slice(region.length)
        .replace(/^(시|군|구)?\s*/, '')
        .trim()
      if (rest.length >= 2) {
        s = rest
        break
      }
    }
  }
  return cut(s, 16)
}

function deriveLabel(c) {
  const cond = c.conditions || {}
  const biz = c.business || {}
  const keywords = (cond.keywords || []).filter(Boolean)
  const first = keywords[0]
  if (first && first.length <= 20) return first

  const addr = [biz.address, cond.place].filter(Boolean).join(' ')
  const city =
    (addr.match(/([가-힣]{2,4})(?:시|군)\s/) || [])[1] ||
    (addr.match(/([가-힣]{2,4})구\s/) || [])[1] ||
    ''
  const source = `${biz.name || ''} ${c.name || ''} ${keywords.join(' ')}`
  let kind = industryLabel(c.industry)
  if (c.industry === 'food') kind = /카페|디저트|베이커리/.test(source) ? '카페' : '맛집'
  if (c.industry === 'beauty') kind = /네일/.test(source) ? '네일' : /피부|에스테틱/.test(source) ? '피부관리' : '뷰티'
  if (c.industry === 'party') kind = /숙소|펜션|글램핑|호텔|스테이/.test(source) ? '숙소' : '파티룸'
  if (c.industry === 'product') kind = ''
  if (c.industry === 'edu') kind = /교습소/.test(source) ? '교습소' : '학원'
  if (c.industry === 'shop') kind = '매장'

  return cut([city, kind].filter(Boolean).join(' '), 20)
}

function clausesFromTitle(title) {
  const t = String(title || '').trim()
  if (!t) return []
  return t
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function deriveHook(c) {
  const cond = c.conditions || {}
  const biz = c.business || {}
  const store = cleanStoreName(biz.name || c.name, biz.address || cond.place)

  // 1) 원고 제목 뒷부분 — "지역 매장명, 오늘은 여기서 이걸 먹었어요"
  const parts = clausesFromTitle(c.draft?.title)
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i].replace(/^(그리고|그런데|그래서)\s+/, '').trim()
    if (p.length >= 4 && p.length <= 26 && p !== store) return p
  }

  // 2) 제공 내역 — "파티룸 프라이빗 룸 3시간 이용 (4인 기준) + 생일 데코 세팅"
  if (cond.provide) {
    const p = String(cond.provide)
      .split(/[+·]/)[0]
      .replace(/\([^)]*\)/g, '')
      .trim()
    if (p.length >= 4) return cut(p, 26)
  }

  // 3) 방문 메모 첫 줄 — "- 4명이서 방문, 룸 넓고 조용했음"
  if (c.memo) {
    const line = String(c.memo)
      .split('\n')
      .map((l) => l.replace(/^[\s\-•·*]+/, '').trim())
      .find((l) => l.length >= 4)
    if (line) return cut(line.split(',')[0].trim(), 26)
  }

  // 4) 제목이 길면 첫 절을 잘라서
  if (parts.length) return cut(parts[parts.length - 1], 26)
  return ''
}

export function deriveThumb(c) {
  const cond = c?.conditions || {}
  const biz = c?.business || {}
  return {
    label: deriveLabel(c || {}),
    store: cleanStoreName(biz.name || c?.name, biz.address || cond.place),
    hook: deriveHook(c || {}),
  }
}

// 자동값과 직접 입력값을 합친 것 — 화면·미리보기가 실제로 그리는 값
export function effectiveThumb(c) {
  const auto = deriveThumb(c)
  const t = c?.thumb || {}
  return {
    label: String(t.label || '').trim() || auto.label,
    store: String(t.store || '').trim() || auto.store,
    hook: String(t.hook || '').trim() || auto.hook,
    dark: t.dark ?? 1,
    auto,
    filled: {
      label: !String(t.label || '').trim(),
      store: !String(t.store || '').trim(),
      hook: !String(t.hook || '').trim(),
    },
  }
}
