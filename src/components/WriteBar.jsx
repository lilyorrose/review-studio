import React, { useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import { blogPreset, blogWriteUrl, isMobileDevice } from '../lib/blogTone.js'
import {
  CLIPBOARD_LIMIT,
  buildClipboardImages,
  clipboardSize,
  copyPost,
  photoSlotCount,
} from '../lib/richcopy.js'
import { BLOG_PHOTO, photoDataUrl } from '../lib/photoEdit.js'

const MAX_CLIPBOARD_PHOTOS = 15

/**
 * 결과 화면 위·아래에 붙는 버튼 묶음.
 * ① 서식 그대로 복사하고 ② 내 블로그 글쓰기 창을 바로 연다.
 * PC는 blog.naver.com/{블로그}?Redirect=Write, 모바일은 m.blog.naver.com/PostWriteForm.naver.
 *
 * 2026-12-15 — 사진도 함께 붙여넣기(선택)
 *  · 폰에서 사진을 넣고 PC에서 열면 사진이 너무 커지던 문제를, 사진을 가로 860px로 줄여
 *    HTML의 width(740px)·max-width:100%와 함께 넣어 해결한다.
 */
export default function WriteBar({ campaign, compact = false }) {
  const { copy, showToast } = useApp()
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [withPhotos, setWithPhotos] = useState(true)
  const draft = campaign?.draft || {}
  const preset = blogPreset(campaign?.blog?.presetId)
  const mobile = isMobileDevice()
  const url = blogWriteUrl(campaign?.blog, { mobile })
  const hasDraft = Boolean(String(draft.body || '').trim())
  const photos = (campaign?.photos || []).filter((p) => p && p.thumb)
  // '체험단 리뷰' 모드에서 2단계에 올린 사진도 함께 붙여넣을 수 있게 한다. (영상은 뺀다)
  const mediaPhotos = (campaign?.media || []).filter((m) => m && m.thumb && m.type !== 'video')
  // 체험단 리뷰 모드에서 1단계 '사진 먼저' 사진과 2단계 미디어 사진을 함께 쓴다.
  const pastePhotos =
    campaign?.mode === 'photo'
      ? photos
      : photos.length && mediaPhotos.length
      ? [...photos, ...mediaPhotos]
      : photos.length
      ? photos
      : mediaPhotos
  const slots = photoSlotCount(draft.body)
  const canPhotos = pastePhotos.length > 0 && slots > 0
  const photoCount = Math.min(pastePhotos.length, slots, MAX_CLIPBOARD_PHOTOS)

  const copyAndOpen = async () => {
    if (!hasDraft) {
      showToast('먼저 글을 만들어 주세요.')
      return
    }
    const target = blogWriteUrl(campaign?.blog, { mobile })
    // PC는 팝업 차단을 피하려고 빈 탭을 먼저 열고, 복사가 끝난 뒤 이동시킨다.
    const preOpened = mobile ? null : window.open('', '_blank')
    setBusy(true)
    let images = null
    if (withPhotos && canPhotos) {
      images = await buildClipboardImages(
        pastePhotos.slice(0, photoCount),
        (photo) => photoDataUrl(photo, { maxWidth: BLOG_PHOTO.width, quality: 0.8 })
      )
      if (clipboardSize(images) > CLIPBOARD_LIMIT) {
        images = null
        showToast('사진이 너무 많아 본문만 복사했어요. 사진은 글쓰기 창에서 넣어 주세요.', 'danger')
      }
    }
    const res = await copyPost({ body: draft.body, images })
    setBusy(false)
    if (res.ok) {
      const photoText = res.photos ? ` 사진 ${res.photos}장도 함께 들어갔어요.` : ''
      showToast(
        (res.rich
          ? '서식까지 복사했어요. 글쓰기 창에 붙여넣고 사진 자리만 확인해 주세요.'
          : '본문을 복사했어요. 글쓰기 창에 붙여넣고 사진만 골라 넣어 주세요.') + photoText
      )
    } else {
      showToast('복사하지 못했어요. 본문을 길게 눌러 직접 복사해 주세요.', 'danger')
    }
    if (preOpened) {
      try {
        preOpened.opener = null
      } catch (err) {
        // 무시
      }
      preOpened.location.href = url
    } else {
      const win = window.open(target, '_blank', 'noopener')
      if (!win) setBlocked(true)
    }
  }

  const openOnly = () => {
    const win = window.open(url, '_blank', 'noopener')
    if (!win) setBlocked(true)
  }

  return (
    <div
      className={`rounded-2xl border border-[#cfe0fb] bg-[#f5f9ff] ${
        compact ? 'p-2.5' : 'p-3'
      }`}
    >
      <button
        type="button"
        onClick={copyAndOpen}
        disabled={busy || !hasDraft}
        className={`btn btn-primary w-full font-bold ${compact ? 'h-[46px] text-[15.5px]' : 'h-[54px] text-[16.5px]'}`}
      >
        <Icon name="copy" className="h-[18px] w-[18px]" />
        {busy
          ? withPhotos && canPhotos
            ? `사진 ${photoCount}장 준비하는 중…`
            : '복사하는 중…'
          : '📋 서식 복사 + 네이버 블로그 글쓰기 열기'}
      </button>

      {canPhotos && (
        <label className="mt-2 flex items-start gap-2 rounded-lg bg-white/70 px-2.5 py-2">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 flex-none accent-[#3182f6]"
            checked={withPhotos}
            onChange={(e) => setWithPhotos(e.target.checked)}
          />
          <span className="text-[13px] leading-relaxed text-[#2b4a72]">
            <b className="font-semibold">사진 {pastePhotos.length}장도 함께 붙여넣기</b>
            <span className="block text-[12.5px] text-[#5b7fae]">
              가로 {BLOG_PHOTO.width}px로 줄여 넣어 PC·폰에서 크기가 같게 보여요.
              {pastePhotos.length > MAX_CLIPBOARD_PHOTOS ? ` 앞 ${MAX_CLIPBOARD_PHOTOS}장까지 들어가요.` : ''}
            </span>
          </span>
        </label>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          className="text-[13px] font-semibold text-[#2b6fd6] underline-offset-2 hover:underline"
          onClick={() => copy(draft.title, '제목을 복사했어요. 글쓰기 창의 제목 칸에 붙여넣으세요.')}
        >
          제목만 복사
        </button>
        <button
          type="button"
          className="text-[13px] font-semibold text-[#2b6fd6] underline-offset-2 hover:underline"
          onClick={() => copy(draft.body, '본문을 복사했어요.')}
        >
          본문만 복사
        </button>
        <button
          type="button"
          className="text-[13px] font-semibold text-[#2b6fd6] underline-offset-2 hover:underline"
          onClick={() => copy(draft.hashtags, '해시태그를 복사했어요. 글쓰기 창 아래 태그 칸에 붙여넣으세요.')}
        >
          해시태그 복사
        </button>
        <button
          type="button"
          className="text-[13px] font-semibold text-[#2b6fd6] underline-offset-2 hover:underline"
          onClick={openOnly}
        >
          글쓰기 창만 열기
        </button>
        <span className="ml-auto text-[12.5px] text-[#5b7fae]">
          {preset.label} · {mobile ? '모바일' : 'PC'} 글쓰기
        </span>
      </div>
      {blocked && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-[#8f6623]">
          브라우저가 새 창을 막았어요.{' '}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            여기를 눌러 글쓰기 창을 열어 주세요.
          </a>
        </p>
      )}
      <p className="mt-1 text-[12.5px] leading-relaxed text-[#5b7fae]/90">
        붙여넣은 뒤 임시저장해 두면 폰에서 이어 쓸 수 있어요. 사진을 빼고 붙여넣으려면 위 체크를 풀면
        돼요.
      </p>
    </div>
  )
}
