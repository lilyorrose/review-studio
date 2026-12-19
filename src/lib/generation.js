import { useCallback, useState } from 'react'
import { useApp } from '../context.js'
import { generateDraft, generateFree } from './api.js'
import { buildPrompt, splitDraft } from './prompt.js'
import { buildFreePrompt } from './freePrompt.js'
import { buildQuickDraft } from './quickdraft.js'
import { kindOf } from './quickdraft.js'
import { nomemoBlocks } from './nomemo.js'
import { longTailFirstLine } from './checks.js'
import { lengthChars } from './length.js'
import { isStrongMetaTalk } from './metaTalk.js'
import { mergeTitleCandidates } from './titleGen.js'
import { applyHeadingCount, headingCountValue } from './headings.js'

/* ------------------------------------------------------------------ */
/* AI 결과 보정 — 형식 장치(3줄 요약·쳌 정보·좋은 점/아쉬운 점)는           */
/* AI가 빠뜨려도 코드가 내장 생성기의 블록으로 채운다.                      */
/* ------------------------------------------------------------------ */

// 내장 생성기 결과에서 '■ 제목'부터 다음 ■·[사진] 전까지 한 블록만 떼어 낸다.
function blockFrom(text, startRe) {
  const lines = String(text || '').split('\n')
  const i = lines.findIndex((l) => startRe.test(l))
  if (i < 0) return ''
  const out = [lines[i]]
  for (let j = i + 1; j < lines.length; j += 1) {
    const l = lines[j]
    if (/^\s*■/.test(l)) break
    if (/^\s*\[(사진|동영상|지도|해시태그|배너)/.test(l)) break
    out.push(l)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

// 도입(인사 + 롱테일) 뒤에 블록을 끼워 넣는다.
function insertAfterIntro(body, block) {
  const paras = String(body || '').split(/\n\s*\n/)
  if (paras.length <= 1) return `${String(body || '').trim()}\n\n${block}`
  const at = Math.min(2, paras.length)
  paras.splice(at, 0, block)
  return paras.join('\n\n')
}

// 내장 생성기 본문에서 ■ 소제목으로 시작하는 블록을 모두 떼어 낸다. (소제목 줄이 기준)
function blocksFrom(text) {
  const lines = String(text || '').split('\n')
  const blocks = []
  let cur = null
  lines.forEach((l) => {
    if (/^\s*■/.test(l)) {
      if (cur) blocks.push(cur.join('\n').trim())
      cur = [l]
      return
    }
    if (!cur) return
    if (/^\s*\[(사진|동영상|지도|해시태그|배너)/.test(l)) return
    cur.push(l)
  })
  if (cur) blocks.push(cur.join('\n').trim())
  return blocks.filter(Boolean)
}

// 공백 제외 글자 수 (사진·지도 자리 제외)
const noSpaceChars = (text) =>
  String(text || '')
    .replace(/^\[(사진|동영상|지도|배너)[^\]]*\]\s*.*$/gm, '')
    .replace(/\s/g, '').length

// 같은 자리를 두 번 만들지 않기 위한 개념 표 — [이름, 그 자리를 알아보는 정규식]
const CONCEPTS = [
  ['summary', /3\s*줄\s*요약/],
  ['pros', /좋은\s*점과\s*아쉬운|^\s*■?\s*좋은\s*점\s*$|좋았던\s*점/],
  ['review', /총평/],
  ['place', /위치/],
  ['menu', /(메뉴와\s*가격|시술\s*메뉴|규모|시설|이용\s*안내)/],
  ['recommend', /추천하는\s*이유|추천해요/],
]

// 마무리 소제목·지도 바로 앞에 블록을 끼워 넣는다. (좋은 점 블록이 있으면 그 앞)
function insertBeforeClosing(body, block) {
  const text = String(body || '')
  const spots = [
    text.search(/\n\s*■[^\n]*좋은\s*점/),
    text.search(/\n\s*■[^\n]*총평/),
    text.search(/\n\s*\[지도\]/),
    text.search(/\n\s*\[해시태그\]/),
  ].filter((i) => i >= 0)
  if (spots.length) {
    const at = Math.min(...spots)
    return `${text.slice(0, at).replace(/\s+$/, '')}\n\n${block}\n${text.slice(at).replace(/^\s+/, '\n')}`.replace(/\n{3,}/g, '\n\n')
  }
  return `${text.replace(/\s+$/, '')}\n\n${block}`
}

// 인사 문단 바로 뒤에 한 문단을 끼워 넣는다.
function insertAfterGreeting(body, block) {
  const paras = String(body || '').split(/\n\s*\n/)
  const i = paras.findIndex((p) => /^\s*(안녕하세요|반갑습니다|이 글에서는)/.test(p.trim()))
  const at = i >= 0 ? i + 1 : Math.min(2, paras.length)
  paras.splice(at, 0, block)
  return paras.join('\n\n')
}

// 인사 뒤 첫 문단이 롱테일 문장이면 그 문단을 바꾸고, 아니면 한 줄 끼워 넣는다.
function replaceLongtail(body, line) {
  const paras = String(body || '').split(/\n\s*\n/)
  const i = paras.findIndex((p) => /^\s*(안녕하세요|반갑습니다|이 글에서는)/.test(p.trim()))
  const target = i >= 0 ? i + 1 : Math.min(2, paras.length)
  const cur = (paras[target] || '').trim()
  if (cur && cur.length < 120 && /(다녀|후기|방문)/.test(cur) && !cur.startsWith('■')) {
    paras[target] = line
    return paras.join('\n\n')
  }
  paras.splice(target, 0, line)
  return paras.join('\n\n')
}

export function ensureDevices(body, campaign) {
  let out = String(body || '')
  if (!out.trim()) return out
  const q = buildQuickDraft(campaign)
  const builtin = q.body || ''
  const cond = campaign?.conditions || {}

  // 1) 공정위 문구 — AI가 원문을 그대로 붙였거나 빠뜨렸으면 코드가 다시 만든 문장으로 바꾼다.
  if (cond.needFairTrade !== false) {
    const fairLine = (builtin.split('\n')[0] || '').trim()
    if (/제공받아 작성했습니다/.test(fairLine)) {
      const lines = out.split('\n')
      const at = lines.findIndex((l) => /제공받아\s*작성했습니다/.test(l))
      if (at < 0) out = `${fairLine}\n\n${out}`
      else lines[at] = fairLine
      if (at >= 0) out = lines.join('\n')
    }
  }

  // 2) 3줄 요약 + ✔ 매장 정보
  const checks = (out.match(/^\s*✔/gm) || []).length
  if (!/3\s*줄\s*요약/.test(out) || checks < 3) {
    const block = blockFrom(builtin, /^■\s*✅?\s*3\s*줄\s*요약/)
    if (block) out = insertAfterIntro(out, block)
  }

  // 3) 좋은 점 1·2·3 / 아쉬운 점 1
  if (!/좋은\s*점과\s*아쉬운\s*점/.test(out)) {
    const block = blockFrom(builtin, /^■\s*✅?\s*좋은\s*점/)
    if (block) out = insertBeforeClosing(out, block)
  }

  // 4) 본문 첫 줄 롱테일 문장 — 지역+업종 키워드가 없으면 내장 문장으로 바꾼다.
  if (!longTailFirstLine(out, { region: '', keyword: (cond.keywords || [])[0] || '' }).ok) {
    const line = (builtin.split('\n').find((l) => /다녀와서/.test(l)) || '').trim()
    if (line) out = replaceLongtail(out, line)
  }

  // 5) 동영상·사진 자리 — 조건을 채우지 못했으면 내장 초안의 자리로 채운다.
  if (cond.needVideo && !/^\s*\[(동영상|영상|GIF)/im.test(out)) {
    const video = (builtin.match(/^\[동영상\].*$/m) || [])[0]
    if (video) {
      // 인사 → 롱테일 문장 다음에 영상 자리를 둔다.
      const paras = out.split(/\n\s*\n/)
      const i = paras.findIndex((p) => /^\s*(안녕하세요|반갑습니다|이 글에서는)/.test(p.trim()))
      paras.splice(Math.min(i >= 0 ? i + 2 : 3, paras.length), 0, video)
      out = paras.join('\n\n')
    }
  }
  const photoMin = Number(cond.photoMin) || 0
  if (photoMin > 0) {
    const have = new Set((out.match(/^\[사진\]\s*(.+)$/gm) || []).map((l) => l.replace(/^\[사진\]\s*/, '').trim()))
    const pool = (builtin.match(/^\[사진\]\s*(.+)$/gm) || []).map((l) => l.replace(/^\[사진\]\s*/, '').trim())
    let count = (out.match(/^\[사진\]/gm) || []).length
    const add = []
    for (const label of pool) {
      if (count >= photoMin) break
      if (have.has(label)) continue
      add.push(`[사진] ${label}`)
      count += 1
    }
    // 모자란 사진 자리는 글 끝에 몰아넣지 않고 소제목 사이에 하나씩 나눠 둔다.
    if (add.length) out = spreadPhotos(out, add)
  }

  // 6) 분량 — 목표에 못 미치면 내장 초안의 안내 블록으로 채운다.
  //    소감이 없으면 q.target에 이미 1,500자 하한이 들어 있고, AI가 그보다 짧게 오면
  //    (보통 1,300자 미만) 안내 블록을 목표까지 덧붙인다. 소감이 있으면 고른 길이를 따른다.
  const target = q.target || 0
  const noMemo = !String(campaign?.memo || '').trim()
  const need = noMemo && campaign?.length !== 'short' ? Math.max(target, 1500) : target
  if (need && noSpaceChars(out) < need) {
    const heads = new Set(
      String(out)
        .split('\n')
        .filter((l) => /^\s*■/.test(l))
        .map((l) => l.replace(/\s/g, ''))
    )
    const pool = blocksFrom(builtin)
    let added = 0
    for (const block of pool) {
      if (noSpaceChars(out) >= need || added >= 12) break
      const head = (block.split('\n')[0] || '').replace(/\s/g, '')
      if (!head || heads.has(head)) continue
      // 같은 자리(3줄 요약·위치·메뉴·추천·좋은 점·총평)가 이미 있으면 넣지 않는다.
      const concept = CONCEPTS.find(([, re]) => re.test(block.split('\n')[0] || ''))
      if (concept && concept[1].test(out)) continue
      // 이미 같은 내용이 들어 있으면 건너뛴다.
      const probe = block.split('\n')[1] || ''
      if (probe && probe.length > 12 && String(out).includes(probe.trim())) continue
      out = insertBeforeClosing(out, block)
      heads.add(head)
      added += 1
    }
  }

  // 6-1) 그래도 모자라면(소감이 없을 때) 안내 문장을 새로 만들어 한 문단씩 붙인다.
  if (noMemo && noSpaceChars(out) < need) {
    const guide = nomemoBlocks({
      industry: campaign?.industry || 'food',
      kind: kindOf(campaign?.industry || 'food'),
      name: campaign?.business?.name || campaign?.name || '',
      nameShort: campaign?.business?.name || campaign?.name || '',
      mainKeyword: (campaign?.conditions?.keywords || [])[0] || '',
      biz: campaign?.business || {},
      place: campaign?.placeInfo || null,
      cond: campaign?.conditions || {},
    })
    const reserve = [...guide.sections.flatMap((sec) => sec.sentences), ...(guide.extra || [])]
    const picked = []
    while (reserve.length && noSpaceChars(`${out} ${picked.join(' ')}`) < need && picked.length < 20) {
      const line = reserve.shift()
      if (!line || String(out).includes(line)) continue
      picked.push(line)
    }
    if (picked.length) {
      const paras = []
      for (let i = 0; i < picked.length; i += 2) paras.push(picked.slice(i, i + 2).join(' '))
      // 같은 이름의 소제목이 이미 있으면 새로 만들지 않고 문단만 붙인다.
      const block = /하나\s*더\s*챙기면\s*좋은\s*점/.test(out)
        ? paras.join('\n\n')
        : ['■ ✅ 하나 더 챙기면 좋은 점', '', ...paras].join('\n\n')
      out = insertBeforeClosing(out, block)
    }
  }

  // 7) [구분선] 표시는 화면·복사본에 글자로 남기지 않는다. (소제목 자체가 구분선 역할)
  out = out
    .split('\n')
    .filter((l) => !/^\s*\[구분선\]\s*$/.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return out
}

// 모자란 [사진] 자리를 ■ 소제목 뒤에 하나씩 끼워 넣는다.
function spreadPhotos(body, add) {
  const blocks = String(body || '').split(/\n\s*\n/)
  const out = []
  let k = 0
  blocks.forEach((block) => {
    out.push(block)
    if (k < add.length && /^\s*■/.test(block.trim())) {
      out.push(add[k])
      k += 1
    }
  })
  // 소제목이 모자라 남은 자리는 마무리(지도) 앞에 둔다.
  while (k < add.length) {
    out.push(add[k])
    k += 1
  }
  return out.join('\n\n')
}

// 필수 해시태그(없으면 필수 키워드)를 결과 해시태그에 빠짐없이 채운다.
function ensureHashtags(hashtags, campaign) {
  const cond = campaign?.conditions || {}
  const required = (cond.hashtags || []).length
    ? cond.hashtags.map((h) => String(h).replace(/^#/, ''))
    : (cond.keywords || []).map((k) => String(k).replace(/\s+/g, ''))
  const current = String(hashtags || '')
  const missing = required.filter((r) => r && !current.includes(`#${r}`))
  if (!missing.length) return current
  return [current, ...missing.map((m) => `#${m}`)].filter(Boolean).join(' ').trim()
}

// AI 결과 정리: 본문에 섞인 '게시 전 확인'·중복 매장 정보 블록을 지우고, 앞 내용과 거의 같은 소제목 구간을 덜어 낸다.
function tidyAiBody(input, campaign) {
  let t = String(input || '').replace(/물물회/g, '물회')
  // 공정위 문구는 AI가 쓴 문장을 믿지 않고, 업체명과 정리한 제공 내역으로 코드가 다시 만든다.
  {
    const biz = String((campaign && campaign.business && campaign.business.name) || (campaign && campaign.name) || '').trim()
    const items = String((campaign && campaign.conditions && campaign.conditions.provide) || '')
      .replace(/\d[\d,]*\s*원/g, ' ')
      .replace(/합\s*\S*\s*이용권/g, ' ')
      .replace(/음료\s*(\d+)\s*(개)?/g, '음료$1개')
      .split(/[\s,+·★]+/)
      .filter(Boolean)
      .map((x) => x.replace(/^음료(\d+)개$/, '음료 $1개'))
    if (biz && items.length) {
      const prov = items.join(', ')
      const code = prov.charCodeAt(prov.length - 1) - 0xac00
      const jo = code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를'
      t = t.replace(/^이 포스팅은 .*$/m, '이 포스팅은 ' + biz + '에서 ' + prov + jo + ' 제공받아 작성했습니다.')
    }
  }
  // 필수 키워드를 \"찾는 분\"처럼 말하는 검색 광고투 문장은 지운다.
  {
    const kws = ((campaign && campaign.conditions && campaign.conditions.keywords) || []).map((k) => String(k).trim()).filter(Boolean)
    if (kws.length) {
      const TRIG = /찾는 분|찾아보는|찾으시는|참고할|참고가|궁금해 방문|방문하신 분|접하고|표현을|분이라면|살펴보며/
      const SENT_END = /[요다죠까네!?.~)\]]$/
      const src = t.split('\n')
      const keep = []
      for (let i = 0; i < src.length; i += 1) {
        const l = src[i]
        const flat = l.replace(/\s+/g, ' ')
        if (!/^\s*(■|\[|[\p{Extended_Pictographic}])/u.test(l) && kws.some((k) => flat.includes(k)) && TRIG.test(flat)) {
          // 이 문장이 끝날 때까지(요·다로 끝나는 줄까지) 함께 지운다.
          let j = i
          while (j < src.length && src[j].trim() !== '' && !SENT_END.test(src[j].trim())) j += 1
          i = j
          continue
        }
        keep.push(l)
      }
      t = keep.join('\n')
      t = t.replace(/\n[^\n]*표현을 접하고[^\n]*\n[^\n]*\n[^\n]*(?=\n)/g, '')
    }
  }
  t = t.replace(/\n[ \t]*(\[구분선\][ \t]*\n)?[ \t]*■[^\n]*게시 전 확인[\s\S]*?(?=\n[ \t]*\[구분선\]|\n[ \t]*\[해시태그\]|\n[ \t]*확인 필요\s*:|$)/, '\n')
  t = t.replace(/\n[ \t]*\[매장 정보\][\s\S]*?(?=\n[ \t]*\[해시태그\]|\n[ \t]*확인 필요\s*:|$)/, '\n')
  // 문단 끝이 조사로 끊긴 미완성 줄("맛과 식감에 대한 자세한 평가는")은 지운다.
  {
    const ls0 = t.split('\n')
    t = ls0
      .filter((l, i) => {
        const next = ls0[i + 1]
        const endOfPara = next === undefined || next.trim() === ''
        if (!endOfPara) return true
        const s = l.trim()
        if (s.length < 6 || /^[\[■#(\-]/.test(s) || /^[\p{Extended_Pictographic}]/u.test(s)) return true
        return !(/[은는이가을를의에와과도]$/.test(s) || /(이나|거나|하며|으며|는데|지만|하고|해서)$/.test(s))
      })
      .join('\n')
  }
  // 본문 문장 안에 남은 [확인 필요] 표시는 지우고(아이콘 정보 줄은 그대로), 확인 안내는 문장으로만 남긴다.
  t = t
    .split('\n')
    .map((l) => (/^\s*[\p{Extended_Pictographic}]/u.test(l) ? l : l.replace(/\s*\[확인 필요\]라?\s*/g, ' ').replace(/[ \t]+$/, '')))
    .join('\n')
  t = t.replace(/\n\[구분선\]\n\n■ [^\n]*이런 분[^\n]*\n[\s\S]*?(?=\n\[구분선\]\n)/, '')
  const tagAt = t.search(/\n[ \t]*\[해시태그\]/)
  const head = tagAt >= 0 ? t.slice(0, tagAt) : t
  const tail = tagAt >= 0 ? t.slice(tagAt) : ''
  const chunks = head.split(/\n[ \t]*\[구분선\][ \t]*(?=\n)/)
  const grams = (s) => {
    const x = s.split('\n').filter((l) => !/^\s*(\[|사진\s*:|[🏠📍☎️⏰🔒🅿️📌💰])/u.test(l)).join('').replace(/\s/g, '')
    const set = new Set()
    for (let i = 0; i + 3 <= x.length; i += 1) set.add(x.slice(i, i + 3))
    return set
  }
  const seen = []
  const kept = chunks.filter((c, i) => {
    if (i < 2) { seen.push(grams(c)); return true }
    const g = grams(c)
    const dup = seen.some((o) => {
      let hit = 0
      g.forEach((k) => { if (o.has(k)) hit += 1 })
      return g.size > 30 && hit / g.size > 0.3
    })
    if (!dup) seen.push(g)
    return !dup
  })
  return finishFormat(kept.join('\n[구분선]\n')) + tail
}

// 소제목 앞 구분선, 소제목 뒤 빈 줄, 지도는 글 맨 끝 — AI가 빠뜨려도 코드가 맞춘다.
function finishFormat(input) {
  const lines = String(input || '').split('\n')
  let map = ''
  const body = lines.filter((l) => {
    if (/^\s*\[지도\]/.test(l)) {
      map = map || l.trim()
      return false
    }
    return true
  })
  const out = []
  body.forEach((l, i) => {
    if (/^\s*■/.test(l)) {
      let j = out.length - 1
      while (j >= 0 && out[j].trim() === '') j -= 1
      if (!(j >= 0 && /^\s*\[구분선\]/.test(out[j]))) {
        if (out.length && out[out.length - 1].trim() !== '') out.push('')
        out.push('[구분선]')
        out.push('')
      }
      out.push(l)
      if ((body[i + 1] || '').trim() !== '') out.push('')
      return
    }
    out.push(l)
  })
  let text = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '')
  if (map) text += '\n\n' + map
  return text
}

// 1단계 '바로 만들기'와 2단계 '다시 쓰기'가 같은 규칙으로 초안을 담도록 모아 둔다.
export function useGeneration() {
  const { campaign, state, patch, showToast } = useApp()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const settings = state.settings || {}
  const provider = settings.provider
  const key = provider === 'anthropic' ? settings.anthropicKey : settings.openaiKey
  const model = provider === 'anthropic' ? settings.anthropicModel : settings.openaiModel
  const canGenerate = provider !== 'none' && Boolean(key)

  // AI 결과를 제목·본문·해시태그(+부가 산출물)로 나눠 담는다.
  const apply = useCallback(
    (text, { goComplete = true, campaignOverride = null } = {}) => {
      const c = campaignOverride || campaign
      // 작성 과정 설명·사진 교체 안내처럼 글에 남으면 안 되는 줄은 지우고, 줄 끝 공백을 정리한다.
      const META = /주세요\.?$|가려\s*주세요|적지(는)?\s*않|본문에는 적지|확인하지 못해|영업시간으로 적지|않을게요|기록하지|옮기지 않|적어둘게요|제 경험으로만|직접 겪은 일이 아니|메모에 (남기지|없)|덧붙이지|다듬을 부분/
      text = String(text || '')
        .split('\n')
        // 작성 과정 문장(브리프·제공된 자료·확인되지 않음)이 한 줄을 다 차지하면 지운다. (검수 패널에서도 다시 알려 준다)
        .filter((l) => !(l.trim() && !/^\s*\[/.test(l) && isStrongMetaTalk(l) && !/\d[\d,]*\s*(원|시|분)/.test(l)))
        .map((l) => l.replace(/[ \t]+$/, ''))
        .filter((l) => !(/^\s*사진\s*:/.test(l) && META.test(l)) && !(META.test(l) && !/^\s*\[/.test(l) && /적지|못해|영업시간으로|않을게요|기록하지|옮기지|적어둘게요|제 경험으로만|겪은 일이|메모에|덧붙이지|다듬을 부분/.test(l)))
        .join('\n')
      text = tidyAiBody(text, c)
      text = ensureDevices(text, c)
      // 소제목 개수 칩 — 고른 개수보다 많으면 넘치는 소제목 표시만 벗겼다(내용은 그대로)
      text = applyHeadingCount(text, headingCountValue(c))
      const parts = splitDraft(text)
      if (!parts.body && !parts.title) {
        showToast('나눌 내용이 없어요. 결과를 붙여넣어 주세요.')
        return false
      }
      // 제목 25자 자동 추천 — AI 후보와 규칙 5안을 합쳐 1순위(추천)를 자동으로 제목에 넣는다.
      const mergedTitles = mergeTitleCandidates(c, [parts.title, ...(parts.titleCandidates || [])].filter(Boolean))
      patch((prev) => ({
        draft: {
          ...prev.draft,
          title: mergedTitles[0] || parts.title || prev.draft.title,
          body: parts.body || prev.draft.body,
          hashtags: parts.hashtags ? ensureHashtags(parts.hashtags, c) : prev.draft.hashtags,
          titleCandidates: mergedTitles.length ? mergedTitles : prev.draft.titleCandidates,
        },
        extras: {
          receipt: parts.receipt || prev.extras.receipt,
          clip: parts.clip || prev.extras.clip,
          caption: parts.caption || prev.extras.caption,
          thread: parts.thread || prev.extras.thread,
          tips: parts.tips || prev.extras.tips,
          postCheck: parts.postCheck || prev.extras.postCheck,
          checkList: parts.checkList || prev.extras.checkList || '',
        },
        ...(goComplete ? { step: 2 } : {}),
      }))
      return true
    },
    [patch, showToast, campaign]
  )

  const generate = useCallback(
    async (promptOverride, { goComplete = true, campaignOverride = null } = {}) => {
      const c = campaignOverride || campaign
      setError('')
      setLoading(true)
      try {
        // 내 키가 있으면 전체 프롬프트, 없으면 무료 AI용 짧은 지시문을 쓴다.
        const usePrompt =
          typeof promptOverride === 'string'
            ? promptOverride
            : canGenerate
            ? buildPrompt({ campaign: c, settings: state.settings, voice: state.voice })
            : buildFreePrompt(c)
        const { text } = canGenerate
          ? await generateDraft({ provider, key, model, prompt: usePrompt })
          : await generateFree({
              prompt: usePrompt,
              maxTokens: 3200,
              onWait: (sec) =>
                showToast(`무료 AI가 쉬는 시간이에요. ${sec}초 뒤 자동으로 다시 시도해요.`, 'info'),
            })
        const ok = apply(text, { goComplete, campaignOverride: c })
        if (ok) showToast('초안을 만들었어요. 2단계에서 검수하고 썸네일까지 마무리하세요.')
        return ok
      } catch (err) {
        setError(err.message || '생성하지 못했어요.')
        return false
      } finally {
        setLoading(false)
      }
    },
    [campaign, state.settings, state.voice, canGenerate, provider, key, model, apply, showToast]
  )

  return { loading, error, setError, canGenerate, provider, model, generate, apply }
}
