// 서식 있는 복사 — 네이버 블로그 글쓰기 창에 붙여넣으면 소제목이 '인용구'로 들어간다.
// 브라우저가 HTML 클립보드를 지원하지 않으면 일반 텍스트로 떨어진다.
//
// 2026-12-15 — 사진 폭 문제
//  · 폰에서 임시 저장한 글을 PC에서 열면 사진이 화면 폭만큼 커져 보였다.
//  · 그래서 사진을 HTML에 넣을 때 폭(740px)과 max-width:100%를 스타일로 박는다.
//  · 사진 파일 자체도 블로그용 가로 860px로 줄여 넣는다(photoEdit.BLOG_PHOTO).
import { stripMarkers } from './checks.js'
import { BLOG_PHOTO, photoImgStyle } from './photoEdit.js'

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const PHOTO_LINE = /^\s*\[사진[^\]]*\]/
const CARD_LINE = /^\s*\[정리\s*카드[^\]]*\]/
const MARKER_LINE = /^\s*\[(사진|지도|배너|동영상|영상|GIF|정리\s*카드)/

/**
 * 본문(마크다운 비슷한 초안)을 네이버 붙여넣기용 HTML로 바꾼다.
 * @param {string} body
 * @param {{images?: Record<number, string>}} [options]
 *   images — {1: 'data:image/jpeg;base64,…'} 처럼 [사진] 자리 번호(1부터)에 넣을 사진.
 *   넣으면 사진 자리가 그 사진으로 바뀌고, 없으면 지금처럼 회색 안내로 남는다.
 */
export function buildPostHtml(body, { images = null } = {}) {
  const blocks = String(body || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').filter((l) => l.trim() !== ''))
    .filter((lines) => lines.length)

  const C = 'text-align:center;'
  let slot = 0
  const html = blocks
    .map((lines) => {
      const first = lines[0]
      if (/^(#{2,3}\s+|■\s*)/.test(first) && lines.length === 1) {
        const t = escapeHtml(first.replace(/^(#{2,3}\s+|■\s*)/, '■ '))
        return '<hr><p style="' + C + 'font-size:19px;"><b>' + t + '</b></p>'
      }
      if (CARD_LINE.test(first)) {
        // 정리 카드 자리 — 실제 이미지는 네이버 글쓰기에서 넣는다.
        return (
          '<p style="' +
          C +
          'font-size:13px;color:#8b95a1;border:1px dashed #d1d6db;border-radius:10px;padding:14px 10px;">' +
          '🖼️ 정리 카드 이미지를 여기에 넣어 주세요 (' +
          escapeHtml(first.replace(CARD_LINE, '').trim() || '표지·매장정보·메뉴가격·방문체크') +
          ')</p>'
        )
      }
      if (MARKER_LINE.test(first)) {
        // 사진 자리 번호는 글 순서대로 센다. (사진·지도·동영상 자리를 모두 지나간다)
        return lines
          .map((line) => {
            if (PHOTO_LINE.test(line)) {
              slot += 1
              const src = images && images[slot]
              if (src) {
                const alt = escapeHtml(line.replace(PHOTO_LINE, '').trim() || `사진 ${slot}`)
                return (
                  '<p style="' +
                  C +
                  '"><img src="' +
                  src +
                  '" alt="' +
                  alt +
                  '" style="' +
                  photoImgStyle() +
                  '"></p>'
                )
              }
            }
            return '<p style="' + C + 'font-size:13px;"><span style="color:#8b95a1">' + escapeHtml(line) + '</span></p>'
          })
          .join('')
      }
      return '<p style="' + C + 'font-size:16px;">' + lines.map((l) => {
        if (PHOTO_LINE.test(l)) slot += 1
        return escapeHtml(l)
      }).join('<br>') + '</p>'
    })
    .join('')

  return `<div>${html}</div>`
}

/** 글을 서식 그대로 복사한다. 실패하면 false. */
export async function copyPost({ body, text, images = null }) {
  const plain = text ?? stripMarkers(body)
  const html = buildPostHtml(body, { images })
  try {
    if (navigator.clipboard?.write && window.ClipboardItem && window.isSecureContext) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ])
      return { ok: true, rich: true, photos: images ? Object.keys(images).length : 0 }
    }
  } catch (err) {
    // 아래 일반 텍스트 복사로 넘어간다.
  }
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(plain)
      return { ok: true, rich: false, photos: 0 }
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
    return { ok, rich: false, photos: 0 }
  } catch (err) {
    return { ok: false, rich: false, photos: 0 }
  }
}

/** 본문의 [사진] 자리 수 (사진을 몇 장까지 붙일 수 있는지) */
export const photoSlotCount = (body) =>
  (String(body || '').match(/^\s*\[사진[^\]]*\]/gm) || []).length

/* 클립보드에 넣을 사진 — 블로그 가로 폭(860px)으로 줄여서 */
export async function buildClipboardImages(photos = [], render, { limit = 20 } = {}) {
  const images = {}
  const picked = (photos || []).slice(0, limit)
  for (let i = 0; i < picked.length; i += 1) {
    const photo = picked[i]
    if (!photo || typeof render !== 'function') continue
    try {
      const dataUrl = await render(photo, i)
      if (dataUrl) images[i + 1] = dataUrl
    } catch (err) {
      // 이 사진은 자리로만 남긴다
    }
  }
  return images
}

/** 사진이 붙은 HTML이 너무 크면 브라우저가 복사를 거절한다 — 미리 재 본다. */
export const clipboardSize = (images = {}) =>
  Object.values(images || {}).reduce((sum, value) => sum + String(value || '').length, 0)

export const CLIPBOARD_LIMIT = 16 * 1024 * 1024

export const htmlPhotoWidth = BLOG_PHOTO.htmlWidth
