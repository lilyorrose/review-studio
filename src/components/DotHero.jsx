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
      <rect x="5" y="0" width="8" height="1" fill="#C7E4EE" />
      <rect x="3" y="1" width="12" height="1" fill="#A6D2E2" />
      <rect x="2" y="2" width="14" height="2" fill="#7FB6CC" />
      <rect x="4" y="2" width="4" height="1" fill="#E8F6FB" />
      <rect x="4" y="4" width="10" height="1" fill="#6BA8C0" />
      <rect x="6" y="5" width="6" height="1" fill="#5E9CB5" />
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
  for (let i = 0; i < 28; i += 1) tufts.push(5 + i * 21)
  return (
    <svg
      viewBox="0 0 600 90"
      preserveAspectRatio="none"
      className="dot-hills"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* 먼 산 — 낮고 완만한 능선 */}
      <polygon
        points="0,90 0,30 30,30 30,24 60,24 60,30 90,30 90,20 120,20 120,16 150,16 150,22 180,22 180,30 215,30 215,24 250,24 250,18 285,18 285,26 315,26 315,32 350,32 350,26 385,26 385,20 420,20 420,14 455,14 455,24 485,24 485,30 520,30 520,24 555,24 555,32 600,32 600,90"
        fill="#AACD8A"
      />
      {/* 가운데 언덕 — 조금 진한 초록 */}
      <polygon
        points="0,90 0,40 40,40 40,34 80,34 80,42 120,42 120,36 160,36 160,44 200,44 200,38 240,38 240,46 280,46 280,40 320,40 320,48 360,48 360,42 400,42 400,36 440,36 440,44 480,44 480,38 520,38 520,46 560,46 560,40 600,40 600,90"
        fill="#90B974"
      />
      {/* 먼 나무숲 */}
      {[18, 88, 152, 218, 240, 302, 374, 432, 486, 548].map((x) => (
        <g key={`tree${x}`} fill="#78A45E">
          <rect x={x} y="34" width="4" height="4" />
          <rect x={x - 3} y="36" width="10" height="4" />
          <rect x={x + 1} y="40" width="2" height="6" />
        </g>
      ))}
      {/* 앞 잔디 */}
      <rect x="0" y="48" width="600" height="42" fill="#82A961" />
      <polygon
        points="0,48 30,48 30,52 70,52 70,48 110,48 110,54 150,54 150,48 200,48 200,52 250,52 250,48 300,48 300,54 350,54 350,48 400,48 400,52 445,52 445,48 500,48 500,54 545,54 545,48 600,48 600,90 0,90"
        fill="#7BA25A"
      />
      <rect x="0" y="48" width="600" height="2" fill="#5F8A46" />
      {tufts.map((x) => (
        <g key={`t${x}`} fill="#5F8A46" opacity="0.5">
          <rect x={x} y="58" width="2" height="3" />
          <rect x={x + 3} y="59" width="2" height="2" />
        </g>
      ))}
      {tufts.map((x) => (
        <rect key={`u${x}`} x={x + 9} y="66" width="3" height="1" fill="#98BF74" opacity="0.55" />
      ))}
      {[70, 250, 430, 520].map((x) => (
        <rect key={`p${x}`} x={x} y="74" width="26" height="2" fill="#759C55" opacity="0.45" />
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
