import React, { useMemo, useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import {
  IMAGE_RATIOS,
  DEFAULT_RATIO,
  buildImagePrompts,
  headingsOfDraft,
  imagePromptsText,
} from '../lib/imagePrompt.js'

const SITES = {
  chatgpt: { label: 'ChatGPT 열기', url: 'https://chatgpt.com/' },
  gemini: { label: 'Gemini 열기', url: 'https://gemini.google.com/app' },
}

/**
 * [선택] 소제목별 AI 그림 프롬프트 뽑기 — 가게·학원 홍보 모드 전용 (접이식)
 *  · 체험단 리뷰는 실제 사진이 들어가므로 이 패널을 쓰지 않는다.
 *  · 완성 글의 소제목마다 한국어 그림 프롬프트를 만들고, 비율·같은 사람 유지를 고른다.
 */
export default function ImagePromptPanel() {
  const { campaign, copy, showToast } = useApp()
  const [ratio, setRatio] = useState(DEFAULT_RATIO)
  const [keepSame, setKeepSame] = useState(true)
  const body = campaign?.draft?.body || ''
  const headings = useMemo(() => headingsOfDraft(body), [body])
  const prompts = useMemo(
    () => buildImagePrompts(campaign, { ratio, keepSame }),
    [campaign, ratio, keepSame]
  )

  if (!headings.length) {
    return (
      <section className="card p-4" data-testid="image-prompt-panel">
        <details>
          <summary className="cursor-pointer text-[15px] font-bold text-[#333d4b]">
            <span className="mr-1 text-[13px] font-bold text-[#1b64da]">선택</span>
            소제목별 AI 그림 프롬프트 뽑기
          </summary>
          <p className="hint mt-2">
            홍보 글이 완성되면(소제목 ■ 이 생기면) 소제목마다 AI 그림 프롬프트를 자동으로 뽑아 드려요.
          </p>
        </details>
      </section>
    )
  }

  const openSite = async (key, prompt) => {
    const site = SITES[key]
    await copy(prompt, `프롬프트를 복사했어요. ${site.label.replace(' 열기', '')}에 붙여넣어 주세요.`)
    window.open(site.url, '_blank', 'noopener')
  }

  return (
    <section className="card p-4" data-testid="image-prompt-panel">
      <details>
        <summary className="flex cursor-pointer flex-wrap items-center gap-1.5 text-[15.5px] font-bold text-[#191f28]">
          <span className="flex h-5 items-center rounded-md bg-[#e8f3ff] px-1.5 text-[12.5px] font-bold text-[#1b64da]">
            선택
          </span>
          🎨 소제목별 AI 그림 프롬프트 뽑기
          <span className="text-[12.5px] font-medium text-[#8b95a1]">
            · 홍보 모드 전용 · 소제목 {headings.length}개
          </span>
        </summary>
        <p className="hint mt-2">
          완성된 홍보 글의 소제목마다 ChatGPT·Gemini 그림 생성에 바로 붙여넣을 한국어 프롬프트를 만든 거예요.
          비율과 ‘같은 사람·같은 장소 유지’를 고르면 모든 프롬프트에 함께 들어가요.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-semibold text-[#4e5968]">비율</span>
          {IMAGE_RATIOS.map((r) => {
            const active = ratio === r.id
            return (
              <button
                key={r.id}
                type="button"
                data-testid={`image-ratio-${r.id}`}
                aria-pressed={active}
                title={r.desc}
                onClick={() => setRatio(r.id)}
                className="pick-chip"
              >
                {r.label}
              </button>
            )
          })}
          <button
            type="button"
            data-testid="image-keep-same"
            aria-pressed={keepSame}
            onClick={() => setKeepSame((v) => !v)}
            className="pick-chip ml-1"
          >
            <span className={`checkbox ${keepSame ? 'on' : ''}`} aria-hidden="true">
              {keepSame && <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />}
            </span>
            같은 사람·같은 장소 유지
          </button>
          <button
            type="button"
            className="btn btn-line btn-xs ml-auto"
            onClick={() => copy(imagePromptsText(prompts), `그림 프롬프트 ${prompts.length}개를 한 번에 복사했어요.`)}
          >
            <Icon name="copy" className="h-3.5 w-3.5" />
            전체 복사
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {prompts.map((item) => (
            <div
              key={`${item.index}-${item.heading}`}
              data-testid={`image-prompt-${item.index}`}
              className="rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] px-3 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-[14px] font-bold text-[#333d4b]">
                  <span className="mr-1.5 text-[12.5px] font-bold text-[#1b64da]">{item.index + 1}</span>
                  {item.heading}
                </p>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    data-testid={`image-prompt-copy-${item.index}`}
                    className="btn btn-soft btn-xs"
                    onClick={() => copy(item.prompt, `'${item.heading}' 그림 프롬프트를 복사했어요.`)}
                  >
                    <Icon name="copy" className="h-3 w-3" />
                    복사
                  </button>
                  <button
                    type="button"
                    data-testid={`image-prompt-chatgpt-${item.index}`}
                    className="btn btn-line btn-xs"
                    onClick={() => openSite('chatgpt', item.prompt)}
                  >
                    ChatGPT 열기
                    <Icon name="external" className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    data-testid={`image-prompt-gemini-${item.index}`}
                    className="btn btn-line btn-xs"
                    onClick={() => openSite('gemini', item.prompt)}
                  >
                    Gemini 열기
                    <Icon name="external" className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#4e5968]">
                {item.prompt}
              </p>
            </div>
          ))}
        </div>
        <p className="hint mt-2">
          ‘ChatGPT 열기’·‘Gemini 열기’는 프롬프트를 복사한 뒤 새 탭을 열어요. 열린 화면에 붙여넣고 이미지를 만들어 보세요.
        </p>
      </details>
    </section>
  )
}
