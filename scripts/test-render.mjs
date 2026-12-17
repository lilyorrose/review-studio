// 2단계 화면이 오류 없이 그려지는지 확인하는 시험 (화면 없이)
// 실행: node scripts/test-render.mjs
//
// 왜 필요한가
//  - 2026-12-17 움짤 기능을 넣을 때, mediaList를 선언하기 전에 읽는 바람에
//    2단계 화면이 통째로 하얗게 죽었다. (빌드는 통과하고 브라우저에서만 터졌다)
//  - 그래서 2단계를 실제로 한 번 그려 보고, 오류가 나면 시험에서 잡는다.
//
// JSX를 노드가 읽을 수 있게 esbuild(vite가 쓰는 그 도구)로 묶어서 실행한다.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

const entry = `
import React from 'react'
import { renderToString } from 'react-dom/server'
import Step2 from '${root}/src/components/Step2.jsx'
import { AppCtx } from '${root}/src/context.js'
import { defaultState, newCampaign } from '${root}/src/lib/store.js'
import { analyze } from '${root}/src/lib/checks.js'
import { rememberVideoFile } from '${root}/src/lib/gifSources.js'

const state = defaultState()
export function render(extra = {}, sources = {}) {
  // 이 화면 메모리에 원본 동영상이 있을 때(방금 올렸을 때)의 모습을 그려 보기 위한 것
  for (const [id, file] of Object.entries(sources)) rememberVideoFile(id, file)
  const campaign = newCampaign({
    id: 'render1',
    name: '그리기 시험',
    mode: 'review',
    step: 2,
    draft: {
      title: '제목',
      body: '■ 📍 위치\\n본문입니다.\\n[사진] 외관\\n[동영상] 굽는 장면',
      hashtags: '#태그',
    },
    ...extra,
  })
  // 검수 레일·미리보기가 쓰는 값은 진짜 계산기를 그대로 쓴다.
  const analysis = analyze({
    draft: campaign.draft,
    conditions: campaign.conditions,
    checklist: campaign.checklist,
    settings: state.settings,
    tone: campaign.tone,
    business: campaign.business,
    mode: 'review',
    memo: campaign.memo,
    industry: campaign.industry,
  })
  const value = {
    state: { ...state, campaigns: [campaign], activeId: campaign.id },
    campaign,
    analysis,
    mode: campaign.mode,
    patch: () => {},
    copy: () => {},
    copyAll: () => {},
    showToast: () => {},
    saveVersion: () => {},
    reportSaveIssue: () => {},
    promptText: '',
    openClaude: () => {},
    openChatGPT: () => {},
  }
  return renderToString(React.createElement(AppCtx.Provider, { value }, React.createElement(Step2)))
}
`

// 묶은 파일은 프로젝트 안에 둔다 — react를 프로젝트의 node_modules에서 찾아야 해서
const tempDir = fs.mkdtempSync(path.join(root, '.render-test-'))
const entryFile = path.join(tempDir, 'entry.jsx')
fs.writeFileSync(entryFile, entry)

let pass = 0
const results = []
async function check(name, fn) {
  try {
    await fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

await check('2단계(사진 자리 미리보기)가 오류 없이 그려진다', async () => {
  const outFile = path.join(tempDir, 'bundle.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}`)
  const html = mod.render()
  assert.ok(html.includes('사진 자리 미리보기'), '미리보기 카드가 그려져야 한다')
  assert.ok(html.includes('[사진] 자리'), '글 자리 안내가 보여야 한다')
})

await check('동영상이 없어도 움짤 저장 칸은 숨겨진 상태로 그려진다', async () => {
  const outFile = path.join(tempDir, 'bundle2.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}?v=2`)
  const html = mod.render()
  assert.ok(!html.includes('gif-save'), '동영상이 없으면 움짤 저장 칸을 그리지 않는다')
})

await check('움짤이 붙은 동영상이 있으면 저장 버튼과 함께 그려진다', async () => {
  const outFile = path.join(tempDir, 'bundle3.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}?v=3`)
  const html = mod.render({
    media: [
      {
        id: 'm1',
        name: '굽는 장면.mp4',
        type: 'video',
        thumb: 'data:image/jpeg;base64,' + 'T'.repeat(40),
        w: 640,
        h: 360,
        gif: 'data:image/gif;base64,' + 'G'.repeat(2400),
        gifW: 480,
        gifH: 270,
        gifFrames: 32,
        gifQuality: 'full',
      },
    ],
  })
  assert.ok(html.includes('data-testid="gif-save"'), '움짤 저장 칸이 그려져야 한다')
  assert.ok(html.includes('움짤 저장(.gif)'), '개별 저장 버튼이 있어야 한다')
  assert.ok(html.includes('움짤 일괄 저장 (1개)'), '일괄 저장 버튼이 있어야 한다')
  assert.ok(html.includes('움짤 32장면'), '몇 장면인지 보여야 한다')
  assert.ok(html.includes('data:image/gif;base64,'), '미리보기가 움짤 주소를 써야 한다')
})

await check('처음 올린 6초 영상에는 시작 지점 슬라이더(0~2초)가 그려진다', async () => {
  const outFile = path.join(tempDir, 'bundle4.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}?v=4`)
  const html = mod.render(
    {
      media: [
        {
          id: 'm1',
          name: '굽는 장면.mp4',
          type: 'video',
          thumb: 'data:image/jpeg;base64,' + 'T'.repeat(40),
          gif: 'data:image/gif;base64,' + 'G'.repeat(2400),
          gifW: 480,
          gifH: 270,
          gifFrames: 32,
          gifQuality: 'full',
          startSec: 0,
          duration: 6,
        },
      ],
    },
    // 방금 올린 상태 — 원본이 이 화면 메모리에 있다
    { m1: { name: '굽는 장면.mp4', type: 'video/mp4' } }
  )
  assert.ok(html.includes('data-trim-kind="slider"'), '슬라이더 칸이 그려져야 한다')
  assert.ok(html.includes('data-testid="gif-trim-range"'), '슬라이더 입력이 있어야 한다')
  assert.ok(html.includes('max="2"'), '6초 영상이면 2초까지만 고를 수 있어야 한다')
  assert.ok(html.includes('0.0초 ~ 4.0초'), '고른 구간이 보여야 한다')
  assert.ok(html.includes('이 구간으로 다시 만들기'), '다시 만드는 버튼이 있어야 한다')
  assert.ok(html.includes('전체 6.0초 중 4.0초를 담아요'), '전체 길이 안내가 있어야 한다')
})

await check('새로고침 뒤에는 슬라이더 대신 다시 올리라는 안내가 그려진다', async () => {
  const outFile = path.join(tempDir, 'bundle5.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}?v=5`)
  const html = mod.render({
    media: [
      {
        id: 'm9',
        name: '굽는 장면.mp4',
        type: 'video',
        thumb: 'data:image/jpeg;base64,' + 'T'.repeat(40),
        gif: 'data:image/gif;base64,' + 'G'.repeat(2400),
        gifW: 480,
        gifH: 270,
        gifFrames: 32,
        startSec: 2,
        duration: 6,
      },
    ],
  })
  assert.ok(!html.includes('data-testid="gif-trim-range"'), '원본이 없으면 슬라이더를 그리지 않는다')
  assert.ok(html.includes('data-testid="gif-trim-reupload"'), '다시 올리라는 칸이 그려져야 한다')
  assert.ok(
    html.includes('새로고침 후에는 구간 변경을 위해 동영상을 다시 올려야 해요'),
    '안내 문구가 보여야 한다'
  )
  assert.ok(html.includes('2.0초 ~ 6.0초'), '지금 담긴 구간은 그대로 보여 준다')
})

await check('4초 이하 영상은 구간 선택 없이 전체 길이를 알려 준다', async () => {
  const outFile = path.join(tempDir, 'bundle6.mjs')
  await build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    absWorkingDir: root,
    logLevel: 'silent',
    external: ['react', 'react-dom', 'react-dom/server', 'gifenc'],
  })
  const mod = await import(`file://${outFile}?v=6`)
  const html = mod.render(
    {
      media: [
        {
          id: 'm2',
          name: '짧은 장면.mp4',
          type: 'video',
          thumb: 'data:image/jpeg;base64,' + 'T'.repeat(40),
          gif: 'data:image/gif;base64,' + 'G'.repeat(2400),
          gifW: 480,
          gifH: 270,
          gifFrames: 26,
          startSec: 0,
          duration: 3.2,
        },
      ],
    },
    { m2: { name: '짧은 장면.mp4', type: 'video/mp4' } }
  )
  assert.ok(html.includes('data-testid="gif-trim-short"'), '짧은 영상 칸이 그려져야 한다')
  assert.ok(html.includes('전체 3.2초'), '전체 길이를 보여야 한다')
  assert.ok(!html.includes('data-testid="gif-trim-range"'), '짧은 영상에는 슬라이더가 없다')
})

const failed = results.filter((r) => r.startsWith('❌'))
console.log(results.join('\n'))
console.log(`\n2단계 그리기 시험 ${pass}건 통과${failed.length ? ` · ${failed.length}건 실패` : ''}`)
fs.rmSync(tempDir, { recursive: true, force: true })
