import React from 'react'

function blocksOf(body) {
  const blocks = []
  let para = []
  const flush = () => {
    if (para.length) {
      blocks.push({ type: 'p', lines: para })
      para = []
    }
  }
  String(body || '')
    .split('\n')
    .forEach((line) => {
      const t = line.trim()
      if (!t) {
        flush()
        return
      }
      if (/^#{3}\s+/.test(t)) {
        flush()
        blocks.push({ type: 'h3', text: t.replace(/^#{3}\s+/, '') })
        return
      }
      if (/^#{2}\s+/.test(t)) {
        flush()
        blocks.push({ type: 'h2', text: t.replace(/^#{2}\s+/, '') })
        return
      }
      if (/^■\s+/.test(t)) {
        flush()
        blocks.push({ type: 'h2', text: t.replace(/^■\s+/, '') })
        return
      }
      if (/^\[사진[^\]]*\]/.test(t)) {
        flush()
        blocks.push({ type: 'photo', desc: t.replace(/^\[사진[^\]]*\]\s*/, '') })
        return
      }
      if (/^\[지도[^\]]*\]/.test(t)) {
        flush()
        blocks.push({ type: 'map', desc: t.replace(/^\[지도[^\]]*\]\s*/, '') })
        return
      }
      if (/^#\S/.test(t)) {
        flush()
        blocks.push({ type: 'tags', text: t })
        return
      }
      para.push(t)
    })
  flush()
  return blocks
}

function PhotoBox({ desc, compact }) {
  return (
    <div
      className={`my-3 flex flex-col items-center justify-center rounded-lg border border-dashed border-[#d1d6db] bg-[#f9fafb] text-center ${
        compact ? 'h-[84px]' : 'h-[110px]'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="#b0b8c1" strokeWidth="1.6" className="h-5 w-5">
        <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
        <circle cx="9" cy="10" r="1.4" />
        <path d="m4.5 17 4.6-4.4 3.2 3 2.6-2.4 4.6 4.2" />
      </svg>
      <p className="mt-1 text-[10.5px] font-medium text-[#8b95a1]">사진 자리</p>
      {desc && <p className="mt-0.5 px-3 text-[10.5px] text-[#b0b8c1]">{desc}</p>}
    </div>
  )
}

export default function BlogPreview({ campaign, mode = 'pc' }) {
  const { title, body, hashtags } = campaign.draft || {}
  const blocks = blocksOf(body)
  const compact = mode === 'mobile'

  const content = (
    <>
      <div className="flex items-center gap-1.5 text-[10.5px] text-[#8b95a1]">
        <span className="flex h-4 w-4 items-center justify-center rounded bg-[#03c75a] text-[8px] font-bold text-white">
          N
        </span>
        blog.naver.com
      </div>
      <h1
        className={`mt-2 font-bold leading-snug text-[#191f28] ${
          compact ? 'text-[17px]' : 'text-[23px]'
        }`}
      >
        {title || '제목을 입력해 주세요'}
      </h1>
      <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-[#8b95a1]">
        <span>2026. 12. 03.</span>
        <span>·</span>
        <span>체험단</span>
      </div>
      <div className="mt-3.5 h-px bg-[#e5e8eb]" />

      <div className={`mt-4 text-center text-[#333d4b] ${compact ? 'text-[12.5px] leading-[1.85]' : 'text-[14px] leading-[1.9]'}`}>
        {blocks.length === 0 && (
          <p className="rounded-lg bg-[#f9fafb] py-10 text-center text-[12px] text-[#b0b8c1]">
            본문을 입력하면 블로그처럼 보여 드려요.
          </p>
        )}
        {blocks.map((b, i) => {
          if (b.type === 'h2') {
            return (
              <h2
                key={i}
                className={`mb-2 mt-6 break-words border-t border-[#e5e8eb] pt-5 font-bold leading-snug text-[#191f28] ${
                  compact ? 'text-[15px]' : 'text-[18px]'
                }`}
              >
                {b.text}
              </h2>
            )
          }
          if (b.type === 'h3') {
            return (
              <h3
                key={i}
                className={`mb-1.5 mt-4 break-words font-bold leading-snug text-[#333d4b] ${
                  compact ? 'text-[13px]' : 'text-[15px]'
                }`}
              >
                {b.text}
              </h3>
            )
          }
          if (b.type === 'photo') return <PhotoBox key={i} desc={b.desc} compact={compact} />
          if (b.type === 'map') {
            return (
              <div
                key={i}
                className={`my-3 flex flex-col items-center justify-center rounded-lg bg-[#eef5ff] text-center ${
                  compact ? 'h-[84px]' : 'h-[110px]'
                }`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="#3182f6" strokeWidth="1.6" className="h-5 w-5">
                  <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" />
                  <circle cx="12" cy="10" r="2.4" />
                </svg>
                <p className="mt-1 text-[10.5px] font-medium text-[#3182f6]">네이버 지도</p>
                {b.desc && <p className="mt-0.5 text-[10px] text-[#3182f6]/70">{b.desc}</p>}
              </div>
            )
          }
          if (b.type === 'tags') {
            return (
              <p key={i} className="mt-4 break-words text-[12px] text-[#3182f6]">
                {b.text}
              </p>
            )
          }
          return (
            <p key={i} className="mb-3.5 break-words">
              {b.lines.map((line, j) => (
                <React.Fragment key={j}>
                  {j > 0 && <br />}
                  {line}
                </React.Fragment>
              ))}
            </p>
          )
        })}
      </div>

      {hashtags && (
        <p className="mt-5 break-words border-t border-[#f2f4f6] pt-3 text-[12px] leading-relaxed text-[#3182f6]">
          {hashtags}
        </p>
      )}
    </>
  )

  if (compact) {
    return (
      <div className="mx-auto w-full max-w-[360px]">
        <div className="overflow-hidden rounded-[26px] border-[6px] border-[#191f28] bg-white shadow-lg">
          <div className="flex items-center justify-between bg-white px-4 pb-1 pt-2">
            <span className="text-[9px] font-semibold text-[#b0b8c1]">9:41</span>
            <span className="h-1.5 w-10 rounded-full bg-[#e5e8eb]" />
            <span className="text-[9px] font-semibold text-[#b0b8c1]">100%</span>
          </div>
          <div className="thin-scroll max-h-[560px] overflow-y-auto px-4 pb-6 pt-2">{content}</div>
        </div>
        <p className="hint mt-2 text-center">휴대폰에서 보는 모습이에요</p>
      </div>
    )
  }

  return (
    <div className="rounded-[14px] border border-[#e5e8eb] bg-[#f2f4f6] p-3 sm:p-5">
      <div className="mx-auto max-w-[660px] rounded-[6px] bg-white px-5 py-6 sm:px-8 sm:py-8">
        {content}
      </div>
    </div>
  )
}
