import React, { useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import { blogPreset, blogWriteUrl, isMobileDevice } from '../lib/blogTone.js'
import { copyPost } from '../lib/richcopy.js'

/**
 * 결과 화면 위·아래에 붙는 버튼 묶음.
 * ① 서식 그대로 복사하고 ② 내 블로그 글쓰기 창을 바로 연다.
 * PC는 blog.naver.com/{블로그}?Redirect=Write, 모바일은 m.blog.naver.com/PostWriteForm.naver.
 */
export default function WriteBar({ campaign, compact = false }) {
  const { copy, showToast } = useApp()
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const draft = campaign?.draft || {}
  const preset = blogPreset(campaign?.blog?.presetId)
  const mobile = isMobileDevice()
  const url = blogWriteUrl(campaign?.blog, { mobile })
  const hasDraft = Boolean(String(draft.body || '').trim())

  const copyAndOpen = async () => {
    if (!hasDraft) {
      showToast('먼저 글을 만들어 주세요.')
      return
    }
    const target = blogWriteUrl(campaign?.blog, { mobile })
    // PC는 팝업 차단을 피하려고 빈 탭을 먼저 열고, 복사가 끝난 뒤 이동시킨다.
    const preOpened = mobile ? null : window.open('', '_blank')
    setBusy(true)
    const res = await copyPost({ body: draft.body })
    setBusy(false)
    if (res.ok) {
      showToast(
        res.rich
          ? '서식까지 복사했어요. 글쓰기 창에 붙여넣고 사진만 골라 넣어 주세요.'
          : '본문을 복사했어요. 글쓰기 창에 붙여넣고 사진만 골라 넣어 주세요.'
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
        {busy ? '복사하는 중…' : '📋 서식 복사 + 네이버 블로그 글쓰기 열기'}
      </button>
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
        사진은 글쓰기 창에서 직접 골라 넣으면 돼요. 붙여넣은 뒤 임시저장해 두면 폰에서 이어 쓸 수 있어요.
      </p>
    </div>
  )
}
