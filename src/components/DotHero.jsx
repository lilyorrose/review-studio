import React from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'

/**
 * 감성 도트 테마의 첫 화면 배너 — 도트 풍경 + 나무 간판.
 * 감성 도트일 때만 그린다. (깔끔 프로에서는 대시보드가 원래 그대로다)
 * 풍경은 큰 모양(언덕)은 가로로 늘려 그리고, 작은 소품(집·나무·연못)은
 * 크기를 px로 고정해 픽셀이 찌그러지지 않게 따로 얹는다.
 */

function Cloud({ className = '' }) {
  return (
    <svg viewBox="0 0 12 5" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="0" width="4" height="1" fill="#FFFFFF" />
      <rect x="1" y="1" width="7" height="1" fill="#FFFFFF" />
      <rect x="0" y="2" width="10" height="2" fill="#FFFFFF" />
      <rect x="2" y="4" width="5" height="1" fill="#E4F1F6" />
    </svg>
  )
}

function House() {
  return (
    <svg viewBox="0 0 22 17" className="dot-sprite-house" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="15" y="2" width="3" height="5" fill="#8A5238" />
      <rect x="14" y="1" width="4" height="1" fill="#6B4A32" />
      <rect x="4" y="5" width="14" height="1" fill="#A9694B" />
      <rect x="2" y="6" width="18" height="4" fill="#A9694B" />
      <rect x="2" y="9" width="18" height="1" fill="#8A5238" />
      <rect x="3" y="10" width="16" height="6" fill="#FFF8E8" />
      <rect x="3" y="10" width="16" height="1" fill="#E3D2B4" />
      <rect x="5" y="12" width="4" height="4" fill="#8C6547" />
      <rect x="8" y="14" width="1" height="1" fill="#FFD98A" />
      <rect x="11" y="12" width="4" height="3" fill="#FFD98A" />
      <rect x="12" y="12" width="1" height="3" fill="#FFF8E8" />
      <rect x="11" y="13" width="4" height="1" fill="#FFF8E8" />
    </svg>
  )
}

function Tree() {
  return (
    <svg viewBox="0 0 11 14" className="dot-sprite-tree" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="4" y="10" width="3" height="4" fill="#8C6547" />
      <rect x="3" y="2" width="5" height="2" fill="#6E8C58" />
      <rect x="3" y="3" width="2" height="2" fill="#86A56D" />
      <rect x="2" y="4" width="7" height="2" fill="#6E8C58" />
      <rect x="1" y="6" width="9" height="3" fill="#6E8C58" />
      <rect x="2" y="9" width="7" height="1" fill="#5E7C4B" />
    </svg>
  )
}

function Bush() {
  return (
    <svg viewBox="0 0 9 5" className="dot-sprite-bush" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="0" width="4" height="1" fill="#6E8C58" />
      <rect x="1" y="1" width="7" height="2" fill="#6E8C58" />
      <rect x="0" y="3" width="9" height="2" fill="#5E7C4B" />
      <rect x="3" y="1" width="2" height="1" fill="#86A56D" />
    </svg>
  )
}

function Pond() {
  return (
    <svg viewBox="0 0 18 6" className="dot-sprite-pond" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="1" width="14" height="1" fill="#A6D2E2" />
      <rect x="1" y="2" width="16" height="3" fill="#7FB6CC" />
      <rect x="4" y="1" width="5" height="1" fill="#E8F6FB" />
      <rect x="3" y="4" width="12" height="1" fill="#5E9CB5" />
      <rect x="11" y="2" width="4" height="1" fill="#A6D2E2" />
    </svg>
  )
}

function Flowers() {
  return (
    <svg viewBox="0 0 14 4" className="dot-sprite-flowers" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="1" y="0" width="1" height="1" fill="#E8B85C" />
      <rect x="2" y="1" width="1" height="1" fill="#7C9A66" />
      <rect x="6" y="1" width="1" height="1" fill="#FFF6E2" />
      <rect x="7" y="2" width="1" height="1" fill="#7C9A66" />
      <rect x="11" y="0" width="1" height="1" fill="#E8B85C" />
      <rect x="12" y="1" width="1" height="1" fill="#7C9A66" />
    </svg>
  )
}

function Fence() {
  return (
    <svg viewBox="0 0 22 6" className="dot-sprite-fence" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="0" y="2" width="22" height="1" fill="#D9BC8C" />
      <rect x="0" y="4" width="22" height="1" fill="#C9A87C" />
      <rect x="2" y="1" width="2" height="5" fill="#C9A87C" />
      <rect x="9" y="1" width="2" height="5" fill="#C9A87C" />
      <rect x="16" y="1" width="2" height="5" fill="#C9A87C" />
    </svg>
  )
}

function Hills() {
  const tufts = []
  for (let i = 0; i < 60; i += 1) tufts.push(4 + i * 10)
  return (
    <svg
      viewBox="0 0 600 90"
      preserveAspectRatio="none"
      className="dot-hills"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* 먼 산 */}
      <polygon
        points="0,90 0,30 70,30 70,22 150,22 150,30 240,30 240,18 320,18 320,28 400,28 400,22 470,22 470,32 545,32 545,24 600,24 600,90"
        fill="#A8CB88"
      />
      <polygon
        points="0,90 0,38 60,38 60,32 140,32 140,40 230,40 230,34 300,34 300,42 390,42 390,36 470,36 470,44 550,44 550,38 600,38 600,90"
        fill="#8FB873"
      />
      {/* 가운데 언덕 */}
      <polygon
        points="0,90 0,50 90,50 90,46 190,46 190,52 280,52 280,48 370,48 370,52 460,52 460,48 540,48 540,52 600,52 600,90"
        fill="#7BA45C"
      />
      {/* 앞 잔디 */}
      <rect x="0" y="54" width="600" height="36" fill="#82A961" />
      <rect x="0" y="54" width="600" height="2" fill="#5F8A46" />
      {tufts.map((x) => (
        <rect key={`t${x}`} x={x} y="57" width="4" height="2" fill="#5F8A46" opacity="0.55" />
      ))}
      {tufts.map((x) => (
        <rect key={`u${x}`} x={x + 5} y="64" width="3" height="1" fill="#98BF74" opacity="0.7" />
      ))}
      {tufts.map((x) => (
        <rect key={`v${x}`} x={x + 2} y="70" width="2" height="1" fill="#6D9750" opacity="0.5" />
      ))}
      <rect x="0" y="86" width="600" height="4" fill="#6D9750" />
      {/* 흙길 */}
      <rect x="150" y="86" width="22" height="4" fill="#C9A87C" />
      <rect x="176" y="83" width="18" height="3" fill="#C9A87C" />
      <rect x="198" y="80" width="16" height="3" fill="#C9A87C" />
      <rect x="152" y="86" width="16" height="1" fill="#E0C49B" />
      <rect x="178" y="83" width="13" height="1" fill="#E0C49B" />
      <rect x="200" y="80" width="11" height="1" fill="#E0C49B" />
    </svg>
  )
}

export default function DotHero() {
  const { theme, go, state, analysis } = useApp()
  if (theme !== 'dot') return null

  const campaigns = state.campaigns || []
  const passed = campaigns.filter((c) => (c.status || '') === '게시 완료').length

  return (
    <section className="dot-hero" aria-label="시작 배너">
      <div className="dot-hero-sky" aria-hidden="true">
        <Cloud className="dot-cloud dot-cloud-1" />
        <Cloud className="dot-cloud dot-cloud-2" />
        <Cloud className="dot-cloud dot-cloud-3" />
      </div>

      <div className="dot-hero-body">
        <div className="dot-sign">
          <div className="dot-sign-plank">
            <span className="dot-sign-title">오늘은 어떤 글 써 볼까요?</span>
          </div>
        </div>
        <p className="dot-hero-sub">조건 붙여넣기 → 소감 → 검수·썸네일</p>
        <div className="dot-hero-cta">
          <button type="button" className="btn btn-primary" onClick={() => go('studio')}>
            글 쓰러 가기
            <Icon name="chevron" className="h-3.5 w-3.5" />
          </button>
          <span className="dot-hero-count">
            캠페인 {campaigns.length} · 검수 {analysis.done}/{analysis.total}
            {passed ? ` · 게시 완료 ${passed}` : ''}
          </span>
        </div>
      </div>

      <Hills />
      <div className="dot-hero-sprites" aria-hidden="true">
        <Flowers />
        <Bush />
        <Tree />
        <Pond />
        <Bush />
        <Fence />
        <House />
        <Tree />
        <Bush />
      </div>
    </section>
  )
}
