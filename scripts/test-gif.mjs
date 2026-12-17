// 동영상 → 움짤(GIF) 변환 시험
// 실행: node scripts/test-gif.mjs
//
// 확인하는 것
//  1) 블로그용 기준(가로 480px · 8fps · 앞 4초)으로 길이·크기를 자른다
//  2) 만든 GIF가 진짜 GIF89a 파일이고, 반복·지연·장면 수가 맞다 (바이트를 직접 읽어 확인)
//  3) 보관함 용량(4.6MB)을 넘지 않게 동영상 수에 따라 담는 크기를 나눈다
//  4) 움짤이 캠페인·보관함 저장본에 담기고 다시 열어도 남는다 (예전 글과 호환)
//  5) 화면 없이도(노드) 동영상 항목을 만들면 오류 없이 첫 장면 없이 넘어간다
//  6) 4초보다 긴 영상은 시작 지점(슬라이더)을 골라 다른 구간으로 다시 만들 수 있다
import assert from 'node:assert/strict'
import {
  GIF_BUDGET,
  GIF_PRESET,
  GIF_TRIM,
  chooseStoredGif,
  clampStart,
  clipSeconds,
  dataUrlBytes,
  downscaleFrame,
  encodeGif,
  fitGifSize,
  formatSec,
  frameTimes,
  gifDataUrl,
  gifFileName,
  gifStoreCap,
  gifSizeText,
  isGifUrl,
  isLiveOnlyGif,
  isVideoFile,
  skipFrames,
  toBase64,
  trimLabel,
  trimMax,
  trimRange,
  trimUiState,
} from '../src/lib/gif.js'
import {
  MAX_MEDIA,
  gifBytes,
  gifCount,
  mediaCountText,
  mediaGifBytes,
  normalizeMedia,
  readMediaFiles,
} from '../src/lib/media.js'
import { defaultState, newCampaign, normalizeState, saveState, stateBytes, withCampaignPatch } from '../src/lib/store.js'
import { applyVersion, makeVersion } from '../src/lib/archive.js'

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

/** 만든 GIF 바이트를 직접 읽어 구조를 확인한다 (헤더·반복·장면 수·지연·끝 표시) */
function parseGif(bytes) {
  const text = (from, len) => String.fromCharCode(...Array.from(bytes.subarray(from, from + len)))
  const out = {
    header: text(0, 6),
    width: bytes[6] | (bytes[7] << 8),
    height: bytes[8] | (bytes[9] << 8),
    loop: null,
    frames: [],
    complete: false,
    seen: [],
  }
  const packed = bytes[10]
  let i = 13
  if (packed & 0x80) i += 3 * (1 << ((packed & 0x07) + 1)) // 전역 색상표
  let pendingDelay = 0
  const skipBlocks = (at) => {
    let p = at
    for (;;) {
      const size = bytes[p]
      p += 1
      if (!size) return p
      p += size
    }
  }
  while (i < bytes.length) {
    const b = bytes[i]
    out.seen.push(b)
    if (b === 0x3b) {
      out.complete = i === bytes.length - 1
      i += 1
      break
    }
    if (b === 0x2c) {
      const w = bytes[i + 5] | (bytes[i + 6] << 8)
      const h = bytes[i + 7] | (bytes[i + 8] << 8)
      const framePacked = bytes[i + 9]
      i += 10
      if (framePacked & 0x80) i += 3 * (1 << ((framePacked & 0x07) + 1)) // 지역 색상표
      i += 1 // LZW 최소 코드 크기
      i = skipBlocks(i)
      out.frames.push({ width: w, height: h, delay: pendingDelay })
      pendingDelay = 0
      continue
    }
    if (b === 0x21) {
      const label = bytes[i + 1]
      i += 2
      if (label === 0xff) {
        const size = bytes[i]
        const appId = text(i + 1, size)
        const sub = i + 1 + size
        if (appId === 'NETSCAPE2.0') {
          // 0x03 0x01 <반복 횟수 lo> <반복 횟수 hi> 0x00
          out.loop = bytes[sub + 2] | (bytes[sub + 3] << 8)
        }
        i = skipBlocks(sub)
        continue
      }
      if (label === 0xf9) {
        pendingDelay = bytes[i + 2] | (bytes[i + 3] << 8)
      }
      i += 1 + bytes[i] // 블록 크기 + 내용
      i = skipBlocks(i)
      continue
    }
    throw new Error(`알 수 없는 GIF 블록 0x${b.toString(16)} (${i}번째)`)
  }
  return out
}

/** 단색 장면 하나 (RGBA) */
const solid = (width, height, [r, g, b]) => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = 255
  }
  return { data, width, height }
}

/* ---------------------------------------------------------------- */
/* 1. 길이·크기 자르기                                                 */
/* ---------------------------------------------------------------- */
await check('블로그용 기본값은 가로 480px · 8fps · 앞 4초', () => {
  assert.equal(GIF_PRESET.width, 480)
  assert.equal(GIF_PRESET.fps, 8)
  assert.equal(GIF_PRESET.maxSeconds, 4)
})

await check('영상 크기에서 움짤 크기를 정한다 (늘리지 않는다)', () => {
  assert.deepEqual(fitGifSize(1920, 1080), { width: 480, height: 270 })
  assert.deepEqual(fitGifSize(1080, 1920), { width: 480, height: 853 })
  assert.deepEqual(fitGifSize(360, 240), { width: 360, height: 240 })
  assert.deepEqual(fitGifSize(0, 0), { width: 0, height: 0 })
})

await check('긴 영상은 앞 4초만, 짧은 영상은 그 길이만큼 쓴다', () => {
  assert.equal(clipSeconds(30), 4)
  assert.equal(clipSeconds(2.5), 2.5)
  assert.equal(clipSeconds(0), 4)
  assert.equal(clipSeconds(Infinity), 4) // MediaRecorder webm은 길이가 Infinity로 온다
})

await check('4초 영상은 0.125초 간격으로 32장면을 뽑는다', () => {
  const times = frameTimes(4)
  assert.equal(times.length, 32)
  assert.equal(times[0], 0)
  assert.equal(times[1], 0.125)
  assert.equal(times[times.length - 1], 3.875) // 끝 프레임은 피한다
})

await check('1초 영상은 8장면, 아주 짧아도 2장면은 남긴다', () => {
  assert.equal(frameTimes(1).length, 8)
  assert.equal(frameTimes(0.1).length, 2)
  assert.equal(frameTimes(0.1)[0], 0)
})

await check('장면을 건너뛰면 수가 줄고, 2장면 밑으로는 내려가지 않는다', () => {
  const frames = frameTimes(4)
  assert.equal(skipFrames(frames, 1).length, 32)
  assert.equal(skipFrames(frames, 2).length, 16)
  assert.equal(skipFrames(frames.slice(0, 4), 4).length, 2)
  assert.equal(skipFrames([], 2).length, 0)
})

/* ---------------------------------------------------------------- */
/* 2. GIF 만들기                                                      */
/* ---------------------------------------------------------------- */
await check('단색 장면 3장을 GIF로 묶으면 GIF89a 파일이 된다', () => {
  const frames = [solid(8, 8, [255, 0, 0]), solid(8, 8, [0, 255, 0]), solid(8, 8, [0, 0, 255])]
  const bytes = encodeGif(frames, { delay: 125 })
  const gif = parseGif(bytes)
  assert.equal(gif.header, 'GIF89a')
  assert.equal(gif.width, 8)
  assert.equal(gif.height, 8)
  assert.equal(gif.frames.length, 3)
  assert.equal(gif.loop, 0) // 끝없이 반복
  assert.ok(gif.complete, '끝 표시(0x3B)가 마지막 바이트에 있어야 한다')
})

await check('장면 지연은 1000/fps → GIF 단위(1/100초)로 반올림된다', () => {
  const bytes = encodeGif([solid(4, 4, [10, 10, 10]), solid(4, 4, [20, 20, 20])], { delay: 125 })
  const gif = parseGif(bytes)
  assert.deepEqual(gif.frames.map((f) => f.delay), [13, 13]) // 130ms = 약 7.7fps
})

await check('색 수를 줄이면 파일이 작아진다', () => {
  // 여러 색이 섞인 장면 — 양자화 결과가 드러나게
  const width = 60
  const height = 60
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] = (x * 4) % 256
      data[i + 1] = (y * 4) % 256
      data[i + 2] = (x * y) % 256
      data[i + 3] = 255
    }
  }
  const frame = { data, width, height }
  const many = encodeGif([frame, frame], { colors: 128 }).length
  const few = encodeGif([frame, frame], { colors: 16 }).length
  assert.ok(few < many, `16색(${few})이 128색(${many})보다 작아야 한다`)
})

await check('장면이 없으면 만들지 않고 알린다', () => {
  assert.throws(() => encodeGif([]), /장면이 없어요/)
  assert.throws(() => encodeGif([{ data: new Uint8ClampedArray(0), width: 0, height: 0 }]), /장면이 없어요/)
})

await check('만든 GIF는 <img>에 바로 넣을 수 있는 주소가 된다', () => {
  const bytes = encodeGif([solid(4, 4, [1, 2, 3]), solid(4, 4, [4, 5, 6])])
  const url = gifDataUrl(bytes)
  assert.ok(url.startsWith('data:image/gif;base64,'))
  assert.equal(isGifUrl(url), true)
  assert.equal(isGifUrl('data:image/jpeg;base64,AAA'), false)
  assert.equal(dataUrlBytes(url), bytes.length)
  assert.equal(dataUrlBytes(''), 0)
  assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'))
})

await check('장면을 줄이면 크기가 줄고 픽셀은 가까운 값이 남는다', () => {
  const px = (r, g, b) => [r, g, b, 255]
  const frame = {
    data: new Uint8ClampedArray([
      ...px(255, 0, 0), ...px(255, 0, 0), ...px(0, 255, 0), ...px(0, 255, 0),
      ...px(255, 0, 0), ...px(255, 0, 0), ...px(0, 255, 0), ...px(0, 255, 0),
      ...px(0, 0, 255), ...px(0, 0, 255), ...px(255, 255, 0), ...px(255, 255, 0),
      ...px(0, 0, 255), ...px(0, 0, 255), ...px(255, 255, 0), ...px(255, 255, 0),
    ]),
    width: 4,
    height: 4,
  }
  const half = downscaleFrame(frame, 2)
  assert.equal(half.width, 2)
  assert.equal(half.height, 2)
  // 2x2로 줄면 네 귀퉁이 색이 하나씩 남는다
  assert.deepEqual(Array.from(half.data), [...px(255, 0, 0), ...px(0, 255, 0), ...px(0, 0, 255), ...px(255, 255, 0)])
  const same = downscaleFrame(frame, 10)
  assert.equal(same.width, 4)
  assert.notEqual(same.data, frame.data) // 원본을 건드리지 않는다
  assert.deepEqual(downscaleFrame(null, 100), { data: new Uint8ClampedArray(0), width: 0, height: 0 })
})

/* ---------------------------------------------------------------- */
/* 3. 보관함 용량 배분                                                 */
/* ---------------------------------------------------------------- */
await check('동영상이 많을수록 움짤 한 개에 담는 용량이 줄어든다', () => {
  assert.equal(gifStoreCap(1), GIF_BUDGET.perItem)
  assert.equal(gifStoreCap(2), Math.floor(GIF_BUDGET.total / 2))
  assert.ok(gifStoreCap(8) < gifStoreCap(2))
  assert.equal(gifStoreCap(30), GIF_BUDGET.min)
  assert.equal(gifStoreCap(0), GIF_BUDGET.perItem)
})

await check('담을 수 있는 첫 움짤을 고르고, 다 크면 비워 둔다', () => {
  const big = { dataUrl: 'data:image/gif;base64,' + 'A'.repeat(900), quality: 'full', width: 480, height: 270, frames: 32 }
  const small = { dataUrl: 'data:image/gif;base64,' + 'B'.repeat(300), quality: 'light', width: 320, height: 180, frames: 16 }
  assert.equal(chooseStoredGif([big, small], 500).quality, 'light')
  assert.equal(chooseStoredGif([big, small], 1000).quality, 'full')
  assert.equal(chooseStoredGif([big], 100).dataUrl, '')
  assert.equal(chooseStoredGif([], 100).dataUrl, '')
  assert.equal(chooseStoredGif([{ dataUrl: 'blob:abc' }], 100).dataUrl, '')
})

await check('움짤 한 개는 저장소 4.6MB 한도 안에서 1MB 아래로 묶인다', () => {
  assert.ok(GIF_BUDGET.perItem < 1_500_000)
  assert.ok(GIF_BUDGET.total < 4_600_000)
})

await check('움짤 파일 이름은 순번-이름-움짤.gif', () => {
  assert.equal(gifFileName({ name: 'KakaoTalk_20261217.mp4' }, 0), '01-KakaoTalk_20261217-움짤.gif')
  assert.equal(gifFileName({ name: '영상 움직임/1.webm' }, 9), '10-영상 움직임 1-움짤.gif')
  assert.equal(gifFileName({}, 2), '03-움짤.gif')
})

await check('동영상 파일인지 알아본다', () => {
  assert.equal(isVideoFile({ type: 'video/mp4' }), true)
  assert.equal(isVideoFile({ type: 'video/webm' }), true)
  assert.equal(isVideoFile({ type: 'image/jpeg' }), false)
  assert.equal(isVideoFile(null), false)
})

/* ---------------------------------------------------------------- */
/* 4. 캠페인·보관함에 담기                                             */
/* ---------------------------------------------------------------- */
const GIF_URL = 'data:image/gif;base64,' + 'G'.repeat(2400)
const videoItem = {
  id: 'm9',
  name: '굽는 장면.mp4',
  type: 'video',
  thumb: 'data:image/jpeg;base64,' + 'T'.repeat(600),
  w: 1080,
  h: 1920,
  gif: GIF_URL,
  gifW: 480,
  gifH: 853,
  gifFrames: 32,
  gifQuality: 'full',
}

await check('움짤이 붙은 동영상 항목이 그대로 저장·복원된다', () => {
  const list = normalizeMedia([videoItem])
  assert.equal(list[0].gif, GIF_URL)
  assert.equal(list[0].gifW, 480)
  assert.equal(list[0].gifFrames, 32)
  assert.equal(list[0].gifQuality, 'full')
  assert.equal(isLiveOnlyGif(list[0]), false)
})

await check('움짤이 아닌 값은 버린다 (예전 글·깨진 저장본)', () => {
  const list = normalizeMedia([
    { name: 'a.mp4', type: 'video', gif: 'data:image/png;base64,AAA' },
    { name: 'b.mp4', type: 'video', gif: 'data:image/gif;base64,' },
    { name: 'c.mp4', type: 'video', gif: 'blob:http://x/y' },
  ])
  assert.deepEqual(list.map((m) => m.gif), ['', '', ''])
  assert.equal(list[0].gifW, 0)
  assert.equal(list[0].gifQuality, '')
})

await check('보관함에 못 담은 움짤은 표시가 남는다', () => {
  const [m] = normalizeMedia([{ name: 'a.mp4', type: 'video', gifLiveOnly: true }])
  assert.equal(m.gif, '')
  assert.equal(isLiveOnlyGif(m), true)
})

await check('사진에는 움짤 칸이 비어 있다', () => {
  const [m] = normalizeMedia([{ name: 'a.jpg', type: 'image', thumb: 'data:image/jpeg;base64,AA' }])
  assert.equal(m.gif, '')
  assert.equal(m.gifLiveOnly, false)
})

await check('움짤 용량·개수를 센다', () => {
  assert.equal(gifCount([videoItem, { type: 'image' }]), 1)
  assert.equal(mediaGifBytes([videoItem]), GIF_URL.length)
  assert.equal(gifBytes([videoItem]), dataUrlBytes(GIF_URL))
  assert.equal(gifSizeText(videoItem), '가로 480px · 2KB')
  assert.equal(gifSizeText({}), '')
})

await check('사진 수 안내는 동영상도 함께 센다', () => {
  assert.equal(mediaCountText([{ type: 'image' }, videoItem]), '사진 1장 · 동영상 1개')
})

await check('움짤을 넣으면 저장 크기도 는다 (한도 안)', () => {
  const empty = stateBytes(withCampaignPatch(defaultState(), () => ({ media: [] })))
  const withGif = stateBytes(withCampaignPatch(defaultState(), () => ({ media: [videoItem] })))
  assert.ok(withGif > empty)
  assert.ok(withGif < 4_600_000)
})

await check('저장한 글을 다시 읽어도 움짤이 남아 있다', () => {
  const st = defaultState()
  st.campaigns.push(newCampaign({ id: 'g1', name: '움짤 글', media: [videoItem] }))
  const back = normalizeState(JSON.parse(JSON.stringify(st)))
  const c = back.campaigns.find((x) => x.id === 'g1')
  assert.equal(c.media[0].gif, GIF_URL)
  assert.equal(c.media[0].gifFrames, 32)
})

await check('보관함 저장본에도 움짤이 함께 담기고 불러오면 되살아난다', () => {
  const campaign = newCampaign({
    id: 'g2',
    name: '움짤 글',
    media: [videoItem],
    draft: { title: '제목', body: '본문 [동영상] 자리', hashtags: '#태그' },
  })
  const version = makeVersion(campaign, { id: 'v1' })
  assert.equal(version.media[0].gif, GIF_URL)
  const restored = applyVersion(newCampaign({ id: 'g2' }), version)
  assert.equal(restored.media[0].gif, GIF_URL)
  assert.equal(restored.media[0].gifW, 480)
})

await check('움짤이 없는 예전 저장본을 불러와도 지금 움짤은 지워지지 않는다', () => {
  const campaign = newCampaign({ id: 'g3', media: [videoItem] })
  const restored = applyVersion(campaign, { campaignId: 'g3', title: '옛 글', body: '옛 본문' })
  assert.equal(restored.media[0].gif, GIF_URL)
})

await check('용량이 모자라 저장에 실패하면 조용히 넘어가지 않는다', () => {
  const err = new Error('quota')
  err.name = 'QuotaExceededError'
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {
      throw err
    },
    removeItem: () => {},
  }
  const res = saveState(withCampaignPatch(defaultState(), () => ({ media: [videoItem] })))
  assert.equal(res.ok, false)
  assert.equal(res.reason, 'quota')
  delete globalThis.localStorage
})

/* ---------------------------------------------------------------- */
/* 5. 화면 없이(노드) 동영상을 올리면                                  */
/* ---------------------------------------------------------------- */
await check('브라우저가 없어도 동영상 항목을 만들고 넘어간다 (오류 없음)', async () => {
  const res = await readMediaFiles([{ type: 'video/mp4', name: 'a.mp4' }], { existing: 0, existingVideos: 0 })
  assert.equal(res.media.length, 1)
  assert.equal(res.media[0].type, 'video')
  assert.equal(res.media[0].gif, '')
  assert.equal(res.gifFailed, 1)
  assert.equal(res.gifMade, 0)
  assert.deepEqual(res.liveGifs, {})
})

await check('이미 20개면 동영상도 더 읽지 않고 skipped로 센다', async () => {
  const res = await readMediaFiles([{ type: 'video/mp4', name: 'a.mp4' }], { existing: MAX_MEDIA })
  assert.equal(res.media.length, 0)
  assert.equal(res.skipped, 1)
  assert.equal(res.gifFailed, 0)
})

/* ---------------------------------------------------------------- */
/* 6. 시작 구간 고르기 (슬라이더)                                       */
/* ---------------------------------------------------------------- */
await check('구간 슬라이더는 0.5초 단위이고, 마지막 자리는 영상 길이 - 4초', () => {
  assert.equal(GIF_TRIM.step, 0.5)
  assert.equal(trimMax(6), 2)
  assert.equal(trimMax(6.9), 2.5) // 0.5초 단위로 내림 — 4초를 담을 자리를 남긴다
  assert.equal(trimMax(4), 0) // 딱 4초면 고를 자리가 없다
  assert.equal(trimMax(3.2), 0)
  assert.equal(trimMax(0), 0)
  assert.equal(trimMax(NaN), 0)
})

await check('시작 지점은 0.5초로 맞춰지고 영상 밖으로 나가지 않는다', () => {
  assert.equal(clampStart(1.2, 6), 1)
  assert.equal(clampStart(1.3, 6), 1.5)
  assert.equal(clampStart(9, 6), 2) // 최대 2초까지만
  assert.equal(clampStart(-3, 6), 0)
  assert.equal(clampStart('2', 6), 2)
  assert.equal(clampStart(NaN, 6), 0)
  assert.equal(clampStart(2, 3), 0) // 짧은 영상은 늘 0초
})

await check('고른 구간이 몇 초부터 몇 초까지인지 계산한다', () => {
  assert.deepEqual(trimRange(6, 2), {
    start: 2,
    end: 6,
    seconds: 4,
    max: 2,
    duration: 6,
    trimmable: true,
  })
  const short = trimRange(3.24)
  assert.equal(short.start, 0)
  assert.equal(short.end, 3.2)
  assert.equal(short.duration, 3.2)
  assert.equal(short.trimmable, false)
  // 6.9초에서 마지막 자리(2.5초)를 고르면 6.5초까지만 담는다 (영상 끝을 넘지 않는다)
  const late = trimRange(6.9, 99)
  assert.equal(late.start, 2.5)
  assert.equal(late.end, 6.5)
  assert.equal(late.seconds, 4)
})

await check('카드에 적는 구간 문구 — "2.0초 ~ 6.0초" / "전체 3.2초"', () => {
  assert.equal(formatSec(2), '2.0')
  assert.equal(formatSec(3.24), '3.2')
  assert.equal(formatSec(-1), '0.0')
  assert.equal(trimLabel(6, 2), '2.0초 ~ 6.0초')
  assert.equal(trimLabel(6, 0), '0.0초 ~ 4.0초')
  assert.equal(trimLabel(3.2), '전체 3.2초')
  assert.equal(trimLabel(0), '')
  assert.equal(trimLabel(undefined), '')
})

await check('카드 상태 — 슬라이더 / 4초 이하 / 원본 없음 / 길이 모름', () => {
  assert.equal(trimUiState({ duration: 6, startSec: 2 }, true).kind, 'slider')
  // 새로고침 뒤 — 슬라이더 대신 다시 올리라는 안내 (고른 구간은 그대로 보여 준다)
  const afterReload = trimUiState({ duration: 6, startSec: 2 }, false)
  assert.equal(afterReload.kind, 'reupload')
  assert.equal(afterReload.label, '2.0초 ~ 6.0초')
  // 4초 이하 — 원본이 없어도 전체를 담았으니 안내만
  assert.equal(trimUiState({ duration: 3.2 }, false).kind, 'short')
  assert.equal(trimUiState({ duration: 3.2 }, true).kind, 'short')
  assert.equal(trimUiState({}, false).kind, 'unknown')
})

await check('2초부터 시작하면 장면이 2초에서 시작하고, 영상 끝을 넘지 않는다', () => {
  const times = frameTimes(6, { start: 2 })
  assert.equal(times.length, 32)
  assert.equal(times[0], 2)
  assert.equal(times[1], 2.125)
  assert.equal(times[times.length - 1], 5.875)
  assert.ok(times.every((t) => t <= 6))
  // 끝 자리에서 고르면 남은 길이만큼만 뽑는다
  const late = frameTimes(6, { start: 2.5 })
  assert.equal(late[0], 2.5)
  assert.equal(late.length, 28)
  assert.equal(late[late.length - 1], 5.875)
  assert.ok(late.every((t) => t <= 6))
  // 영상 길이를 넘는 시작 지점도 검은 장면을 만들지 않는다
  const over = frameTimes(6, { start: 5 })
  assert.ok(over.every((t) => t <= 6))
  assert.equal(over[0], 5)
})

await check('고른 구간 정보가 저장·복원을 거쳐도 남는다', () => {
  const [m] = normalizeMedia([{ ...videoItem, startSec: 2, duration: 6 }])
  assert.equal(m.startSec, 2)
  assert.equal(m.duration, 6)
  // 범위를 벗어난 값은 0.5초 단위로 잡아 준다
  const [over] = normalizeMedia([{ ...videoItem, startSec: 99, duration: 6 }])
  assert.equal(over.startSec, 2)
  const [neg] = normalizeMedia([{ ...videoItem, startSec: -4, duration: 6 }])
  assert.equal(neg.startSec, 0)
})

await check('예전 글(구간 정보 없음)도 그대로 열리고, 사진에는 구간이 안 붙는다', () => {
  const [old] = normalizeMedia([{ name: 'a.mp4', type: 'video', gif: GIF_URL }])
  assert.equal(old.startSec, 0)
  assert.equal(old.duration, 0)
  const [photo] = normalizeMedia([{ name: 'a.jpg', type: 'image', startSec: 2, duration: 6 }])
  assert.equal(photo.startSec, 0)
  assert.equal(photo.duration, 0)
})

await check('보관함 저장본에도 고른 구간이 함께 담기고 불러오면 되살아난다', () => {
  const campaign = newCampaign({
    id: 'g4',
    name: '움짤 글',
    media: [{ ...videoItem, startSec: 2, duration: 6 }],
    draft: { title: '제목', body: '본문 [동영상] 자리', hashtags: '#태그' },
  })
  const version = makeVersion(campaign, { id: 'v4' })
  assert.equal(version.media[0].startSec, 2)
  const restored = applyVersion(newCampaign({ id: 'g4' }), version)
  assert.equal(restored.media[0].startSec, 2)
  assert.equal(restored.media[0].duration, 6)
  assert.equal(restored.media[0].gif, GIF_URL)
})

await check('새 동영상 항목은 0초부터 시작하고 길이는 아직 모른다', () => {
  const [m] = normalizeMedia([{ name: 'a.mp4', type: 'video' }])
  assert.equal(m.startSec, 0)
  assert.equal(m.duration, 0)
})

/* ---------------------------------------------------------------- */
const failed = results.filter((r) => r.startsWith('❌'))
console.log(results.join('\n'))
console.log(`\n움짤(GIF) 시험 ${pass}건 통과${failed.length ? ` · ${failed.length}건 실패` : ''}`)
