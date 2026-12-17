import React from 'react'

// 초안의 [사진]/[동영상] 자리에 올린 파일을 순서대로 고르게 나눠 넣어 보여 준다. (확인) 표시는 노란색으로 강조.
export default function DraftView({ body, media = [] }) {
  const lines = String(body || '').split('\n')
  const photoIdx = []
  const videoIdx = []
  lines.forEach((l, i) => {
    if (/^\s*\[사진\]/.test(l)) photoIdx.push(i)
    else if (/^\s*\[동영상\]/.test(l)) videoIdx.push(i)
  })
  const images = media.filter((m) => m.type === 'image')
  const videos = media.filter((m) => m.type === 'video')
  const share = (list, slots) => {
    const map = {}
    const M = slots.length
    if (!M) return map
    slots.forEach((lineNo, k) => {
      const from = Math.floor((k * list.length) / M)
      const to = Math.floor(((k + 1) * list.length) / M)
      map[lineNo] = list.slice(from, to)
    })
    return map
  }
  const photoMap = share(images, photoIdx)
  const videoSlots = videoIdx.length ? videoIdx : photoIdx.slice(0, 1)
  const videoMap = share(videos, videoSlots)
  const mark = (text) =>
    text.split(/(\(확인\))/g).map((part, i) =>
      part === '(확인)' ? (
        <mark key={i} className="rounded bg-[#fff3bf] px-1 text-[13px] font-bold text-[#8f6623]">
          확인
        </mark>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    )
  const mediaEl = (m, i) => {
    const key = `${m.url || 'empty'}-${m.name || ''}-${i}`
    if (!m.url) {
      return (
        <div
          key={key}
          className="mx-auto my-1 rounded-lg border border-dashed border-[#d1d6db] bg-white px-3 py-2 text-[13.5px] text-[#8b95a1]"
        >
          {m.type === 'video' ? '🎬 동영상' : '🖼 뺄 사진'} — 미리보기 없음 ({m.name})
        </div>
      )
    }
    // 영상은 움짤(GIF)로 담아 두면 다시 열어도 실제로 움직인다. 움짤이 없으면 첫 장면 그림만.
    if (m.type === 'video') {
      if (m.gif) {
        return (
          <span key={key} className="relative my-1 inline-block">
            <img src={m.gif} alt={m.name} className="h-auto max-h-[320px] w-auto max-w-full rounded-lg object-contain" />
            <span className="absolute bottom-2 left-2 rounded bg-[#191f28]/80 px-1.5 py-0.5 text-[12px] font-bold text-white">
              움짤
            </span>
          </span>
        )
      }
      return m.poster ? (
        <span key={key} className="relative my-1 inline-block">
          <img src={m.url} alt={m.name} className="h-auto max-h-[320px] w-auto max-w-full rounded-lg object-contain" />
          <span className="absolute bottom-2 left-2 rounded bg-[#191f28]/80 px-1.5 py-0.5 text-[12px] font-bold text-white">
            동영상 미리보기
          </span>
        </span>
      ) : (
        <video key={key} src={m.url} controls className="my-1 max-h-[320px] max-w-full rounded-lg" />
      )
    }
    return (
      <img key={key} src={m.url} alt={m.name} className="my-1 max-h-[320px] rounded-lg object-contain" />
    )
  }

  return (
    <div className="text-[15px] leading-relaxed text-[#333d4b]">
      {lines.map((l, i) => {
        const isSlot = photoIdx.includes(i) || videoIdx.includes(i)
        const vids = videoMap[i] || []
        const imgs = photoMap[i] || []
        if (isSlot) {
          return (
            <div key={i} className="my-2 text-center">
              {vids.map((m, k) => mediaEl(m, k))}
              {imgs.map((m, k) => mediaEl(m, k + 100))}
              {!vids.length && !imgs.length && (
                <div className="mx-auto my-1 rounded-lg border border-dashed border-[#d1d6db] bg-white px-3 py-2 text-[13.5px] text-[#8b95a1]">
                  {l}
                </div>
              )}
              {(vids.length > 0 || imgs.length > 0) && (
                <p className="text-[13px] text-[#8b95a1]">{l.replace(/^\s*\[(사진|동영상)\]\s*/, '')}</p>
              )}
            </div>
          )
        }
        return (
          <div key={i} className="min-h-[1.2em] whitespace-pre-wrap break-words">
            {mark(l)}
          </div>
        )
      })}
    </div>
  )
}
