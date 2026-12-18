// 리뷰 스튜디오 1·2차 업그레이드 시험 (2026-12-18)
// 실행: node scripts/test-upgrade.mjs
//
// 확인하는 것
//  A. 제목 25자 자동 추천 — 5개 패턴·특수문자/금지어 제거·1순위 자동 적용·칩 이름
//  B. 해폭칼형 통일 썸네일 — 프리셋 2종·좌상단 알약 배지·★대표사진 자동 사용
//  C. 사진 먼저 + 사진별 소감 — note/starred 저장·복원·하위 호환·파일명 01_… 순서
//  D. 정리 카드 인포그래픽 4종 — 표지·매장정보·메뉴가격·방문체크·푸터·없는 행 생략·캔버스 그리기
//  E. 사진 꾸미기 스티커 — 정규화·배지·그리기(말풍선·도장·별·배지·화살표·밑줄)
//  F. 붙여넣기 5분 코스 — 5단계·★대표사진 01번 파일명·서식 복사 [정리 카드] 안내
//  G. 검수 강화 — 썸네일·공정위 맨 위·정리 카드·확인일 체크
//  H. 1단계(사진 먼저)·2단계(썸네일·정리 카드·붙여넣기 코스) 화면이 오류 없이 그려진다
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

import { newCampaign, normalizeState, emptyConditions } from '../src/lib/store.js'
import { generateTitles, mergeTitleCandidates, titleChipLabels, cutTitle, cleanTitle, titleFits, TITLE_LABELS } from '../src/lib/titleGen.js'
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import { buildPhotoDraft } from '../src/lib/photoDraft.js'
import { analyze, titleInfo, CHECKLIST } from '../src/lib/checks.js'
import { badgeText, effectiveThumb, isSponsored, pickThumbPhoto, deriveThumb } from '../src/lib/thumb.js'
import { newPhoto, photoListText, photoNoteLines, mergePhotoNotes, orderPhotosForSave } from '../src/lib/photo.js'
import {
  emptyEdit,
  autoEdit,
  normalizeEdit,
  makeSticker,
  normalizeSticker,
  normalizeStickers,
  editLabel,
  hasEdit,
  stickerBox,
  drawStickers,
  STICKER_PRESETS,
  orderedPhotoNames,
  photoFileName,
} from '../src/lib/photoEdit.js'
import {
  buildSummaryCards,
  summaryCardFileName,
  cardFooter,
  menuRows,
  splitTitleLines,
  drawSummaryCard,
  CARD_SIZE,
  CARD_PALETTES,
} from '../src/lib/summaryCard.js'
import { pasteCourseSteps, pasteCoursePhotoFiles } from '../src/lib/pasteCourse.js'
import { buildPostHtml } from '../src/lib/richcopy.js'
import { buildPrompt } from '../src/lib/prompt.js'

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

const NOW = new Date('2026-12-18T10:00:00+09:00')

const fullCampaign = (patch = {}) =>
  newCampaign({
    id: 'up1',
    name: '모모두피 헤드스파',
    industry: 'beauty',
    conditions: {
      ...emptyConditions(),
      keywords: ['포항 두피케어', '포항 헤드스파'],
      provide: '두피 디톡스케어 1회 (100만원 상당)',
      visitWindow: '2026-12-01 ~ 2026-12-20',
      needFairTrade: true,
      needBanner: true,
      photoMin: 15,
      minChars: 1000,
      place: '경북 포항시 남구 대잠동 123',
    },
    business: {
      name: '모모두피 헤드스파',
      address: '경북 포항시 남구 대잠동 123 2층',
      phone: '054-123-4567',
      hours: '매일 10:00~20:00',
      holiday: '',
      parking: '건물 뒤 무료',
      menus: '시그니처 케어 120,000원 · 디톡스 케어 80,000원',
    },
    memo: '- 100만원 결제 후기, 두피가 시원했어요\n- 주차 편해요',
    draft: {
      title: '포항 헤드스파 100만원이상 결제한 후기와 두피 관리 솔직 리뷰!',
      body: [
        '이 포스팅은 모모두피 헤드스파에서 두피 디톡스케어 1회를 제공받아 작성했습니다.',
        '',
        '■ ✅ 3줄 요약',
        '・ 포항 남구 두피케어 모모두피 헤드스파',
        '・ 두피 디톡스케어 1회 체험',
        '・ 주차 건물 뒤 무료',
        '',
        '■ 좋은 점',
        '1. 시원했어요',
        '',
        '■ 아쉬운 점',
        '1. 주말은 예약이 빨라요',
        '',
        '✔ 주소 : 경북 포항시 남구 대잠동 123',
        '✔ 영업시간 : 매일 10:00~20:00',
        '✔ 주차 : 건물 뒤 무료',
        '',
        '정보 확인일 : 2026년 12월 18일 / 출처 : 네이버 플레이스',
      ].join('\n'),
      hashtags: '#포항두피케어 #포항헤드스파 #웨이팅',
    },
    ...patch,
  })

const photosWithNotes = () => [
  newPhoto({ name: 'a.jpg', caption: '외관', note: '간판이 커서 찾기 쉬워요', starred: false }),
  newPhoto({ name: 'b.jpg', caption: '대표 메뉴', note: '국물이 진해요', starred: true }),
  newPhoto({ name: 'c.jpg', caption: '내부', note: '', starred: false }),
]

function fakeCtx() {
  const text = []
  let fills = 0
  let strokes = 0
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    lineCap: '',
    textAlign: '',
    textBaseline: '',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    letterSpacing: '0px',
    measureText: (t) => ({ width: String(t).length * 12 }),
    fillText: (t) => text.push(String(t)),
    strokeText: () => {},
    fillRect: () => {
      fills += 1
    },
    strokeRect: () => {
      strokes += 1
    },
    clearRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    arcTo: () => {},
    quadraticCurveTo: () => {},
    fill: () => {
      fills += 1
    },
    stroke: () => {
      strokes += 1
    },
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    setLineDash: () => {},
    drawImage: () => {},
    getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
    putImageData: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
  }
  return { ctx, text, stats: () => ({ fills, strokes }) }
}

/* ------------------------------------------------------------------ */
/* A. 제목 25자 자동 추천                                              */
/* ------------------------------------------------------------------ */

await check('A1. 제목 5안 — 모두 25자 이내·특수문자 없음·키워드/상호 포함', () => {
  const list = generateTitles(fullCampaign())
  assert.equal(list.length, 5)
  assert.deepEqual(list.map((x) => x.label), TITLE_LABELS)
  for (const item of list) {
    assert.ok(item.text.length <= 25, `${item.text} (${item.text.length}자)`)
    assert.equal(titleInfo(item.text).specials.length, 0, `${item.text} 특수문자`)
    assert.ok(titleFits(item.text), item.text)
  }
  assert.ok(list[0].text.includes('포항'), '지역이 앞쪽에')
  assert.ok(list[0].text.includes('모모두피'), '상호가 들어가야')
  assert.ok(list.some((x) => x.text.includes('두피케어')), '키워드 반영')
})

await check('A2. 금지어·특수문자는 지운다 (최고·대박·강추·!!! 등)', () => {
  assert.equal(cleanTitle('최고 대박 포항 맛집!!! 강추'), '포항 맛집')
  const merged = mergeTitleCandidates(fullCampaign(), ['최고 대박 포항 두피케어!!!'])
  assert.ok(merged.every((t) => !/(최고|대박|강추|[!?~,])/.test(t) || t.length === 0))
  assert.ok(merged.every((t) => t.length <= 25))
})

await check('A3. 1순위(추천)를 자동으로 제목에 쓰고, 칩 이름이 붙는다', () => {
  const c = fullCampaign({ draft: { title: '', body: '', hashtags: '' } })
  const q = buildQuickDraft(c)
  assert.equal(q.title, q.titleCandidates[0])
  assert.ok(q.titleCandidates.length >= 5)
  const labels = titleChipLabels(c, q.titleCandidates)
  assert.equal(labels[0], '추천')
  assert.ok(labels.includes('검색형') || labels.includes('후킹형'))
})

await check('A4. buildPhotoDraft·buildQuickDraft 제목 후보는 5안이고 모두 규칙 통과', () => {
  for (const q of [buildQuickDraft(fullCampaign()), buildPhotoDraft({ ...fullCampaign(), photos: photosWithNotes() })]) {
    assert.equal(q.titleCandidates.length, 5)
    for (const t of q.titleCandidates) {
      assert.ok(t.length <= 25, `${t} (${t.length}자)`)
      assert.equal(titleInfo(t).specials.length, 0, t)
    }
  }
})

await check('A5. 25자 초과 제목은 뒤쪽 꼬리부터 잘라 25자에 맞춘다', () => {
  const long = '포항 헤드스파 100만원이상 결제한 후기와 두피 관리 솔직 리뷰'
  assert.ok(long.length > 25)
  const cut = cutTitle(long)
  assert.ok(cut.length <= 25)
  assert.ok(cut.startsWith('포항'))
  assert.equal(titleInfo(cut).specials.length, 0)
})

await check('A6. AI 후보와 합쳐 중복을 빼고 5안으로 만든다', () => {
  const merged = mergeTitleCandidates(fullCampaign(), [
    '포항 두피케어 모모두피 후기',
    '포항 두피케어 모모두피 후기',
    '포항 두피케어',
  ])
  assert.equal(merged.length, 5)
  assert.equal(new Set(merged).size, 5)
  assert.equal(merged[0], '포항 두피케어 모모두피 후기')
})

/* ------------------------------------------------------------------ */
/* B. 해폭칼형 통일 썸네일                                             */
/* ------------------------------------------------------------------ */

await check('B1. 좌상단 알약 배지 — 체험단은 협찬, 내돈내산 글이면 내돈내산', () => {
  assert.equal(isSponsored(fullCampaign()), true)
  assert.equal(badgeText(fullCampaign()), '솔직컨슈머 · 협찬')
  const own = fullCampaign({ conditions: { ...emptyConditions(), needFairTrade: false } })
  assert.equal(isSponsored(own), false)
  assert.equal(badgeText(own), '솔직컨슈머 · 내돈내산')
})

await check('B2. 프리셋 2종(다크·크림)을 저장하고 effectiveThumb로 읽는다', () => {
  const c = fullCampaign({ thumb: { preset: 'cream' } })
  assert.equal(effectiveThumb(c).preset, 'cream')
  assert.equal(effectiveThumb(fullCampaign()).preset, 'dark')
  // 자동값(라벨·상호·후킹)은 기존 그대로
  const auto = deriveThumb(fullCampaign())
  assert.equal(auto.label, '포항 두피케어')
  assert.equal(auto.store, '모모두피 헤드스파')
})

await check('B3. ★대표사진을 썸네일 배경으로 자동 선택한다 (없으면 첫 사진 → 미디어)', () => {
  const photos = photosWithNotes()
  assert.equal(pickThumbPhoto({ photos }).caption, '대표 메뉴')
  assert.equal(pickThumbPhoto({ photos: [{ ...photos[0], starred: false }, photos[2]] }).caption, '외관')
  assert.equal(pickThumbPhoto({ photos: [], media: [{ type: 'video', thumb: 'v' }, { type: 'image', thumb: 'i' }] }).thumb, 'i')
  assert.equal(pickThumbPhoto({}), null)
})

/* ------------------------------------------------------------------ */
/* C. 사진 먼저 + 사진별 소감                                          */
/* ------------------------------------------------------------------ */

await check('C1. note·starred가 저장·복원되고 예전 글(둘 다 없음)도 빈 값으로 열린다', () => {
  const state = normalizeState({
    version: 2,
    campaigns: [
      {
        id: 'c1',
        name: '시험',
        photos: [
          { id: 'p1', name: 'a.jpg', caption: '외관', thumb: 'data:a', note: '간판이 커요', starred: true },
          { id: 'p2', name: 'b.jpg', caption: '메뉴', thumb: 'data:b', starred: true },
          { id: 'p3', name: 'c.jpg', caption: '내부', thumb: 'data:c' },
        ],
      },
      { id: 'old', name: '예전 글', photos: [{ id: 'o1', name: 'old.jpg', thumb: 'data:o' }] },
    ],
    activeId: 'c1',
  })
  const c = state.campaigns.find((x) => x.id === 'c1')
  assert.equal(c.photos[0].note, '간판이 커요')
  assert.equal(c.photos[0].starred, true)
  // ★대표는 한 장만 남는다
  assert.equal(c.photos.filter((p) => p.starred).length, 1)
  assert.equal(c.photos[1].starred, false)
  const old = state.campaigns.find((x) => x.id === 'old')
  assert.equal(old.photos[0].note, '')
  assert.equal(old.photos[0].starred, false)
})

await check('C2. 사진별 소감이 프롬프트 목록과 [사진] 자리, 메모에 들어간다', () => {
  const photos = photosWithNotes()
  const list = photoListText(photos)
  assert.match(list, /1\. a\.jpg — 외관 \/ 소감: 간판이 커서 찾기 쉬워요/)
  assert.match(list, /2\. b\.jpg — 대표 메뉴 \/ 소감: 국물이 진해요/)
  assert.equal(photoNoteLines(photos).length, 2)
  const merged = mergePhotoNotes('기존 메모', photos)
  assert.match(merged, /기존 메모/)
  assert.match(merged, /사진 2\(대표 메뉴\): 국물이 진해요/)
  const q = buildPhotoDraft({ ...fullCampaign(), photos })
  assert.match(q.body, /\[사진\] 2\. 대표 메뉴 — 국물이 진해요/)
})

await check('C2-1. 체험단 리뷰 프롬프트에도 사진 순서·캡션·소감(note)이 들어간다', async () => {
  const c = { ...fullCampaign(), mode: 'review', photos: photosWithNotes() }
  const prompt = buildPrompt({ campaign: c, settings: {}, voice: {} })
  assert.match(prompt, /사진별 소감 \(사진 먼저/)
  assert.match(prompt, /1\. a\.jpg — 외관 \/ 소감: 간판이 커서 찾기 쉬워요/)
  assert.match(prompt, /2\. b\.jpg — 대표 메뉴 \/ 소감: 국물이 진해요/)
})

await check('C3. 사진 저장 순서 — ★대표사진이 01번, 파일명은 01_… 02_…', () => {
  const photos = photosWithNotes()
  const ordered = orderPhotosForSave(photos)
  assert.equal(ordered[0].caption, '대표 메뉴')
  const names = orderedPhotoNames(photos, { store: '모모두피 헤드스파' })
  assert.equal(names[0], '01_모모두피헤드스파_썸네일.jpg')
  assert.match(names[1], /^02_/)
  assert.equal(photoFileName({ name: 'x.jpg', caption: '외관' }, 0), '01_외관.jpg')
})

/* ------------------------------------------------------------------ */
/* D. 정리 카드 인포그래픽 4종                                         */
/* ------------------------------------------------------------------ */

await check('D1. 카드 4종(표지·매장정보·메뉴가격·방문체크)이 만들어진다', () => {
  const cards = buildSummaryCards(
    fullCampaign({ photos: photosWithNotes(), thumb: { saved: true } }),
    { today: NOW }
  )
  assert.deepEqual(cards.map((c) => c.kind), ['cover', 'info', 'menu', 'check'])
  assert.equal(CARD_SIZE, 800)
  for (const card of cards) {
    assert.equal(card.footer, '솔직컨슈머 · 2026.12.18 확인 기준 · 방문일 2026-12-01')
    assert.ok(card.palette && card.palette.bg)
  }
  assert.equal(cardFooter(fullCampaign(), { today: NOW }), cards[0].footer)
  assert.match(summaryCardFileName(cards[0], 0), /^01_표지_/)
  assert.match(summaryCardFileName(cards[1], 1), /^02_매장정보_/)
  assert.match(summaryCardFileName(cards[2], 2), /^03_메뉴가격_/)
  assert.match(summaryCardFileName(cards[3], 3), /^04_방문체크_/)
  assert.match(summaryCardFileName(cards[0], 0), /\.png$/)
})

await check('D2. 값이 없는 행은 [확인 필요]가 아니라 행 자체를 뺀다', () => {
  const cards = buildSummaryCards(fullCampaign(), { today: NOW })
  const info = cards.find((c) => c.kind === 'info')
  assert.ok(info.rows.some((r) => r.label === '주소'))
  assert.ok(!info.rows.some((r) => /확인 필요/.test(r.value)))
  assert.ok(!info.rows.some((r) => r.label === '휴무')) // 비어 있는 행은 빠진다
})

await check('D3. 메뉴·가격은 천 단위 쉼표를 살려 (메뉴명, 가격)으로 뽑는다', () => {
  const rows = menuRows(fullCampaign())
  assert.deepEqual(rows[0], { name: '시그니처 케어', price: '120,000원' })
  assert.deepEqual(rows[1], { name: '디톡스 케어', price: '80,000원' })
})

await check('D4. 메뉴·체크 자료가 없으면 그 카드는 빠진다', () => {
  const bare = newCampaign({
    name: '빈 글',
    industry: 'food',
    business: { name: '가게', address: '경북 포항시 북구 1' },
    draft: { title: '제목', body: '', hashtags: '' },
  })
  const cards = buildSummaryCards(bare, { today: NOW })
  assert.deepEqual(cards.map((c) => c.kind), ['cover', 'info'])
  const noInfo = buildSummaryCards(newCampaign({ name: 'x', draft: { title: '', body: '' } }), { today: NOW })
  assert.ok(noInfo.length >= 1)
})

await check('D5. 카드 캔버스 그리기 — 배지·제목·푸터가 실제로 그려진다', () => {
  const cards = buildSummaryCards(fullCampaign(), { today: NOW })
  for (const card of cards) {
    const { ctx, text, stats } = fakeCtx()
    drawSummaryCard(ctx, card, 800)
    const joined = text.join('|')
    assert.ok(joined.includes(card.badge), `${card.kind} 배지`)
    assert.ok(joined.includes(card.footer), `${card.kind} 푸터`)
    assert.ok(stats().fills > 0)
  }
  // 색은 글 주제(업종) 하나로 고정
  assert.equal(CARD_PALETTES.beauty.bg, '#F4F1FA')
  assert.notEqual(CARD_PALETTES.food.bg, CARD_PALETTES.beauty.bg)
})

await check('D6. 표지 제목 2줄 나누기', () => {
  const lines = splitTitleLines('포항 헤드스파 100만원이상 결제한 후기')
  assert.ok(lines.length <= 2)
  assert.ok(lines.every((l) => l.length > 0))
})

/* ------------------------------------------------------------------ */
/* E. 사진 꾸미기 스티커                                               */
/* ------------------------------------------------------------------ */

await check('E1. 스티커 저장 모양 — 좌표·크기·회전을 안전한 범위로 다듬는다', () => {
  const st = normalizeSticker({ type: 'bubble', text: '이거 진짜 맛있어요', x: 2, y: -1, s: 5, rot: 400 })
  assert.equal(st.x, 1)
  assert.equal(st.y, 0)
  assert.equal(st.s, 0.9)
  assert.equal(st.rot, 180)
  assert.equal(st.type, 'bubble')
  const e = normalizeEdit({ on: true, stickers: [st, { type: 'nope' }, null] })
  assert.equal(e.stickers.length, 2)
  assert.equal(e.stickers[1].type, 'bubble')
  assert.equal(normalizeStickers(Array(30).fill(st)).length, 20)
})

await check('E2. 스티커가 있으면 꾸민 사진으로 보고 배지에 개수를 보여 준다', () => {
  assert.equal(hasEdit(emptyEdit()), false)
  const e = { ...emptyEdit(), stickers: [makeSticker('stamp')] }
  assert.equal(hasEdit(e), true)
  assert.equal(editLabel(e), '스티커 1개')
  assert.equal(editLabel(autoEdit()), '보정')
  assert.equal(hasEdit({ ...emptyEdit(), stickers: [] }), false)
})

await check('E3. 프리셋 9종 — 말풍선 4·도장·BEST 별·첫 방문·화살표·밑줄', () => {
  assert.equal(STICKER_PRESETS.length, 9)
  assert.equal(STICKER_PRESETS.filter((p) => p.type === 'bubble').length, 4)
  const types = new Set(STICKER_PRESETS.map((p) => p.type))
  ;['bubble', 'stamp', 'best', 'first', 'arrow', 'underline'].forEach((t) => assert.ok(types.has(t), t))
  const st = makeSticker('bubble2', { x: 0.3, y: 0.4 })
  assert.equal(st.text, '웨이팅 있음!')
  assert.equal(st.x, 0.3)
})

await check('E4. 스티커 그리기 — 칸 계산과 캔버스 호출이 오류 없이 이뤄진다', () => {
  const box = stickerBox({ type: 'bubble', x: 0.5, y: 0.5, s: 0.4, rot: 0 }, 800, 1000)
  assert.equal(box.cx, 400)
  assert.equal(box.cy, 500)
  assert.equal(box.w, 320)
  const { ctx, text } = fakeCtx()
  const stickers = [
    makeSticker('bubble1'),
    makeSticker('stamp'),
    makeSticker('best'),
    makeSticker('first'),
    makeSticker('arrow'),
    makeSticker('underline'),
  ]
  drawStickers(ctx, stickers, 860, 1147, { selectedId: stickers[0].id })
  const joined = text.join('|')
  assert.ok(joined.includes('이거 진짜 맛있어요'))
  assert.ok(joined.includes('인증'))
  assert.ok(joined.includes('BEST'))
  assert.ok(joined.includes('첫 방문'))
})

/* ------------------------------------------------------------------ */
/* F. 붙여넣기 5분 코스                                                */
/* ------------------------------------------------------------------ */

await check('F1. 5단계 코스 — 제목→본문→사진(01_…)→썸네일→해시태그', () => {
  const c = fullCampaign({ photos: photosWithNotes(), thumb: { saved: true } })
  const steps = pasteCourseSteps(c)
  assert.deepEqual(steps.map((s) => s.key), ['title', 'body', 'photos', 'thumb', 'hashtags'])
  assert.deepEqual(steps.map((s) => s.n), [1, 2, 3, 4, 5])
  assert.equal(steps[0].done, false) // 제목이 25자를 넘어 실패
  assert.equal(steps[1].done, true)
  assert.equal(steps[2].done, true)
  assert.match(steps[2].desc, /01_모모두피헤드스파_썸네일\.jpg/)
  assert.equal(steps[3].done, true)
  assert.equal(steps[4].done, true)
  const files = pasteCoursePhotoFiles(c)
  assert.equal(files[0].name, '01_모모두피헤드스파_썸네일.jpg')
  assert.equal(files[0].photo.caption, '대표 메뉴')
})

await check('F2. 서식 복사의 [정리 카드] 자리는 안내 문단으로 바뀐다', () => {
  const html = buildPostHtml('■ 📍 위치\n\n본문\n\n[정리 카드] 표지·매장정보\n\n[정리 카드]')
  assert.match(html, /정리 카드 이미지를 여기에 넣어 주세요/)
  assert.match(html, /표지·매장정보/)
  assert.match(html, /<hr>/)
})

/* ------------------------------------------------------------------ */
/* G. 검수 강화                                                        */
/* ------------------------------------------------------------------ */

await check('G1. 체크리스트에 썸네일·공정위 맨 위·정리 카드·확인일 항목이 있다', () => {
  for (const id of ['thumbnail', 'disclosure_banner', 'summary_card', 'confirmed_date', 'title_len', 'tag_layers']) {
    assert.ok(CHECKLIST.some((x) => x.id === id), id)
  }
})

await check('G2. 썸네일 저장 전에는 빨간불, 저장하면 통과', () => {
  const base = { draft: fullCampaign().draft, conditions: fullCampaign().conditions, business: fullCampaign().business, mode: 'review', industry: 'beauty', memo: '' }
  const before = analyze({ ...base, thumb: {} })
  assert.equal(before.checklist.find((i) => i.id === 'thumbnail').auto, false)
  const after = analyze({ ...base, thumb: { saved: true } })
  assert.equal(after.checklist.find((i) => i.id === 'thumbnail').auto, true)
})

await check('G3. 공정위 문구가 맨 위면 통과, 맨 아래로 밀리면 경고', () => {
  const c = fullCampaign()
  const topOk = analyze({ draft: c.draft, conditions: c.conditions, business: c.business, mode: 'review', industry: 'beauty', memo: '' })
  assert.equal(topOk.checklist.find((i) => i.id === 'disclosure_banner').auto, true)
  const back = { ...c.draft, body: `안녕하세요\n\n반갑습니다\n\n오늘은\n\n이 글은\n\n후기입니다\n\n■ 본문\n\n${c.draft.body}` }
  const topFail = analyze({ draft: back, conditions: c.conditions, business: c.business, mode: 'review', industry: 'beauty', memo: '' })
  // 공정위 문장이 6번째 줄 뒤로 밀렸다
  assert.equal(topFail.checklist.find((i) => i.id === 'disclosure_banner').auto, false)
})

await check('G4. 정리 카드 자리·저장 여부와 확인일 줄을 검사한다', () => {
  const c = fullCampaign()
  const none = analyze({ draft: { ...c.draft, body: '■ 📍 위치\n본문만 있어요' }, conditions: c.conditions, business: c.business, mode: 'review', industry: 'beauty', memo: '', summaryCard: {} })
  assert.equal(none.checklist.find((i) => i.id === 'summary_card').auto, false)
  assert.equal(none.checklist.find((i) => i.id === 'confirmed_date').auto, false)
  const saved = analyze({ draft: c.draft, conditions: c.conditions, business: c.business, mode: 'review', industry: 'beauty', memo: '', summaryCard: { saved: true } })
  assert.equal(saved.checklist.find((i) => i.id === 'summary_card').auto, true)
  assert.equal(saved.checklist.find((i) => i.id === 'confirmed_date').auto, true)
})

await check('G5. 제목이 25자를 넘으면 title_len 자동이 false다', () => {
  const c = fullCampaign()
  const a = analyze({ draft: c.draft, conditions: c.conditions, business: c.business, mode: 'review', industry: 'beauty', memo: '' })
  assert.equal(a.checklist.find((i) => i.id === 'title_len').auto, false)
})

/* ------------------------------------------------------------------ */
/* H. 화면 그리기 (1단계 사진 먼저 · 2단계 새 카드들)                     */
/* ------------------------------------------------------------------ */

const tempDir = fs.mkdtempSync(path.join(root, '.upgrade-test-'))
const entryFile = path.join(tempDir, 'entry.jsx')
fs.writeFileSync(
  entryFile,
  `
import React from 'react'
import { renderToString } from 'react-dom/server'
import Step1 from '${root}/src/components/Step1.jsx'
import Step2 from '${root}/src/components/Step2.jsx'
import { AppCtx } from '${root}/src/context.js'
import { defaultState, newCampaign } from '${root}/src/lib/store.js'
import { analyze } from '${root}/src/lib/checks.js'

const state = defaultState()
function ctxFor(campaign, mode) {
  const analysis = analyze({
    draft: campaign.draft, conditions: campaign.conditions, checklist: campaign.checklist,
    settings: state.settings, tone: campaign.tone, business: campaign.business,
    mode, memo: campaign.memo, industry: campaign.industry,
    thumb: campaign.thumb, photos: campaign.photos, media: campaign.media, summaryCard: campaign.summaryCard,
  })
  return {
    state: { ...state, campaigns: [campaign], activeId: campaign.id },
    campaign, analysis, mode,
    patch: () => {}, copy: () => {}, copyAll: () => {}, showToast: () => {}, saveVersion: () => {},
    reportSaveIssue: () => {}, promptText: '', openClaude: () => {}, openChatGPT: () => {}, setCheckOpen: () => {},
  }
}
export function renderStep1(extra = {}) {
  const campaign = newCampaign({
    id: 'r1', name: '화면 시험', mode: 'review', step: 1,
    conditions: { keywords: ['포항 맛집'], minChars: 1000, photoMin: 10, needFairTrade: true, provide: '식사 2인' },
    business: { name: '포항 맛집', address: '경북 포항시 북구 1' },
    memo: '맛있었어요',
    ...extra,
  })
  return renderToString(React.createElement(AppCtx.Provider, { value: ctxFor(campaign, 'review') }, React.createElement(Step1)))
}
export function renderStep2(extra = {}) {
  const campaign = newCampaign({
    id: 'r2', name: '화면 시험', mode: 'review', step: 2,
    draft: { title: '포항 맛집 솔직 후기', body: '■ 📍 위치\\n본문\\n[사진] 외관', hashtags: '#포항맛집' },
    ...extra,
  })
  return renderToString(React.createElement(AppCtx.Provider, { value: ctxFor(campaign, 'review') }, React.createElement(Step2)))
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

await check('H1. 1단계 맨 위에 사진 먼저 + 사진별 소감 카드가 그려진다', () => {
  const html = mod.renderStep1({
    photos: [
      { id: 'p1', name: 'a.jpg', caption: '외관', note: '찾기 쉬워요', starred: true, thumb: 'data:image/jpeg;base64,AAA', edit: {} },
    ],
  })
  assert.ok(html.includes('data-testid="photo-first-section"'))
  assert.ok(html.includes('사진 먼저'))
  assert.ok(html.includes('이 사진들로 글 만들기'))
  assert.ok(html.includes('data-testid="photo-pad-add"'))
  assert.ok(html.includes('data-testid="photo-note-0"'))
  assert.ok(html.includes('data-testid="photo-star-0"'))
  assert.ok(html.includes('사진 소감'))
})

await check('H2. 2단계 — 해폭칼 썸네일(접지 않음)·정리 카드·붙여넣기 코스가 바로 보인다', () => {
  const html = mod.renderStep2({
    photos: [{ id: 'p1', name: 'a.jpg', caption: '외관', starred: true, thumb: 'data:image/jpeg;base64,AAA' }],
    thumb: { preset: 'dark' },
    draft: {
      title: '포항 헤드스파 100만원 후기 그리고 아주 긴 제목입니다 정말',
      body: '이 포스팅은 제공받아 작성했습니다.\n\n■ 📍 위치\n본문\n[사진] 외관',
      hashtags: '#포항맛집',
      titleCandidates: ['포항 헤드스파 100만원 후기 그리고 아주 긴 제목입니다 정말', '포항 헤드스파 후기'],
    },
  })
  assert.ok(html.includes('data-testid="thumbnail-section"'))
  assert.ok(html.includes('해폭칼형 통일 썸네일'))
  assert.ok(html.includes('data-testid="thumbnail-card"'), '썸네일은 접힌 아코디언이 아니라 바로 그려진다')
  assert.ok(html.includes('data-testid="thumb-preset-cream"'))
  assert.ok(html.includes('data-testid="summary-card-maker"'))
  assert.ok(html.includes('data-testid="paste-course"'))
  assert.ok(html.includes('붙여넣기 5분 코스'))
  assert.ok(html.includes('data-testid="title-chip-0"'))
  assert.ok(html.includes('추천'))
  assert.ok(html.includes('25자로 자르기'), '25자 초과 시 자동 컷 버튼')
  assert.ok(html.includes('data-testid="title-reroll"'))
})

fs.rmSync(tempDir, { recursive: true, force: true })

/* ------------------------------------------------------------------ */

console.log(results.join('\n'))
console.log(`\n업그레이드 시험 ${pass}건 통과${results.some((r) => r.startsWith('❌')) ? ' · 실패 있음' : ''}`)
