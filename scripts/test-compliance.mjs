// 규제 업종 금지 표현·허위 체험담(compliance.js) + 공정위 표기 4종(disclosure.js) 검증
// 실행: node scripts/test-compliance.mjs
import assert from 'node:assert/strict'
import { regulatedIssues, detectRegulated } from '../src/lib/compliance.js'
import { disclosureCheck } from '../src/lib/disclosure.js'
import { analyze } from '../src/lib/checks.js'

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

const camp = (patch = {}) => ({
  industry: 'beauty',
  business: { name: '포항 두피샵' },
  conditions: { provide: '두피 케어 1회 + 샴푸 1병', intro: '', keywords: ['포항 탈모'], needFairTrade: true },
  memo: '',
  ...patch,
})

check('규제: 두피·탈모 원고의 치료·발모·부작용 없음 표현을 잡는다', () => {
  const r = regulatedIssues({
    ...camp(),
    memo: '두피가 시원했어요',
    body: '탈모 치료에 도움이 되는 샴푸예요. 2주 차에 머리카락이 났어요. 부작용 없이 순해요.',
  })
  assert.ok(r.categories.includes('두피·탈모'), JSON.stringify(r.categories))
  const labels = r.issues.map((i) => i.label)
  assert.ok(labels.includes('치료'), JSON.stringify(labels))
  assert.ok(labels.some((l) => /머리카락|개선/.test(l)), JSON.stringify(labels))
  assert.ok(labels.includes('부작용 없음'), JSON.stringify(labels))
  r.issues.forEach((i) => assert.ok(i.quote && i.why))
})

check('규제: 메모에 없는 1인칭 체감 변화를 따로 알려 준다', () => {
  const r = regulatedIssues({
    ...camp(),
    memo: '두피가 시원했어요',
    body: '2주 차에 머리카락이 났어요.',
  })
  assert.equal(r.firstPerson.length, 1, JSON.stringify(r.firstPerson))
  assert.match(r.firstPerson[0].quote, /2주 차/)
})

check('규제: 메모에 근거가 있으면 체험담으로 몰지 않는다', () => {
  const r = regulatedIssues({
    ...camp(),
    memo: '2주 차에 머리카락이 난 것 같아요',
    body: '2주 차에 머리카락이 났어요.',
  })
  assert.equal(r.firstPerson.length, 0, JSON.stringify(r.firstPerson))
})

check('규제: 효능 표현이 없는 원고는 통과시킨다', () => {
  const r = regulatedIssues({
    ...camp(),
    memo: '향이 좋았어요',
    body: '샴푸 거품이 부드럽고 향이 좋았어요. 전성분과 사용 방법을 확인했어요.',
  })
  assert.ok(r.categories.includes('두피·탈모'))
  assert.equal(r.issues.length, 0, JSON.stringify(r.issues))
  assert.equal(r.firstPerson.length, 0)
})

check('규제: 화장품 여드름 개선·재생 표현을 잡는다', () => {
  const r = regulatedIssues({
    industry: 'beauty',
    business: { name: '포항 스킨랩' },
    conditions: { provide: '수분 크림 1개', keywords: ['여드름 크림'] },
    memo: '발림성이 좋았어요',
    body: '여드름 개선에 좋고 피부 재생에 도움을 줘요.',
  })
  assert.ok(r.categories.includes('피부·화장품'), JSON.stringify(r.categories))
  assert.ok(r.issues.some((i) => /여드름/.test(i.label)), JSON.stringify(r.issues))
})

check('규제: 의료·시술 완치·부작용 없음·전후 비교를 잡는다', () => {
  const r = regulatedIssues({
    industry: 'beauty',
    business: { name: '포항 피부과의원' },
    conditions: { provide: '레이저 시술 1회', keywords: ['포항 피부과'] },
    memo: '상담이 친절했어요',
    body: '한 번에 완치됐어요. 부작용이 없고 전후 비교 사진도 남겼어요.',
  })
  assert.ok(r.categories.includes('의료·시술'), JSON.stringify(r.categories))
  const labels = r.issues.map((i) => i.label).join(' | ')
  assert.match(labels, /완치/)
  assert.match(labels, /부작용 없음/)
  assert.match(labels, /전후 비교/)
})

check('규제: 건강기능식품 질병명·개선 표현을 잡고, 식약처 문구는 봐준다', () => {
  const r = regulatedIssues({
    industry: 'product',
    business: { name: '포항 유산균' },
    conditions: { provide: '유산균 1박스', keywords: ['포항 유산균'] },
    memo: '맛이 상큼했어요',
    body: '유산균 먹고 배변이 정상화됐어요. 위염에도 좋아요. 장 건강에 도움을 줄 수 있습니다.',
  })
  assert.ok(r.categories.includes('건강기능식품'), JSON.stringify(r.categories))
  assert.ok(r.issues.some((i) => /개선|정상화/.test(i.label + i.quote)), JSON.stringify(r.issues))
  assert.ok(!r.issues.some((i) => /도움을 줄 수 있/.test(i.quote)), '식약처 문구를 잡았어요')
})

check('규제: 맛집 원고에는 규제 업종을 적용하지 않는다', () => {
  const r = regulatedIssues({
    industry: 'food',
    business: { name: '퐝물회' },
    conditions: { provide: '물회 2인 세트', keywords: ['포항 물회'] },
    memo: '국물이 시원했어요',
    body: '국물이 진하고 면이 쫄깃했어요. 주차는 매장 뒤 2시간 무료예요.',
  })
  assert.deepEqual(r.categories, [])
  assert.equal(r.issues.length, 0)
  assert.equal(r.firstPerson.length, 0)
})

check('규제: 업종(beauty)만으로도 필터가 켜진다', () => {
  const cats = detectRegulated({
    industry: 'beauty',
    business: { name: '양덕 헤어샵' },
    conditions: {},
    memo: '',
    title: '',
    body: '',
  })
  assert.ok(cats.includes('뷰티·미용'), JSON.stringify(cats))
})

check('검수: analyze가 regulated 결과와 체크리스트를 채운다', () => {
  const base = {
    conditions: { keywords: [], hashtags: [], needFairTrade: true, needMap: false, needVideo: false },
    checklist: {},
    settings: {},
    tone: {},
    mode: 'review',
    industry: 'beauty',
  }
  const bad = analyze({
    ...base,
    business: { name: '포항 두피샵' },
    memo: '두피가 시원했어요',
    draft: { title: '포항 탈모 샴푸 후기', body: '탈모 치료에 좋은 샴푸예요.', hashtags: '' },
  })
  assert.ok(bad.regulated.issues.length >= 1)
  assert.equal(bad.checklist.find((i) => i.id === 'regulated').checked, false)
  const good = analyze({
    ...base,
    business: { name: '퐝물회' },
    memo: '국물이 시원했어요',
    draft: { title: '포항 물회 후기', body: '국물이 시원했어요.', hashtags: '' },
  })
  assert.equal(good.checklist.find((i) => i.id === 'regulated').checked, true)
})

check('공정위 표기: 4종 문구를 만들고 본문 표기를 알아본다', () => {
  const provided = disclosureCheck({
    body: '이 포스팅은 퐝물회에서 물회 2인 세트를 제공받아 작성했습니다.',
    conditions: { provide: '물회 2인 세트', needFairTrade: true },
    business: { name: '퐝물회' },
  })
  assert.deepEqual(provided.found, ['provided'])
  assert.equal(provided.ok, true)
  assert.equal(provided.types.length, 4)
  assert.match(provided.types[0].text, /퐝물회에서 물회 2인 세트를 제공받아 작성했습니다/)

  const paid = disclosureCheck({
    body: '이 글은 원고료를 받아 작성했어요.',
    conditions: { needFairTrade: true },
    business: { name: '퐝물회' },
  })
  assert.deepEqual(paid.found, ['paid'])

  const affiliate = disclosureCheck({
    body: '이 글의 제휴 링크를 통한 구매가 발생하면 수수료를 받을 수 있어요.',
    conditions: { needFairTrade: true },
  })
  assert.deepEqual(affiliate.found, ['affiliate'])

  const none = disclosureCheck({ body: '그냥 후기예요.', conditions: { needFairTrade: true } })
  assert.deepEqual(none.found, [])
  assert.equal(none.ok, false)

  const notNeeded = disclosureCheck({ body: '그냥 후기예요.', conditions: { needFairTrade: false } })
  assert.equal(notNeeded.ok, true)
})

check('공정위 표기: 받침에 따라 을/를을 맞춘다', () => {
  const a = disclosureCheck({ body: '', conditions: { provide: '물회 2인 세트', needFairTrade: true }, business: { name: '퐝물회' } })
  assert.match(a.types[0].text, /세트를 제공받아/)
  const b = disclosureCheck({ body: '', conditions: { provide: '수분 크림', needFairTrade: true }, business: { name: '포항 스킨랩' } })
  assert.match(b.types[0].text, /크림을 제공받아/)
  const c = disclosureCheck({ body: '', conditions: { provide: '두피 케어 1회', needFairTrade: true }, business: { name: '포항 두피샵' } })
  assert.match(c.types[3].text, /1회를 제공받고 원고료를 받아/)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과`)
