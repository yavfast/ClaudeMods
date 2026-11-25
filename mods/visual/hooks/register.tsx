import type { EngineInterface, Register } from 'claude-code'
import { DRAW_WIDTH } from './constants'

// [PL_VIS_P1] Skeleton of the visual mod. Until phases 6–9 replace them, the
// tool `show` and the card and pane it draws are a stub: the host check of
// [SP_VIS_02_11] (how VS Code fits an `Svg` wider than the card or the pane).
// The stub's input and result text are no part of the §02_01 contract.

/** [SP_VIS_02_13] Id of the mod's pane (`$.ui.open({ id: 'visual', … })`). */
const PANE = 'visual'
/** A drawing wider than the card: DRAW_WIDTH after the fit floor of 0.6 still overflows (§02_07). */
const WIDE = 1400

type RenderArg = Parameters<EngineInterface['ui']['resolve']>[0]

type Variant = { width: number; withProp: boolean }

const VARIANTS: readonly Variant[] = [
  { width: DRAW_WIDTH, withProp: true },
  { width: DRAW_WIDTH, withProp: false },
  { width: WIDE, withProp: true },
  { width: WIDE, withProp: false },
]

// A ruler drawing: ticks every 100 units, a circle that must stay round, and a
// red end mark, so a cut, a scroll or a uniform scale each look different.
function rulerSvg(w: number): string {
  const h = 140
  const ticks: string[] = []
  for (let x = 0; x <= w; x += 100) {
    ticks.push(`<line x1="${x}" y1="96" x2="${x}" y2="${x % 500 === 0 ? 74 : 86}" stroke="#334" stroke-width="2"/>`)
    ticks.push(`<text x="${x + 3}" y="116" font-size="14" fill="#334">${x}</text>`)
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif">`,
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="#f4f6fb" stroke="#3b6fd8" stroke-width="2"/>`,
    `<rect x="${w - 8}" y="1" width="7" height="${h - 2}" fill="#c0392b"/>`,
    `<circle cx="50" cy="45" r="30" fill="#3b6fd8"/>`,
    `<text x="95" y="40" font-size="20" fill="#112">${w} units wide · the circle must stay round</text>`,
    `<text x="95" y="62" font-size="14" fill="#556">ticks every 100 units · labels 14 units high</text>`,
    `<text x="${w - 16}" y="40" font-size="20" fill="#c0392b" text-anchor="end">END ${w}</text>`,
    `<line x1="0" y1="96" x2="${w}" y2="96" stroke="#334" stroke-width="2"/>`,
    ...ticks,
    `</svg>`,
  ].join('')
}

// The stub's drawing on one surface: the four variants, each with its label.
function stubBody($: EngineInterface, e: RenderArg, where: string) {
  const t = $.ui.resolve(e) as Record<string, any>
  const { Box, Text } = t
  const Svg = e.surface === 'terminal' ? undefined : t.Svg
  return (
    <Box flexDirection="column">
      <Text bold>{`visual (stub, ${where} on ${e.surface}): SVG fit check`}</Text>
      {VARIANTS.map(v => (
        <Box key={`stub-${v.width}-${v.withProp ? 'w' : 'n'}`} flexDirection="column">
          <Text dimColor>{`${v.width} units · ${v.withProp ? `width prop = ${v.width}` : 'no width prop'}`}</Text>
          {Svg
            ? (v.withProp
                ? <Svg source={rulerSvg(v.width)} alt={`ruler ${v.width} units, width prop ${v.width}`} width={v.width} />
                : <Svg source={rulerSvg(v.width)} alt={`ruler ${v.width} units, no width prop`} />)
            : <Text dimColor>no picture on this surface</Text>}
        </Box>
      ))}
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // [PL_VIS_P1] stub tool; phase 6 registers `show` and `export` from tools.ts
    await $.tool.register({
      name: 'show',
      description: 'Stub of the visual mod (plan phase 1): draws four test rulers (720 and 1400 SVG units wide, with and without a width) under this call and on the pane "Visualizations", to check how the surface fits a wide SVG. Takes no input.',
      inputSchema: { type: 'object', properties: {} },
      isDeferred: false,
    })
    return next(e)
  })

  on('tool.call', { tool: /^mcp__visual__show$/ }, async $ => {
    const opened = await $.ui.open({ id: PANE, title: 'Visualizations' })
    const surfaces = await $.session.surfaces()
    return { result: `visual stub: drew 4 rulers under this call; pane ${JSON.stringify(opened)}; surfaces ${JSON.stringify(surfaces)}.` }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: `visual stub failed: ${next.error.kind}` }))

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (!/^mcp__visual__show$/.test(String(e.props.tool))) return next(e)
    const row = await next(e)
    const { Box } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {row}
        {stubBody($, e, 'card')}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => stubBody($, e, 'pane'))
}
