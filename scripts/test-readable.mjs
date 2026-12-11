// 가독성 줄바꿈(readable.js) 검증 — 자연스러운 끊기·3문장 빈 줄·서식 마커 닫기·내용 보존
// 실행: node scripts/test-readable.mjs
import assert from 'node:assert/strict'
import {
  toReadableLines,
  splitLongLine,
  balanceMarkers,
  contentChars,
  plainLen,
} from '../src/lib/readable.js'
import { toShortLines, toSentenceLines } from '../src/lib/shortline.js'
import { compareInvariants, snapshot } from '../src/lib/invariants.js'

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

const lines = (text) => text.split('\n')
const bodyLines = (text) => lines(text).filter((l) => l.trim())

const LONG =
  '평일 12시 반에 갔더니 대기 15분이 걸렸고, 1만 2천 원 정식에 반찬이 일곱 가지 나왔는데 혼밥하기엔 창가 네 석이 좋았어요.'

check('가독성: 긴 문장을 쉼표·연결어미에서 끊는다', () => {
  const out = bodyLines(toReadableLines(LONG).text)
  assert.ok(out.length > 1, '한 줄로 남았어요')
  // 끊긴 자리는 쉼표나 연결어미(~고·~는데·~지만) 뒤여야 한다.
  out.slice(0, -1).forEach((l) => {
    assert.match(l, /(,|고|며|는데|은데|인데|지만|면|니까|라서|어서|아서|으며|하고|해서|하면|거나|면서|도록|더니)$/, `어색한 자리에서 끊겼어요: ${l}`)
  })
})

check('가독성: 기본 36자를 넘기지 않는다', () => {
  const out = bodyLines(toReadableLines(LONG).text)
  out.forEach((l) => assert.ok(plainLen(l) <= 36, `${plainLen(l)}자: ${l}`))
})

check('가독성: 어절 2~3개로 무조건 자르지 않는다 (예전 shortline 결함)', () => {
  const out = bodyLines(toReadableLines(LONG).text)
  const words = out.map((l) => l.split(/\s+/).length)
  assert.ok(Math.max(...words) >= 4, `모든 줄이 너무 짧아요: ${words.join(',')}`)
})

check('가독성: 글자 수(공백 제외)와 내용이 그대로다', () => {
  const out = toReadableLines(LONG).text
  assert.equal(contentChars(out), contentChars(LONG))
})

check('가독성: 문장 3개마다 빈 줄을 넣는다', () => {
  const text = [
    '첫 번째 문장이에요.',
    '두 번째 문장이에요.',
    '세 번째 문장이에요.',
    '네 번째 문장이에요.',
    '다섯 번째 문장이에요.',
    '여섯 번째 문장이에요.',
  ].join(' ')
  const out = toReadableLines(text).text
  assert.ok(/\n\n/.test(out), '빈 줄이 없어요')
  const blocks = out.split(/\n\s*\n/)
  assert.equal(blocks.length, 2, blocks.join(' | '))
  assert.equal(blocks[0].split('\n').length, 3)
  assert.equal(blocks[1].split('\n').length, 3)
})

check('가독성: 원래 문단 사이 빈 줄은 그대로 둔다', () => {
  const out = toReadableLines('첫 문단이에요.\n\n둘째 문단이에요.').text
  assert.equal(out, '첫 문단이에요.\n\n둘째 문단이에요.')
})

check('가독성: 두 번 눌러도 결과가 같다 (반복 적용 안전)', () => {
  const once = toReadableLines(LONG).text
  const twice = toReadableLines(once).text
  assert.equal(twice, once)
})

check('가독성: 줄을 넘어간 **·== 표시를 줄마다 닫고 다시 연다', () => {
  const text =
    '**오늘 먹은 메뉴는 매생이굴칼국수였는데, 국물이 진하고 면이 쫄깃해서 다음에 또 먹고 싶은 메뉴였어요.**'
  const out = bodyLines(toReadableLines(text, { maxLen: 20 }).text)
  assert.ok(out.length > 1, '한 줄로 남았어요')
  out.forEach((l) => {
    assert.equal((l.match(/\*\*/g) || []).length % 2, 0, `** 짝이 안 맞아요: ${l}`)
  })
  assert.equal(contentChars(out.join('\n')), contentChars(text))
})

check('가독성: 소제목·사진 자리·해시태그 줄은 건드리지 않는다', () => {
  const text = [
    '■ 📍 위치와 주차',
    '[사진] 가게 외관과 간판이며 주차장 입구까지 한 장에 담았어요',
    '#포항맛집 #포항물회 #영일대맛집',
    '[확인 필요] 라스트오더 시간은 방문 전에 확인해 주세요',
  ].join('\n')
  const out = lines(toReadableLines(text).text)
  assert.deepEqual(out, lines(text))
})

check('가독성: 끊을 자리가 없는 아주 긴 줄만 띄어쓰기에서 나눈다', () => {
  const text = '가나다라마바사아자차카타파하하나둘셋넷다섯여섯일곱여덟아홉열 스물서른마흔쉰예순일흔여든아흔백천만'
  const out = splitLongLine(text, 20)
  assert.ok(out.length > 1, '아주 긴 줄이 그대로예요')
  assert.equal(contentChars(out.join('\n')), contentChars(text))
})

check('가독성: 짧은 줄형은 20자 기준, 문장형은 한 줄 한 문장', () => {
  const short = bodyLines(toShortLines(LONG).text)
  short.forEach((l) => assert.ok(plainLen(l) <= 26, `${plainLen(l)}자: ${l}`))
  const twoSentences = `${LONG} 다음에 또 가고 싶어지는 맛이었어요!`
  const sentence = bodyLines(toSentenceLines(twoSentences).text)
  assert.equal(sentence.length, 2, sentence.join(' | '))
  assert.equal(contentChars(toSentenceLines(twoSentences).text), contentChars(twoSentences))
})

check('가독성: 서식 마커만 닫아도 내용(글자)은 그대로다', () => {
  assert.deepEqual(balanceMarkers(['**굵게 시작', '이어지는 줄**']), ['**굵게 시작**', '**이어지는 줄**'])
})

check('불변 검증: 줄바꿈만 바꾼 결과는 숫자·소제목·키워드가 그대로다', () => {
  const before = {
    title: '포항 물회 맛집 퐝물회',
    body: `■ 📍 위치와 주차\n${LONG}\n\n■ ✅ 3줄 요약\n・ 퐝물회는 포항 북구 해안로에 있어요\n・ 정식 12,000원에 반찬 일곱 가지\n・ 11:00~21:00 영업`,
    hashtags: '#포항물회 #퐝물회',
  }
  const out = toReadableLines(before.body).text
  const kw = ['포항 물회']
  const result = compareInvariants(snapshot(before, kw), snapshot({ ...before, body: out }, kw))
  assert.ok(result.ok, result.changes.join(' / '))
})

check('불변 검증: 숫자가 빠지면 잡아낸다', () => {
  const before = { title: 't', body: '정식 12,000원이고 11:00에 열어요', hashtags: '' }
  const after = { title: 't', body: '정식 12,000원이고 열어요', hashtags: '' }
  const result = compareInvariants(snapshot(before, []), snapshot(after, []))
  assert.equal(result.ok, false)
  assert.match(result.changes.join(' '), /숫자/)
})

check('불변 검증: 필수 키워드 횟수가 줄면 잡아낸다', () => {
  const before = { title: '포항 물회', body: '포항 물회 맛집이에요', hashtags: '' }
  const after = { title: '포항 물회', body: '맛집이에요', hashtags: '' }
  const result = compareInvariants(snapshot(before, ['포항 물회']), snapshot(after, ['포항 물회']))
  assert.equal(result.ok, false)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과`)
