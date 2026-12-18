// 사진 보정·모자이크·블로그 크기 검증
// 실행: node scripts/test-photoedit.mjs
import assert from 'node:assert/strict'
import {
  BLOG_PHOTO,
  ENHANCE,
  LIMITS,
  MAX_MOSAIC,
  applyMosaic,
  applyTone,
  autoEdit,
  editLabel,
  editPixels,
  emptyEdit,
  hasEdit,
  normalizeDrag,
  normalizeEdit,
  normalizeRectOf,
  photoFileName,
  photoImgStyle,
  pixelateRect,
  pushRect,
  scaledSize,
  sharpenPixels,
} from '../src/lib/photoEdit.js'
import {
  buildClipboardImages,
  buildPostHtml,
  clipboardSize,
  photoSlotCount,
} from '../src/lib/richcopy.js'
import { normalizeState } from '../src/lib/store.js'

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
async function checkAsync(name, fn) {
  try {
    await fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

const pixels = (width, height, painter) => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const [r, g, b] = painter(x, y)
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  }
  return { data, width, height }
}
const at = (px, x, y) => {
  const i = (y * px.width + x) * 4
  return [px.data[i], px.data[i + 1], px.data[i + 2]]
}

/* 1. 내보내는 크기 — 블로그 PC·폰 겸용 */
check('크기: 블로그 사진은 가로 860px, HTML은 740px로 폭을 박는다', () => {
  assert.equal(BLOG_PHOTO.width, 860)
  assert.equal(BLOG_PHOTO.htmlWidth, 740)
  const style = photoImgStyle()
  assert.match(style, /width:740px/)
  assert.match(style, /max-width:100%/)
  assert.match(style, /height:auto/)
})

check('크기: 가로가 길면 860px로 줄이고 비율을 지킨다', () => {
  assert.deepEqual(scaledSize(4032, 3024, 860), { width: 860, height: 645 })
  assert.deepEqual(scaledSize(3800, 2850, BLOG_PHOTO.width), { width: 860, height: 645 })
})

check('크기: 세로 사진도 가로 기준으로만 줄인다', () => {
  assert.deepEqual(scaledSize(1200, 1600, 860), { width: 860, height: 1147 })
})

check('크기: 작은 사진은 늘리지 않는다 (원본 화질 보존)', () => {
  assert.deepEqual(scaledSize(420, 560, 860), { width: 420, height: 560 })
  assert.deepEqual(scaledSize(1, 1, 860), { width: 1, height: 1 })
})

/* 2. 보정 값 저장 모양 */
check('보정: 새 사진은 자동 보정이 켜진 채로 온다', () => {
  const e = autoEdit()
  assert.equal(e.on, true)
  assert.equal(e.brightness, ENHANCE.brightness)
  assert.deepEqual(e.mosaic, [])
})

check('보정: 값은 범위를 넘지 않게 잘라 저장한다', () => {
  const e = normalizeEdit({ on: true, brightness: 999, contrast: -999, saturation: 51, warmth: -90, sharpen: 500 })
  assert.equal(e.brightness, LIMITS.brightness[1])
  assert.equal(e.contrast, LIMITS.contrast[0])
  assert.equal(e.saturation, LIMITS.saturation[1])
  assert.equal(e.warmth, LIMITS.warmth[0])
  assert.equal(e.sharpen, LIMITS.sharpen[1])
})

check('보정: 저장 안 된 값(undefined)은 원본 그대로다', () => {
  const e = normalizeEdit(undefined)
  assert.deepEqual(e, emptyEdit())
  assert.equal(hasEdit(e), false)
})

check('보정: 한 항목이라도 걸려 있으면 적용된 것으로 본다', () => {
  assert.equal(hasEdit(autoEdit()), true)
  assert.equal(hasEdit({ ...emptyEdit(), mosaic: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] }), true)
  assert.equal(hasEdit({ ...emptyEdit(), on: true }), false)
})

check('보정: 배지는 보정·모자이크를 짧게 알려 준다', () => {
  assert.equal(editLabel(autoEdit()), '보정')
  assert.equal(editLabel({ ...autoEdit(), mosaic: [{ x: 0, y: 0, w: 0.2, h: 0.2 }, { x: 0.5, y: 0.5, w: 0.2, h: 0.2 }] }), '보정 · 모자이크 2곳')
  assert.equal(editLabel(emptyEdit()), '')
})

check('보정: 예전 저장값(모자이크 없음)도 열린다', () => {
  const e = normalizeEdit({ on: true, brightness: 5 })
  assert.equal(e.brightness, 5)
  assert.deepEqual(e.mosaic, [])
})

/* 3. 픽셀 보정 */
check('톤: 밝기를 올리면 실제로 밝아진다', () => {
  const px = pixels(2, 1, () => [100, 100, 100])
  applyTone(px, { brightness: 20 })
  assert.ok(at(px, 0, 0)[0] > 120)
})

check('톤: 대비를 올리면 밝은 곳은 더 밝고 어두운 곳은 더 어두워진다', () => {
  const px = pixels(2, 1, (x) => (x === 0 ? [60, 60, 60] : [200, 200, 200]))
  applyTone(px, { contrast: 20 })
  assert.ok(at(px, 0, 0)[0] < 60)
  assert.ok(at(px, 1, 0)[0] > 200)
})

check('톤: 채도를 낮추면 회색에 가까워진다', () => {
  const px = pixels(1, 1, () => [200, 60, 60])
  applyTone(px, { saturation: -40 })
  const [r, g, b] = at(px, 0, 0)
  assert.ok(r - b < 100)
  assert.ok(g > 60)
})

check('톤: 따뜻한 톤은 빨강을 올리고 파랑을 내린다', () => {
  const px = pixels(1, 1, () => [128, 128, 128])
  applyTone(px, { warmth: 20 })
  const [r, g, b] = at(px, 0, 0)
  assert.ok(r > 128)
  assert.ok(b < 128)
  assert.equal(g, 128)
})

check('톤: 보정이 0이면 픽셀을 건드리지 않는다', () => {
  const px = pixels(1, 1, () => [128, 128, 128])
  applyTone(px, { brightness: 0, contrast: 0, saturation: 0, warmth: 0 })
  assert.deepEqual(at(px, 0, 0), [128, 128, 128])
})

check('선명도: 경계의 차이를 키운다 (가장자리만)', () => {
  const px = pixels(3, 1, (x) => (x === 1 ? [200, 200, 200] : [100, 100, 100]))
  const before = at(px, 1, 0)[0]
  sharpenPixels(px, 40)
  assert.ok(at(px, 1, 0)[0] > before)
})

/* 4. 모자이크 */
check('모자이크: 영역 안이 한 색으로 뭉개진다', () => {
  const px = pixels(40, 40, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255]))
  pixelateRect(px, { x: 0, y: 0, w: 1, h: 1 }, { cell: 10 })
  // 맨 왼쪽 블록과 그 안쪽은 같은 색이어야 한다
  assert.deepEqual(at(px, 0, 0), at(px, 9, 9))
})

check('모자이크: 영역 밖 픽셀은 그대로 둔다', () => {
  const px = pixels(20, 20, (x) => (x < 10 ? [255, 0, 0] : [0, 0, 255]))
  const before = at(px, 15, 15)
  applyMosaic(px, [{ x: 0, y: 0, w: 0.25, h: 0.25 }])
  assert.deepEqual(at(px, 15, 15), before)
})

check('모자이크: 끌어서 그린 영역은 0~1 비율로 저장된다', () => {
  const rect = normalizeDrag({ x: 0.6, y: 0.5 }, { x: 0.2, y: 0.1 })
  assert.deepEqual(rect, { x: 0.2, y: 0.1, w: 0.4, h: 0.4 })
})

check('모자이크: 너무 작게 그은 손가락은 버린다', () => {
  assert.equal(normalizeDrag({ x: 0.5, y: 0.5 }, { x: 0.502, y: 0.501 }), null)
})

check('모자이크: 화면 밖으로 끌어도 사진 안으로 잘린다', () => {
  const rect = normalizeDrag({ x: -0.4, y: 0.2 }, { x: 1.6, y: 1.4 })
  assert.deepEqual(rect, { x: 0, y: 0.2, w: 1, h: 0.8 })
})

check('모자이크: 너무 많은 영역은 최근 것만 남긴다', () => {
  let rects = []
  for (let i = 0; i < MAX_MOSAIC + 5; i += 1) {
    rects = pushRect(rects, { x: 0.1, y: 0.1, w: 0.1, h: 0.1 })
  }
  assert.equal(rects.length, MAX_MOSAIC)
})

check('보정+모자이크: 둘 다 한 번에 적용된다', () => {
  const px = pixels(20, 20, () => [120, 120, 120])
  editPixels(px, { ...autoEdit(), mosaic: [{ x: 0, y: 0, w: 1, h: 1 }] })
  assert.ok(at(px, 10, 10)[0] > 120)
  assert.deepEqual(at(px, 0, 0), at(px, 19, 19))
})

check('모자이크: 보정이 꺼져 있어도 모자이크는 남는다', () => {
  const px = pixels(20, 20, (x, y) => [(x * 11) % 256, (y * 13) % 256, 40])
  assert.notDeepEqual(at(px, 0, 0), at(px, 3, 3))
  editPixels(px, { ...emptyEdit(), mosaic: [{ x: 0, y: 0, w: 1, h: 1 }] })
  assert.deepEqual(at(px, 0, 0), at(px, 3, 3))
})

/* 5. 서식 복사 HTML에 사진 넣기 */
const BODY = `이 포스팅은 제공받아 작성했습니다.

■ 📍 위치

건물 4층이에요.

[사진] 건물 외관과 간판

[사진] 주차장

[지도] 네이버 지도

[사진] 마무리 사진`

check('서식: 사진을 넣으면 width(740px)·max-width:100% 스타일로 들어간다', () => {
  const html = buildPostHtml(BODY, { images: { 1: 'data:image/jpeg;base64,AAA' } })
  assert.match(html, /<img src="data:image\/jpeg;base64,AAA"/)
  assert.match(html, /width:740px/)
  assert.match(html, /max-width:100%/)
  assert.match(html, /alt="건물 외관과 간판"/)
})

check('서식: 사진 번호는 지도·동영상 자리를 건너뛰고 사진만 센다', () => {
  const html = buildPostHtml(BODY, { images: { 1: 'A', 2: 'B', 3: 'C' } })
  assert.match(html, /<img src="A"/)
  assert.match(html, /<img src="B"/)
  assert.match(html, /<img src="C"/)
  // 지도 자리는 그대로 회색 안내
  assert.match(html, /\[지도\] 네이버 지도/)
})

check('서식: 사진을 안 넣으면 지금처럼 회색 사진 자리로 남는다', () => {
  const html = buildPostHtml(BODY)
  assert.doesNotMatch(html, /<img/)
  assert.match(html, /color:#8b95a1/)
  assert.match(html, /\[사진\] 건물 외관과 간판/)
})

check('서식: 사진 자리 수를 센다 (붙일 수 있는 사진 장수)', () => {
  assert.equal(photoSlotCount(BODY), 3)
  assert.equal(photoSlotCount('사진 없음'), 0)
})

await checkAsync('서식: 클립보드 사진은 순서대로 1번부터 담는다', async () => {
  const photos = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]
  const images = await buildClipboardImages(photos, async (photo) => `data:${photo.id}`)
  assert.deepEqual(images, { 1: 'data:p1', 2: 'data:p2', 3: 'data:p3' })
})

await checkAsync('서식: 사진을 너무 많이 담지 않는다 (클립보드 무게 제한)', async () => {
  const photos = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}` }))
  const images = await buildClipboardImages(photos, async (photo) => `data:${photo.id}`, { limit: 15 })
  assert.equal(Object.keys(images).length, 15)
})

check('서식: 클립보드 크기를 재서 너무 무거우면 걸러 낸다', () => {
  assert.ok(clipboardSize({ 1: 'a'.repeat(100) }) === 100)
  assert.ok(clipboardSize({}) === 0)
})

/* 6. 저장·내보내기 이름 */
check('파일명: 순서 번호와 설명으로 만든다 (01_… 순서)', () => {
  assert.equal(photoFileName({ name: 'KakaoTalk_1.jpg', caption: '건물 외관' }, 0), '01_건물 외관.jpg')
  assert.equal(photoFileName({ name: 'IMG_0032.jpeg', caption: '' }, 11), '12_IMG_0032.jpg')
})

check('파일명: 윈도에서 못 쓰는 글자는 지운다', () => {
  const name = photoFileName({ name: 'a/b:c*.jpg', caption: '얼굴/모자이크' }, 2)
  assert.doesNotMatch(name, /[\\/:*?"<>|]/)
})

/* 7. 저장된 작업에 보정 값이 남는가 */
check('저장: 백업·복원을 거쳐도 사진 보정 값이 남는다', () => {
  const state = normalizeState({
    campaigns: [
      {
        id: 'c1',
        name: '모모두피탈모센터',
        photos: [
          {
            id: 'p1',
            name: 'a.jpg',
            caption: '정수리',
            thumb: 'data:image/jpeg;base64,AAA',
            edit: { on: true, brightness: 12, mosaic: [{ x: 0.2, y: 0.3, w: 0.1, h: 0.1 }] },
          },
        ],
      },
    ],
  })
  const photo = state.campaigns[0].photos[0]
  assert.equal(photo.edit.on, true)
  assert.equal(photo.edit.brightness, 12)
  assert.equal(photo.edit.mosaic.length, 1)
})

check('저장: 보정 값이 없는 예전 사진도 그대로 열린다', () => {
  const state = normalizeState({
    campaigns: [{ id: 'c1', name: '예전 글', photos: [{ id: 'p1', thumb: 'data:image/jpeg;base64,AAA' }] }],
  })
  assert.deepEqual(state.campaigns[0].photos[0].edit, emptyEdit())
})

console.log(results.join('\n'))
console.log(`\n사진 보정 시험 ${pass}건 통과`)
