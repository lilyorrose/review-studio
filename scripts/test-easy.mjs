// 리뷰 스튜디오 '쉬운 기능' 업그레이드 시험 (2026-12-19)
// 실행: node scripts/test-easy.mjs
//
// 확인하는 것
//  A. 예시로 바로 채우기 — 업종별 예시 3종 순환·입력칸 채움·빠른 초안 즉시 생성
//  B. 말투 칩 — 친근한 ~요체 / 발랄한 수다체 / 담백한 ~다체 / 전문가 톤 (프롬프트·내장 생성기)
//  C. 글 길이 칩 — 짧게 1,000자+ / 보통 1,500자+ / 자세하게 2,000자+
//  D. 소제목 개수 칩 — 자동 / 4개 / 5개 / 6개 (개수 맞춤·내용 보존·프롬프트 반영)
//  E. 홍보 모드 [선택] 소제목별 AI 그림 프롬프트 — 비율·같은 사람·같은 장소 유지
//  F. 결과 화면 편의 — 제목 25자 배지·공백 포함/제외 글자수·한 번에 복사 버튼
//  G. 화면 그리기 — Studio·QuickStart·Step1·PromoStep1·Step2 가 오류 없이 그려진다
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

import { newCampaign, normalizeState, defaultState, withCampaignPatch, emptyConditions } from '../src/lib/store.js'
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import { buildPrompt } from '../src/lib/prompt.js'
import { buildFreePrompt } from '../src/lib/freePrompt.js'
import { buildPromoDraft, buildPromoPrompt } from '../src/lib/promo.js'
import { countChars, countHeadings, titleInfo } from '../src/lib/checks.js'
import { LENGTH_PRESETS, lengthChipLabel } from '../src/lib/length.js'
import {
  HEADING_COUNT_OPTIONS,
  headingCountValue,
  applyHeadingCount,
} from '../src/lib/headings.js'
import { VOICE_STYLES, DEFAULT_VOICE, voiceStyle, applyVoiceStyle } from '../src/lib/voiceStyle.js'
import { DEMO_EXAMPLES, nextDemoIndex, demoExampleAt, demoFillPatch } from '../src/lib/demoExamples.js'
import {
  buildImagePrompts,
  headingsOfDraft,
  imagePromptsText,
  IMAGE_RATIOS,
  ratioPhrase,
} from '../src/lib/imagePrompt.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

let pass = 0
const results = []
async function check(name, fn) {
  try {
    await fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

/* ------------------------------------------------------------------ */
/* 시험 자료                                                           */
/* ------------------------------------------------------------------ */

const baseReview = (patch = {}) =>
  newCampaign({
    id: 'ez1',
    name: '포항 맛집',
    mode: 'review',
    industry: 'food',
    business: {
      name: '영일대 바다물회',
      address: '경북 포항시 북구 해안로 21',
      phone: '054-251-0000',
      hours: '매일 11:00~21:00',
      holiday: '매주 화요일',
      parking: '건물 뒤 2시간 무료',
      menus: '물회 15,000원 · 오징어통숙회 22,000원',
    },
    conditions: {
      ...emptyConditions(),
      keywords: ['포항 물회', '영일대 맛집'],
      hashtags: ['#포항물회', '#영일대맛집'],
      minChars: 1000,
      photoMin: 15,
      needFairTrade: true,
      needMap: true,
      provide: '물회 2인 세트',
    },
    memo: '- 오빠랑 주말 점심에 방문\n- 물회 국물이 시원하고 새콤했음\n- 창가 자리에서 바다가 보여서 좋았음',
    ...patch,
  })

const promoCampaign = (patch = {}) =>
  newCampaign({
    id: 'ezp1',
    name: '양덕 국어교습소',
    mode: 'promo',
    industry: 'edu',
    promo: { owner: '양덕 국어교습소 원장', kind: 'story', painReviews: '', painOn: false },
    conditions: {
      ...emptyConditions(),
      keywords: ['포항 양덕 국어 교습소'],
      minChars: 1200,
      photoMin: 5,
    },
    business: {
      name: '양덕 국어교습소',
      address: '경북 포항시 북구 양덕동 1234 2층',
      phone: '054-000-0000',
      hours: '평일 15:00~21:00',
      holiday: '일요일',
      parking: '건물 뒤 1시간 무료',
      menus: '중등 국어 주 2회 12만 원',
    },
    memo: '오늘 중2 반에서 아이들이 먼저 질문을 했어. 지난 시험에서 20점 올라서 엄마들이 좋아하셨어. 새로 개설한 저녁반은 4명만 받아',
    ...patch,
  })

/* ------------------------------------------------------------------ */
/* A. 예시로 바로 채우기                                               */
/* ------------------------------------------------------------------ */

await check('A1. 예시는 업종별 3종(맛집·카페·체험)이고 누를 때마다 순환한다', () => {
  assert.equal(DEMO_EXAMPLES.length, 3)
  const labels = DEMO_EXAMPLES.map((e) => e.label).join(' ')
  assert.match(labels, /맛집/)
  assert.match(labels, /카페/)
  assert.match(labels, /체험/)
  assert.equal(nextDemoIndex(-1), 0)
  assert.equal(nextDemoIndex(0), 1)
  assert.equal(nextDemoIndex(1), 2)
  assert.equal(nextDemoIndex(2), 0)
  assert.equal(demoExampleAt(5).id, DEMO_EXAMPLES[2].id)
})

await check('A2. 예시를 채우면 입력칸·빠른 초안이 한 번에 채워진다 (0단계·1,000자+)', () => {
  for (let i = 0; i < DEMO_EXAMPLES.length; i += 1) {
    const fill = demoFillPatch(baseReview(), i)
    const p = fill.patch
    assert.equal(p.step, 0)
    assert.equal(p.mode, 'review')
    assert.ok(p.business.name)
    assert.ok(p.conditions.keywords.length >= 2)
    assert.ok(p.conditions.minChars >= 1000)
    assert.ok(p.memo.length > 30)
    assert.ok(p.draft.title.length > 0 && p.draft.title.length <= 25, `제목 ${p.draft.title}`)
    assert.equal(titleInfo(p.draft.title).specials.length, 0)
    const chars = countChars(p.draft.body).noSpace
    assert.ok(chars >= 1000, `예시 ${i + 1} 초안 ${chars}자`)
    assert.ok(countHeadings(p.draft.body) >= 5)
  }
})

await check('A3. 예시는 서로 다른 가게이고, 캠페인에 얹으면 그 값으로 바뀐다', () => {
  const names = [0, 1, 2].map((i) => demoFillPatch(baseReview(), i).patch.business.name)
  assert.equal(new Set(names).size, 3)
  const state = defaultState()
  state.campaigns = [baseReview()]
  state.activeId = 'ez1'
  const fill = demoFillPatch(state.campaigns[0], 1)
  const next = withCampaignPatch(state, fill.patch)
  const c = next.campaigns[0]
  assert.equal(c.name, fill.name)
  assert.equal(c.step, 0)
  assert.equal(c.business.name, fill.patch.business.name)
  assert.ok(c.draft.body.length > 500)
})

/* ------------------------------------------------------------------ */
/* B. 말투 칩                                                          */
/* ------------------------------------------------------------------ */

await check('B1. 말투 칩은 4종이고 기본은 친근한 ~요체다', () => {
  assert.deepEqual(
    VOICE_STYLES.map((s) => s.label),
    ['친근한 ~요체', '발랄한 수다체', '담백한 ~다체', '전문가 톤']
  )
  assert.equal(DEFAULT_VOICE, 'friendly')
  assert.equal(voiceStyle('unknown').id, 'friendly')
  assert.equal(newCampaign().tone.voice, 'friendly')
})

await check('B2. 말투를 고르면 AI 프롬프트(전체·무료)·홍보 프롬프트에 반영된다', () => {
  const plain = baseReview({ tone: { voice: 'plain', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } })
  const p = buildPrompt({ campaign: plain, settings: {}, voice: {} })
  assert.match(p, /담백한 ~다체/)
  assert.match(p, /말투 선택\(최우선\)/)
  const f = buildFreePrompt(plain)
  assert.match(f, /담백한 ~다체/)

  const friendly = baseReview()
  const pf = buildPrompt({ campaign: friendly, settings: {}, voice: {} })
  assert.doesNotMatch(pf, /말투 선택\(최우선\)/)

  const promoPlain = promoCampaign({
    tone: { voice: 'expert', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' },
  })
  assert.match(buildPromoPrompt({ campaign: promoPlain, settings: {}, voice: {} }), /전문가 톤/)
})

await check('B3. 내장 생성기도 말투를 따른다 — 담백한 ~다체·전문가 톤·발랄한 수다체', () => {
  const friendly = buildQuickDraft(baseReview())
  assert.match(friendly.body, /했어요|이에요|있어요/) // 기본 해요체 그대로

  const plain = buildQuickDraft(baseReview({ tone: { voice: 'plain', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } }))
  assert.match(plain.body, /했다[.!]?$/m)
  assert.doesNotMatch(plain.body, /했어요[.!]?$/m)
  assert.doesNotMatch(plain.body, /창가 자리에서 바다가 보여서 좋았어요/)

  const expert = buildQuickDraft(baseReview({ tone: { voice: 'expert', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } }))
  assert.match(expert.body, /습니다|입니다/)
  assert.doesNotMatch(expert.body, /했어요[.!]?$/m)

  const lively = buildQuickDraft(baseReview({ tone: { voice: 'lively', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } }))
  assert.match(lively.body, /좋았어요!/)
  // 글자 수·소제목은 말투를 바꿔도 그대로
  assert.equal(countChars(plain.body).noSpace > 900, true)
  assert.equal(countHeadings(plain.body), countHeadings(friendly.body))

  // 공정위 문구와 소제목은 말투 변환에서 건드리지 않는다
  assert.match(plain.body, /제공받아 작성했습니다\./)
  assert.match(plain.body, /^■ /m)

  const promoPlain = buildPromoDraft(
    promoCampaign({ tone: { voice: 'plain', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } })
  )
  assert.match(promoPlain.body, /입니다|습니다|있다|한다/)
})

await check('B4. 저장본 정리에서 말투 값이 이상하면 기본값으로 돌아간다', () => {
  const state = defaultState()
  state.campaigns = [baseReview({ tone: { voice: 'weird', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } })]
  state.activeId = 'ez1'
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.equal(next.campaigns[0].tone.voice, 'friendly')
  const ok = normalizeState({
    ...state,
    campaigns: [{ ...baseReview(), tone: { voice: 'expert', lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' } }],
  })
  assert.equal(ok.campaigns[0].tone.voice, 'expert')
})

/* ------------------------------------------------------------------ */
/* C. 글 길이 칩                                                       */
/* ------------------------------------------------------------------ */

await check('C1. 글 길이 칩 이름 — 짧게 1,000자+ / 보통 1,500자+ / 자세하게 2,000자+', () => {
  assert.deepEqual(
    LENGTH_PRESETS.map((l) => l.chipLabel),
    ['짧게 1,000자+', '보통 1,500자+', '자세하게 2,000자+']
  )
  assert.equal(lengthChipLabel('short'), '짧게 1,000자+')
  assert.equal(lengthChipLabel('long'), '자세하게 2,000자+')
  // 기존 길이 숫자·라벨은 그대로 (다른 검사와 호환)
  assert.deepEqual(LENGTH_PRESETS.map((l) => l.chars), [1000, 1500, 2000])
})

await check('C2. 글 길이 칩을 바꾸면 프롬프트 목표와 내장 초안 분량이 따라간다', () => {
  const demoBase = { ...newCampaign(), ...demoFillPatch(newCampaign(), 0).patch }
  const long = { ...demoBase, length: 'long' }
  assert.match(buildPrompt({ campaign: long, settings: {}, voice: {} }), /2,000자|2000자/)
  const shortQ = buildQuickDraft({ ...demoBase, length: 'short' })
  const normalQ = buildQuickDraft({ ...demoBase, length: 'normal' })
  const longQ = buildQuickDraft({ ...demoBase, length: 'long' })
  const c = (q) => countChars(q.body).noSpace
  assert.ok(c(shortQ) >= 1000, `${c(shortQ)}자`)
  assert.ok(c(shortQ) < c(normalQ), `short ${c(shortQ)} · normal ${c(normalQ)}`)
  assert.ok(c(longQ) >= c(normalQ))
  assert.equal(shortQ.target, 1000)
  assert.equal(normalQ.target, 1500)
  assert.equal(longQ.target, 2000)
})

/* ------------------------------------------------------------------ */
/* D. 소제목 개수 칩                                                   */
/* ------------------------------------------------------------------ */

const longHeadedBody = [
  '■ 📍 위치',
  '위치 본문 문장입니다.',
  '■ 🍽️ 메뉴',
  '메뉴 본문 문장입니다.',
  '■ 📸 분위기',
  '분위기 본문 문장입니다.',
  '■ 🙌 추천',
  '추천 본문 문장입니다.',
  '■ ✅ 방문 전 확인',
  '확인 본문 문장입니다.',
  '■ 💬 총평',
  '총평 본문 문장입니다.',
  '■ ✅ 좋은 점과 아쉬운 점',
  '좋은 점 본문 문장입니다.',
].join('\n')

await check('D1. 소제목 개수 칩은 자동·4개·5개·6개이고 기본은 자동이다', () => {
  assert.deepEqual(
    HEADING_COUNT_OPTIONS.map((o) => o.label),
    ['자동', '4개', '5개', '6개']
  )
  assert.equal(headingCountValue({ headingCount: 'auto' }), null)
  assert.equal(headingCountValue({ headingCount: '4' }), 4)
  assert.equal(headingCountValue({ headingCount: 6 }), 6)
  assert.equal(headingCountValue({}), null)
  assert.equal(newCampaign().headingCount, 'auto')
})

await check('D2. 소제목 개수를 고르면 넘치는 소제목은 표시만 벗기고 내용은 그대로 둔다', () => {
  assert.equal(countHeadings(longHeadedBody), 7)
  assert.equal(applyHeadingCount(longHeadedBody, 'auto'), longHeadedBody)
  for (const n of [4, 5, 6]) {
    const out = applyHeadingCount(longHeadedBody, n)
    assert.equal(countHeadings(out), n, `${n}개여야 함`)
    // 본문 문장은 하나도 사라지지 않는다
    assert.match(out, /위치 본문 문장입니다\./)
    assert.match(out, /메뉴 본문 문장입니다\./)
    assert.match(out, /분위기 본문 문장입니다\./)
    assert.match(out, /총평 본문 문장입니다\./)
  }
  // 첫 소제목(위치)과 마지막(총평)은 남는다
  const four = applyHeadingCount(longHeadedBody, 4)
  assert.match(four, /^■ 📍 위치/m)
  assert.match(four, /^■ 💬 총평/m)
})

await check('D3. 내장 생성기가 고른 소제목 개수를 지킨다 (내용·1,000자 유지)', () => {
  const demoBase = { ...newCampaign(), ...demoFillPatch(newCampaign(), 0).patch }
  for (const n of ['4', '5', '6']) {
    const q = buildQuickDraft({ ...demoBase, headingCount: n })
    assert.ok(countHeadings(q.body) <= Number(n), `${n}개 선택 · 실제 ${countHeadings(q.body)}개`)
    assert.equal(countHeadings(q.body), Number(n))
    assert.ok(countChars(q.body).noSpace >= 1000, `${countChars(q.body).noSpace}자`)
    assert.match(q.body, /영일대 바다물회/)
  }
  const auto = buildQuickDraft(demoBase)
  assert.ok(countHeadings(auto.body) > 4)
})

await check('D4. 프롬프트에 소제목 개수가 들어가고, 저장본 정리에서 잘못된 값은 자동으로 돌아간다', () => {
  const p = buildPrompt({ campaign: baseReview({ headingCount: '5' }), settings: {}, voice: {} })
  assert.match(p, /정확히 5개/)
  const f = buildFreePrompt(baseReview({ headingCount: '4' }))
  assert.match(f, /총 4개/)
  const pp = buildPromoPrompt({ campaign: promoCampaign({ headingCount: '6' }), settings: {}, voice: {} })
  assert.match(pp, /정확히 6개/)

  const state = defaultState()
  state.campaigns = [baseReview({ headingCount: '99' })]
  state.activeId = 'ez1'
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.equal(next.campaigns[0].headingCount, 'auto')
  const ok = normalizeState({ ...state, campaigns: [baseReview({ headingCount: '5' })] })
  assert.equal(ok.campaigns[0].headingCount, '5')
})

/* ------------------------------------------------------------------ */
/* E. 홍보 모드 소제목별 AI 그림 프롬프트                              */
/* ------------------------------------------------------------------ */

const promoFull = () => {
  const c = promoCampaign()
  const q = buildPromoDraft(c)
  return { ...c, draft: { title: q.title, body: q.body, hashtags: q.hashtags } }
}

await check('E1. 완성된 홍보 글의 소제목만 뽑아 소제목별 프롬프트를 만든다', () => {
  const c = promoFull()
  const headings = headingsOfDraft(c.draft.body)
  assert.ok(headings.length >= 6, `소제목 ${headings.length}`)
  const list = buildImagePrompts(c, { ratio: '1:1', keepSame: true })
  assert.equal(list.length, headings.length)
  list.forEach((item, i) => {
    assert.equal(item.heading, headings[i])
    assert.ok(item.prompt.includes(headings[i]), '소제목이 프롬프트에 들어가야 함')
    assert.match(item.prompt, /이미지|사진/)
    assert.match(item.prompt, /한국/)
    assert.ok(item.prompt.length > 80)
  })
  // 첫 소제목은 외관·간판 장면
  assert.match(list[0].prompt, /외관과 간판/)
})

await check('E2. 비율(1:1·3:4·16:9)과 같은 사람·같은 장소 유지가 프롬프트에 반영된다', () => {
  const c = promoFull()
  assert.deepEqual(IMAGE_RATIOS.map((r) => r.id), ['1:1', '3:4', '16:9'])
  assert.match(ratioPhrase('1:1'), /1:1/)
  assert.match(ratioPhrase('3:4'), /3:4/)
  assert.match(ratioPhrase('16:9'), /16:9/)
  const a = buildImagePrompts(c, { ratio: '1:1', keepSame: true })[0].prompt
  const b = buildImagePrompts(c, { ratio: '3:4', keepSame: true })[0].prompt
  const d = buildImagePrompts(c, { ratio: '16:9', keepSame: false })[0].prompt
  assert.notEqual(a, b)
  assert.match(b, /3:4/)
  assert.match(a, /같은 사람·같은 장소 유지/)
  assert.match(d, /16:9/)
  assert.doesNotMatch(d, /같은 사람·같은 장소 유지/)

  const text = imagePromptsText(buildImagePrompts(c, { ratio: '1:1', keepSame: true }))
  assert.match(text, /\[1\. /)
  assert.match(text, /\[6\. /)
})

await check('E3. 체험단 리뷰 글은 홍보 그림 프롬프트 대상이 아니다(소제목은 있어도 홍보 모드 전용)', () => {
  const c = baseReview()
  const q = buildQuickDraft(c)
  const list = buildImagePrompts({ ...c, draft: { body: q.body } })
  // 함수는 동작하지만 화면에서는 홍보 모드에서만 보여 준다 (아래 G 검사에서 확인)
  assert.ok(Array.isArray(list))
})

/* ------------------------------------------------------------------ */
/* F. 결과 화면 — 글자 수 세기·제목 25자·한 번에 복사                  */
/* ------------------------------------------------------------------ */

await check('F1. 글자 수는 공백 포함·공백 제외를 함께 센다', () => {
  const { withSpace, noSpace } = countChars('가나 다라\n마바')
  assert.equal(withSpace, '가나 다라마바'.length)
  assert.equal(noSpace, '가나다라마바'.length)
  assert.ok(withSpace > noSpace)
})

/* ------------------------------------------------------------------ */
/* G. 화면 그리기                                                      */
/* ------------------------------------------------------------------ */

const tempDir = fs.mkdtempSync(path.join(root, '.easy-test-'))
const entryFile = path.join(tempDir, 'entry.jsx')
fs.writeFileSync(
  entryFile,
  `
import React from 'react'
import { renderToString } from 'react-dom/server'
import Studio from '${root}/src/pages/Studio.jsx'
import QuickStart from '${root}/src/components/QuickStart.jsx'
import Step1 from '${root}/src/components/Step1.jsx'
import PromoStep1 from '${root}/src/components/PromoStep1.jsx'
import Step2 from '${root}/src/components/Step2.jsx'
import { AppCtx } from '${root}/src/context.js'
import { defaultState, newCampaign, emptyConditions } from '${root}/src/lib/store.js'
import { analyze } from '${root}/src/lib/checks.js'
import { buildPromoDraft } from '${root}/src/lib/promo.js'

const state = defaultState()
function ctxFor(campaign, mode) {
  const analysis = analyze({
    draft: campaign.draft, conditions: campaign.conditions, checklist: campaign.checklist,
    settings: state.settings, tone: campaign.tone, business: campaign.business,
    mode, memo: campaign.memo, industry: campaign.industry,
    thumb: campaign.thumb, photos: campaign.photos, media: campaign.media, summaryCard: campaign.summaryCard,
  })
  const campaigns = [campaign]
  return {
    state: { ...state, campaigns, activeId: campaign.id },
    campaign, analysis, mode,
    patch: () => {}, copy: () => {}, copyAll: () => {}, showToast: () => {}, saveVersion: () => {},
    reportSaveIssue: () => {}, promptText: '', openClaude: () => {}, openChatGPT: () => {}, setCheckOpen: () => {},
    switchMode: () => {}, setTheme: () => {}, theme: 'clean', addCampaign: () => {}, deleteCampaign: () => {},
    setActive: () => {}, setSetting: () => {}, setVoice: () => {}, go: () => {}, copyPrompt: () => {},
    saveIssue: null, sync: { phase: 'saved' }, syncNow: () => {},
  }
}
const wrap = (campaign, mode, node) =>
  renderToString(React.createElement(AppCtx.Provider, { value: ctxFor(campaign, mode) }, node))

export function renderStudio(mode = 'review') {
  const campaign = newCampaign({ id: 's1', name: '스튜디오 시험', mode, step: mode === 'review' ? 0 : 1, industry: 'food' })
  return wrap(campaign, mode, React.createElement(Studio))
}
export function renderQuickStart(extra = {}) {
  const campaign = newCampaign({
    id: 'q1', name: '0단계 시험', mode: 'review', step: 0, industry: 'food',
    conditions: { ...emptyConditions(), keywords: ['포항 물회'], minChars: 1000, photoMin: 10, needFairTrade: true, provide: '물회 2인 세트' },
    business: { name: '영일대 바다물회', address: '경북 포항시 북구 해안로 21' },
    memo: '물회가 시원했어요',
    draft: { title: '포항 물회 영일대 바다물회 솔직 후기입니다 정말 아주 긴 제목', body: '■ 📍 위치\\n본문 내용입니다.\\n공백 포함 글자수 확인용 문장입니다.', hashtags: '#포항물회' },
    ...extra,
  })
  return wrap(campaign, 'review', React.createElement(QuickStart))
}
export function renderStep1(extra = {}) {
  const campaign = newCampaign({
    id: 't1', name: '1단계 시험', mode: 'review', step: 1,
    conditions: { ...emptyConditions(), keywords: ['포항 물회'], minChars: 1000 },
    business: { name: '영일대 바다물회' },
    memo: '맛있었어요',
    ...extra,
  })
  return wrap(campaign, 'review', React.createElement(Step1))
}
export function renderPromo(extra = {}) {
  const base = newCampaign({
    id: 'p1', name: '양덕 국어교습소', mode: 'promo', step: 1, industry: 'edu',
    promo: { owner: '양덕 국어교습소 원장', kind: 'story', painReviews: '', painOn: false },
    conditions: { ...emptyConditions(), keywords: ['포항 양덕 국어 교습소'], minChars: 1200, photoMin: 5 },
    business: { name: '양덕 국어교습소', address: '경북 포항시 북구 양덕동 1234 2층' },
    memo: '오늘 중2 반에서 아이들이 먼저 질문을 했어. 지난 시험에서 20점 올라서 엄마들이 좋아하셨어.',
    ...extra,
  })
  const q = buildPromoDraft(base)
  const campaign = { ...base, draft: { title: q.title, body: q.body, hashtags: q.hashtags, titleCandidates: q.titleCandidates } }
  return wrap(campaign, 'promo', React.createElement(PromoStep1))
}
export function renderStep2(extra = {}, mode = 'review') {
  const isPromo = mode === 'promo'
  const campaign = newCampaign({
    id: 't2', name: '2단계 시험', mode, step: 2,
    conditions: { ...emptyConditions(), keywords: ['포항 물회'], minChars: 1000, photoMin: 10 },
    business: { name: '영일대 바다물회' },
    draft: {
      title: '포항 물회 영일대 바다물회 솔직 후기 그리고 아주 긴 제목입니다 정말 길어요',
      body: '■ 📍 포항 물회 영일대 바다물회 위치\\n본문 내용입니다. 공백 포함과 제외를 함께 보여 줍니다.\\n[사진] 외관\\n■ 💬 총평\\n다녀왔습니다.',
      hashtags: '#포항물회',
      titleCandidates: ['포항 물회 영일대 바다물회 솔직 후기 그리고 아주 긴 제목입니다 정말 길어요'],
    },
    ...extra,
  })
  return wrap(campaign, mode, React.createElement(Step2))
}
`
)

const bundleFile = path.join(tempDir, 'bundle.mjs')
await build({
  entryPoints: [entryFile],
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  outfile: bundleFile,
  absWorkingDir: root,
  logLevel: 'silent',
  external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
})
const mod = await import(`file://${bundleFile}`)

await check('G1. 스튜디오 상단에 [✨ 예시로 바로 채우기] 버튼이 있고 홍보 모드에는 없다', () => {
  const review = mod.renderStudio('review')
  assert.ok(review.includes('data-testid="demo-fill"'))
  assert.ok(review.includes('예시로 바로 채우기'))
  assert.ok(review.includes('class="pick-chip"') || review.includes('pick-chip'))
  const promo = mod.renderStudio('promo')
  assert.ok(!promo.includes('data-testid="demo-fill"'))
})

await check('G2. 0단계 — 말투·글 길이·소제목 개수 칩이 한눈에 보인다', () => {
  const html = mod.renderQuickStart()
  for (const word of [
    '친근한 ~요체',
    '발랄한 수다체',
    '담백한 ~다체',
    '전문가 톤',
    '짧게 1,000자+',
    '보통 1,500자+',
    '자세하게 2,000자+',
    '소제목 개수',
    '자동',
    '4개',
    '5개',
    '6개',
  ]) {
    assert.ok(html.includes(word), `${word} 없음`)
  }
  assert.ok(html.includes('data-testid="voice-chip-friendly"'))
  assert.ok(html.includes('data-testid="length-chip-normal"'))
  assert.ok(html.includes('data-testid="heading-chip-4"'))
})

await check('G3. 0단계 결과 — 제목 25자 배지·공백 포함/제외 글자 수·한 번에 복사 버튼', () => {
  const html = mod.renderQuickStart()
  assert.ok(html.includes('data-testid="quick-copy-all"'))
  assert.ok(html.includes('제목+본문+해시태그 한 번에 복사'))
  assert.ok(html.includes('data-testid="quick-title-len"'))
  assert.ok(html.includes('25자 초과'), '긴 제목은 초과로 보여 준다')
  const match = html.match(/data-testid="quick-char-count"[^>]*>([\s\S]*?)<\/p>/)
  assert.ok(match, '글자 수 줄이 있어야 함')
  assert.match(match[1], /공백 포함/)
  assert.match(match[1], /공백 제외/)
})

await check('G4. 1단계 — 말투·글 길이·소제목 개수 칩과 한 번에 복사가 있다', () => {
  const html = mod.renderStep1({
    draft: { title: '포항 영일대 바다물회 솔직 후기', body: '■ 📍 위치\n본문 내용입니다.', hashtags: '#포항물회' },
  })
  assert.ok(html.includes('data-testid="step1-style-chips"'))
  assert.ok(html.includes('담백한 ~다체'))
  assert.ok(html.includes('제목+본문+해시태그 한 번에 복사'))
  assert.ok(html.includes('공백 포함') && html.includes('공백 제외'))
})

await check('G5. 홍보 모드 — [선택] 소제목별 AI 그림 프롬프트 뽑기(접이식)와 복사·열기 버튼', () => {
  const html = mod.renderPromo()
  assert.ok(html.includes('data-testid="image-prompt-panel"'))
  assert.ok(html.includes('소제목별 AI 그림 프롬프트 뽑기'))
  assert.ok(html.includes('<details'), '접이식이어야 함')
  assert.ok(html.includes('data-testid="image-ratio-1:1"'))
  assert.ok(html.includes('data-testid="image-ratio-3:4"'))
  assert.ok(html.includes('data-testid="image-ratio-16:9"'))
  assert.ok(html.includes('data-testid="image-keep-same"'))
  assert.ok(html.includes('같은 사람·같은 장소 유지'))
  assert.ok(html.includes('data-testid="image-prompt-copy-0"'))
  assert.ok(html.includes('data-testid="image-prompt-chatgpt-0"'))
  assert.ok(html.includes('data-testid="image-prompt-gemini-0"'))
  assert.ok(html.includes('ChatGPT 열기'))
  assert.ok(html.includes('Gemini 열기'))
  // 홍보 모드 글 옵션에도 칩이 있다 (글 길이 칩은 목표 글자 수를 바꿈)
  assert.ok(html.includes('data-testid="voice-chips"'))
  assert.ok(html.includes('data-testid="heading-chips"'))
  assert.ok(html.includes('data-testid="promo-copy-all"'))
})

await check('G6. 2단계 — 제목 25자 강조 배지·공백 포함/제외 글자 수·한 번에 복사', () => {
  const html = mod.renderStep2({}, 'review')
  assert.ok(html.includes('data-testid="title-len"'))
  assert.ok(html.includes('25자 초과'))
  assert.ok(html.includes('data-testid="body-len"'))
  assert.ok(html.includes('공백 포함'))
  assert.ok(html.includes('공백 제외'))
  assert.ok(html.includes('data-testid="copy-all-inline"'))
  assert.ok(html.includes('제목+본문+해시태그 한 번에 복사'))
  assert.ok(!html.includes('data-testid="image-prompt-panel"'), '체험단 리뷰에서는 그림 프롬프트 패널을 숨긴다')

  const promo = mod.renderStep2({}, 'promo')
  assert.ok(promo.includes('data-testid="image-prompt-panel"'), '홍보 모드 2단계에서는 보인다')
})

fs.rmSync(tempDir, { recursive: true, force: true })

/* ------------------------------------------------------------------ */

console.log(results.join('\n'))
console.log(
  `\n쉬운 기능 시험 ${pass}건 통과${results.some((r) => r.startsWith('❌')) ? ' · 실패 있음' : ''}`
)
