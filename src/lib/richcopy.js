// 서식 있는 복사 — 네이버 블로그 글쓰기 창에 붙여넣으면 소제목이 '인용구'로 들어간다.
// 브라우저가 HTML 클립보드를 지원하지 않으면 일반 텍스트로 떨어진다.
import { stripMarkers } from './checks.js'

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** 본문(마크다운 비슷한 초안)을 네이버 붙여넣기용 HTML로 바꾼다. */
export function buildPostHtml(body) {
  const blocks = String(body || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').filter((l) => l.trim() !== ''))
    .filter((lines) => lines.length)

  const html = blocks
    .map((lines) => {
      const first = lines[0]
      if (/^#{2,3}\s+/.test(first) && lines.length === 1) {
        return `<blockquote>${escapeHtml(first.replace(/^#{2,3}\s+/, ''))}</blockquote>`
      }
      // "■ 📍 위치" 소제목 한 줄 → 인용구 한 줄 (네이버 상위 맛집 블로그가 쓰는 모양)
      if (/^■\s+/.test(first) && lines.length === 1) {
        return `<blockquote>${escapeHtml(first.replace(/^■\s+/, ''))}</blockquote>`
      }
      // 사진·지도·배너 자리 안내는 회색 작은 글씨로
      if (/^\s*\[(사진|지도|배너|동영상)/.test(first)) {
        return `<p><span style="color:#8b95a1">${escapeHtml(first)}</span></p>`
      }
      return `<p>${lines.map((l) => escapeHtml(l)).join('<br>')}</p>`
    })
    .join('')

  return `<div>${html}</div>`
}

/** 글을 서식 그대로 복사한다. 실패하면 false. */
export async function copyPost({ body, text }) {
  const plain = text ?? stripMarkers(body)
  const html = buildPostHtml(body)
  try {
    if (navigator.clipboard?.write && window.ClipboardItem && window.isSecureContext) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ])
      return { ok: true, rich: true }
    }
  } catch (err) {
    // 아래 일반 텍스트 복사로 넘어간다.
  }
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(plain)
      return { ok: true, rich: false }
    }
  } catch (err) {
    // fallthrough
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = plain
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return { ok, rich: false }
  } catch (err) {
    return { ok: false, rich: false }
  }
}
