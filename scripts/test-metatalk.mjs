// 작성 과정 문장(AI 티) 검출·예방(metaTalk.js) 검증
// 실행: node scripts/test-metatalk.mjs
import assert from 'node:assert/strict'
import {
  metaTalkOf,
  metaTalkSentences,
  stripMetaTalk,
  isStrongMetaTalk,
} from '../src/lib/metaTalk.js'
import { analyze } from '../src/lib/checks.js'
import { buildPrompt } from '../src/lib/prompt.js'
import { buildFreePrompt } from '../src/lib/freePrompt.js'

let pass = 0
const results = []

function check(name, fn) {
  try {
    fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

check('검출: 브리프·제공된 자료·확인 필요를 잡는다', () => {
  assert.ok(metaTalkOf('브리프에 있는 내용만 정리했어요.'))
  assert.ok(metaTalkOf('제공된 자료를 바탕으로 작성했습니다.'))
  assert.ok(metaTalkOf('이 가격은 확인이 필요합니다.'))
  assert.ok(metaTalkOf('확인되지 않아 단정할 수 없습니다.'))
  assert.ok(metaTalkOf('작성 과정에서 정리한 내용이에요.'))
  assert.ok(metaTalkOf('근거가 부족해서 적지 않았어요.'))
})

check('검출: [확인 필요]·(확인) 표시만 있는 줄은 잡지 않는다', () => {
  assert.equal(metaTalkOf('[확인 필요]'), null)
  assert.equal(metaTalkOf('(확인)'), null)
  assert.equal(metaTalkOf('⏰ 영업시간 : [확인 필요]'), null)
})

check('검출: 정상 후기 문장은 잡지 않는다 (오탐 방지)', () => {
  const ok = [
    '제공된 수건은 깨끗했어요.',
    '국물이 진하고 면이 쫄깃했어요.',
    '주차장은 매장 뒤에 있고 2시간 무료였어요.',
    '직원이 메뉴를 자세히 설명해 주셨어요.',
    '자료실 같은 조용한 공간도 있었어요.',
  ]
  ok.forEach((s) => assert.equal(metaTalkOf(s), null, s))
})

check('검출: 제목·본문·해시태그를 문장 단위로 인용한다', () => {
  const found = metaTalkSentences({
    title: '포항 물회 맛집 후기',
    body: '국물이 진했어요. 제공된 자료 기준으로 정리하면 다음과 같아요.\n\n가격은 확인이 필요합니다.',
    hashtags: '#포항물회',
  })
  assert.equal(found.length, 2, JSON.stringify(found))
  assert.equal(found[0].where, 'body')
  assert.match(found[0].quote, /제공된 자료/)
  assert.match(found[1].quote, /확인/)
})

check('예방: 넘기기 전에 작성 과정 문장만 덜어 내고 사실은 남긴다', () => {
  const memo = '12시 반에 갔더니 15분 기다렸어요. 제공된 정보에 따르면 예약이 필요하다고 해요.\n물회가 시원했어요.'
  const stripped = stripMetaTalk(memo)
  assert.ok(!/제공된 정보/.test(stripped), stripped)
  assert.match(stripped, /15분 기다렸어요/)
  assert.match(stripped, /물회가 시원했어요/)
})

check('검수: analyze가 metaTalk 문장과 체크리스트 항목을 돌려준다', () => {
  const base = {
    conditions: { keywords: [], hashtags: [], needFairTrade: false, needMap: false, needVideo: false },
    checklist: {},
    settings: {},
    tone: {},
    business: { name: '퐝물회' },
    mode: 'review',
    memo: '물회가 시원했어요',
    industry: 'food',
  }
  const bad = analyze({
    ...base,
    draft: { title: '퐝물회 후기', body: '물회가 시원했어요. 제공된 자료 기준으로 정리했어요.', hashtags: '' },
  })
  assert.equal(bad.metaTalk.length, 1)
  assert.equal(bad.checklist.find((i) => i.id === 'meta_talk').checked, false)
  const good = analyze({
    ...base,
    draft: { title: '퐝물회 후기', body: '물회가 시원했어요.', hashtags: '' },
  })
  assert.equal(good.metaTalk.length, 0)
  assert.equal(good.checklist.find((i) => i.id === 'meta_talk').checked, true)
})

check('프롬프트: 메모의 작성 과정 문장은 AI에게 넘기지 않는다', () => {
  const campaign = {
    name: '퐝물회',
    mode: 'review',
    industry: 'food',
    tone: { referenceStyle: 'custom-gpt', lineMode: 'short', speech: 'polite' },
    blog: { presetId: 'custom' },
    outputScope: 'blog',
    conditions: { keywords: ['포항 물회'], provide: '물회 2인 세트', needFairTrade: true, minChars: 1000 },
    business: { name: '퐝물회', address: '경북 포항시 북구 해안로 12' },
    memo: '12시 반에 갔더니 15분 기다렸어요. 브리프에 있는 내용만 정리했습니다.',
  }
  const prompt = buildPrompt({ campaign, settings: {}, voice: { samples: '지난 글. 제공된 자료 기준으로 썼어요.' } })
  assert.ok(!/브리프에 있는 내용만/.test(prompt), '메모의 메타 문장이 프롬프트에 남았어요')
  assert.match(prompt, /15분 기다렸어요/)
  assert.ok(!/제공된 자료 기준으로 썼어요/.test(prompt), '말투 샘플의 메타 문장이 남았어요')
  // 규칙 자체는 프롬프트에 남아 AI가 다시 쓰지 않도록 한다.
  assert.match(prompt, /작업 과정을 설명하는 문장은/)
  const free = buildFreePrompt(campaign)
  assert.ok(!/브리프에 있는 내용만/.test(free))
  assert.match(free, /15분 기다렸어요/)
})

check('문장 필터: 확실한 메타 문장만 강한 패턴으로 잡는다', () => {
  assert.equal(isStrongMetaTalk('제공된 자료 기준으로 정리했어요.'), true)
  assert.equal(isStrongMetaTalk('제공된 수건은 깨끗했어요.'), false)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과`)
