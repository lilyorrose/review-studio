import React, { useState } from 'react'
import { useApp } from '../context.js'
import { Badge, Field, Icon, Seg, Modal } from '../ui.jsx'

const PROVIDERS = [
  { value: 'none', label: '사용 안 함', desc: '프롬프트 복사로 0원에 쓰기' },
  { value: 'anthropic', label: 'Claude', desc: 'Anthropic API 키' },
  { value: 'openai', label: 'OpenAI', desc: 'OpenAI API 키' },
]

export default function Settings() {
  const { state, setSetting, go, resetAll, showToast, sync, syncNow } = useApp()
  const settings = state.settings
  const [showKey, setShowKey] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const provider = settings.provider
  const isAnthropic = provider === 'anthropic'
  const keyField = isAnthropic ? 'anthropicKey' : 'openaiKey'
  const modelField = isAnthropic ? 'anthropicModel' : 'openaiModel'
  const keyValue = isAnthropic ? settings.anthropicKey : settings.openaiKey
  const modelValue = isAnthropic ? settings.anthropicModel : settings.openaiModel

  return (
    <div className="space-y-3">
      <div className="px-1">
        <h1 className="text-[21px] font-bold tracking-tight text-[#191f28]">설정</h1>
        <p className="hint mt-1">
          API 키와 백업, 앞으로 열릴 기능을 여기서 관리해요. 글·캠페인은 인터넷이 연결될 때
          클라우드로 맞춰져요.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
        <div className="space-y-3">
          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">AI 연결</h2>
              <Badge tone={provider === 'none' ? 'gray' : 'ok'}>
                {provider === 'none' ? '프롬프트 복사 모드' : '연결됨'}
              </Badge>
            </div>
            <p className="hint mt-1">
              키가 없어도 이 사이트의 모든 기능(조건 추출·프롬프트·검수)은 그대로 쓸 수 있어요. 키를
              넣으면 초안 생성 버튼이 열립니다.
            </p>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {PROVIDERS.map((p) => {
                const active = provider === p.value
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setSetting('provider', p.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#3182f6] bg-[#f5f9ff]'
                        : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="text-[15px] font-semibold text-[#191f28]">{p.label}</span>
                      <span
                        className={`h-[14px] w-[14px] rounded-full border ${
                          active ? 'border-[#3182f6] bg-[#3182f6]' : 'border-[#d1d6db]'
                        }`}
                      />
                    </span>
                    <span className="hint mt-0.5 block">{p.desc}</span>
                  </button>
                )
              })}
            </div>

            {provider !== 'none' && (
              <div className="mt-4 grid gap-3 border-t border-[#f2f4f6] pt-4 sm:grid-cols-2">
                <Field
                  label={`${isAnthropic ? 'Anthropic' : 'OpenAI'} API 키`}
                  hint="브라우저 localStorage에만 저장되고, 생성할 때 해당 서비스로만 전송돼요."
                  className="sm:col-span-2"
                  right={
                    <button
                      type="button"
                      className="text-[13px] font-semibold text-[#3182f6]"
                      onClick={() => setShowKey((v) => !v)}
                    >
                      {showKey ? '숨기기' : '보기'}
                    </button>
                  }
                >
                  <input
                    className="input font-mono text-[14px]"
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={isAnthropic ? 'sk-ant-…' : 'sk-…'}
                    value={keyValue}
                    onChange={(e) => setSetting(keyField, e.target.value.trim())}
                  />
                </Field>

                <Field
                  label="모델 이름"
                  hint={
                    isAnthropic
                      ? '예: claude-sonnet-4-5. Anthropic 문서의 모델 이름을 그대로 넣어 주세요.'
                      : '예: gpt-4.1. OpenAI 문서의 모델 이름을 그대로 넣어 주세요.'
                  }
                  className="sm:col-span-2"
                >
                  <input
                    className="input font-mono text-[14px]"
                    value={modelValue}
                    onChange={(e) => setSetting(modelField, e.target.value.trim())}
                  />
                </Field>

                <div className="sm:col-span-2 rounded-xl bg-[#f9fafb] px-3 py-2.5">
                  <p className="text-[13.5px] leading-relaxed text-[#6b7684]">
                    키는 이 기기에 저장돼요. 공용 컴퓨터에서는 쓰지 말고, 다 쓰면 키를 지워 주세요.
                    요금은 각 서비스 계정에 청구됩니다.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">작업공간</h2>
            <Field label="이름" hint="왼쪽 아래에 표시되는 이름이에요." className="mt-2.5">
              <input
                className="input"
                value={settings.workspaceName}
                placeholder="내 작업공간"
                onChange={(e) => setSetting('workspaceName', e.target.value)}
              />
            </Field>
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">클라우드 동기화</h2>
              <Badge tone={sync?.phase === 'offline' ? 'warn' : 'ok'}>
                {sync?.phase === 'saving'
                  ? '저장 중'
                  : sync?.phase === 'offline'
                  ? '오프라인'
                  : '켜져 있음'}
              </Badge>
            </div>
            <p className="hint mt-1">
              폰·집 PC·원격 브라우저에서 같은 캠페인과 글이 보입니다. 고칠 때마다 서버에 닿으면
              자동으로 맞춰지고, 새 기기로 열어도 서버에 있던 작업을 먼저 불러옵니다.
              오프라인이거나 서버에 닿지 않으면 이 기기에만 저장돼요. 다른 기기에서 고친 내용은
              이 기기를 다시 열거나 '지금 동기화'를 누를 때 반영되고, 같은 글을 두 기기에서
              동시에 고치면 더 늦게 저장된 쪽이 남습니다.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button type="button" className="btn btn-line btn-sm" onClick={syncNow}>
                <Icon name="refresh" className="h-3.5 w-3.5" />
                지금 동기화
              </button>
              <span className="hint">
                마지막 맞춤:{' '}
                {sync?.at
                  ? new Date(sync.at).toLocaleString('ko-KR', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '아직 없음'}
              </span>
            </div>
            {sync?.error && <p className="hint mt-2 text-[#b9473f]">{sync.error}</p>}
            <div className="mt-3 rounded-xl bg-[#f9fafb] px-3 py-2.5">
              <p className="text-[13.5px] leading-relaxed text-[#6b7684]">
                AI API 키만 이 기기에 남습니다. 사진은 작은 미리보기만 함께 저장되고 원본 파일은
                올라가지 않아요.
              </p>
            </div>
          </section>

          <section className="card p-4">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">데이터</h2>
            <p className="hint mt-1">
              글과 조건은 클라우드와 이 브라우저에 함께 저장돼요. 기기를 바꿔도 서버에 있던
              작업을 이어서 볼 수 있어요. JSON 백업은 보관함에서 받을 수 있어요.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-line btn-sm" onClick={() => go('archive')}>
                <Icon name="archive" className="h-3.5 w-3.5" />
                백업·불러오기 (보관함)
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setResetOpen(true)}>
                <Icon name="trash" className="h-3.5 w-3.5" />
                전체 초기화
              </button>
            </div>
          </section>

          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-bold text-[#191f28]">고객 공유 미리보기</h2>
              <Badge tone="warn">준비 중</Badge>
            </div>
            <p className="hint mt-1">
              대행을 맡긴 사장님께{' '}
              <b className="font-semibold">진행 상황 · 검수(PIN) · 키워드 선택</b>{' '}
              링크만 보내고, 검수는 링크에서 바로 받는 기능을 준비하고 있어요.
            </p>
            <div className="mt-3 rounded-xl border border-dashed border-[#d1d6db] bg-[#fbfcfd] px-3 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13.5px] font-semibold text-[#4e5968]">고객용 진행 링크</p>
                  <p className="hint mt-0.5">이름 없이 열리고, 상담 칸·광고 추적이 없어요.</p>
                </div>
                <span className="rounded-lg bg-[#f2f4f6] px-2 py-1 text-[13px] font-semibold text-[#b0b8c1]">
                  곧 열려요
                </span>
              </div>
            </div>
            <p className="hint mt-2">
              지금은 나 혼자 쓰는 개인 작업실이에요. 작업은 내 작업공간 클라우드에 자동으로
              맞춰지고, 링크로 보내는 고객 공유는 다음 단계에서 열립니다.
            </p>
          </section>
        </div>

        <aside className="space-y-3">
          <section className="card p-4">
            <h2 className="text-[16px] font-bold text-[#191f28]">앱 정보</h2>
            <ul className="mt-2.5 space-y-2">
              {[
                ['버전', '1.0.1'],
                ['저장 위치', '클라우드 + 이 브라우저'],
                ['만든 목적', '체험단 글 작성·검수'],
                ['배포', 'GitHub Pages'],
              ].map(([k, v]) => (
                <li key={k} className="flex items-start justify-between gap-2 text-[13.5px]">
                  <span className="text-[#8b95a1]">{k}</span>
                  <span className="text-right font-medium text-[#333d4b]">{v}</span>
                </li>
              ))}
            </ul>
            <a
              href="https://github.com/lilyorrose/review-studio"
              target="_blank"
              rel="noreferrer"
              className="btn btn-line btn-sm mt-3 w-full"
            >
              <Icon name="link" className="h-3.5 w-3.5" />
              GitHub 저장소
              <Icon name="external" className="h-3.5 w-3.5" />
            </a>
          </section>

          <section className="card bg-[#f9fafb] p-4">
            <p className="text-[14px] font-bold text-[#191f28]">이 앱을 쓰는 규칙</p>
            <ul className="mt-2 space-y-1.5">
              {[
                '결과물은 초안이에요. 본인 말투로 다듬어 올려요.',
                'AI 리뷰 금지 캠페인은 그대로 쓰면 비용이 청구될 수 있어요.',
                '확인 안 된 가격·영업시간·주차는 [확인 필요]로 남겨요.',
                '사진은 직접 찍은 것만 써요.',
              ].map((t) => (
                <li key={t} className="flex gap-1.5 text-[13.5px] leading-relaxed text-[#6b7684]">
                  <span className="mt-[6px] h-1 w-1 flex-none rounded-full bg-[#b0b8c1]" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="전체 초기화할까요?"
        subtitle="캠페인·보관함·금지어·API 키가 모두 지워지고 예시 캠페인 하나만 남아요."
        footer={
          <div className="flex justify-end gap-1.5">
            <button type="button" className="btn btn-line btn-sm" onClick={() => setResetOpen(false)}>
              취소
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                resetAll()
                setResetOpen(false)
              }}
            >
              모두 지우기
            </button>
          </div>
        }
      >
        <p className="text-[15px] leading-relaxed text-[#4e5968]">
          되돌릴 수 없어요. 남길 글이 있으면 먼저 보관함에서 JSON으로 내보내 주세요.
        </p>
      </Modal>
    </div>
  )
}
