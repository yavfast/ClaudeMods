// [SP_VIS_02_10] The text alternative: Markdown, deterministic from the tree, in place of the drawing
// where it is not seen. The agent's `alt`, when given, replaces it for the whole visualization. The data
// view (`state.view = data`) is the alternative of the tree without the agent's `alt`: the tables and
// lists of Table, charts, Flow, Sequence and Tree, the text alternative of the rest. It reads the data
// as the drawing does (limits, clamping, slices), so the text shows what is drawn; it reports nothing.

import type { TreeNode } from '../notation/validate'
import { MAIN } from '../session/constants'
import type { SessionDraw } from '../session/expand'
import type { NoteView } from '../session/viewdata'
import { codeLines, progressOf, rowsWithin, tableOf } from './blocks'
import { chartOf, drawnValues, pieOf } from './charts'
import { listOf, nodesOf, optText, textOf } from './nodes'
import { svgSize } from './ready'
import { mapTiles, mapTree, type MapTile } from './maprows'
import { bandBlocks, currentPlan, headerCost, mapEmpty, mapKind, mapObjects, mapSummary, noteFeedNotes, nowAgents, objectMapFlow, planNotes, planPlace, stageResult, stateWord } from './session'
import { ganttTable } from './views'

/** [SP_VIS_02_10] The text alternative of a visualization: the agent's `alt` when it has one, else the tree's. */
export function textAlternative(tree: TreeNode, alt: string | null): string {
  return alt !== null && alt !== '' ? alt : alternative(tree)
}

/**
 * [SP_VIS_02_10] The alternative of a tree (and its data view), by the table of §02_10. With the data of a section of
 * the session page ([SP_SESS_01_10], `view`), the components of the class `session` say what they draw.
 */
export function alternative(node: TreeNode, view?: SessionDraw): string {
  const a = node.args
  const inner = (n: TreeNode): string => alternative(n, view)
  switch (node.component) {
    case 'Card': {
      const title = textOf(a.title)
      const note = optText(a.note)
      return paragraphs([title === '' ? '' : `**${title}**`, ...nodesOf(a.children).map(inner), note ? `_${note}_` : ''])
    }
    case 'Row':
    case 'Column':
      return paragraphs(nodesOf(a.children).map(inner))
    case 'Text':
      return textOf(a.text)
    case 'Table': {
      const data = tableOf(node)
      if (data.columns.length === 0) return ''
      const table = markdownTable(data.columns, data.rows.map(row => row.map(cell => cell.text)))
      return data.more > 0 ? `${table}\n\n… ${data.more} more rows` : table
    }
    case 'Metric': {
      const unit = optText(a.unit)
      const delta = optText(a.delta)
      return `${textOf(a.label)}: ${textOf(a.value)}${unit ? ` ${unit}` : ''}${delta !== null ? ` (${delta})` : ''}`
    }
    case 'Progress': {
      const p = progressOf(node)
      return `${p.label}: ${p.value}/${p.max} (${p.percent}%)`
    }
    case 'Code':
      return codeFence(textOf(a.source), optText(a.language))
    case 'Flow':
      return flowText(node)
    case 'Sequence':
      return sequenceText(node)
    case 'Tree': {
      const root = nodesOf([a.root ?? null])[0]
      return root ? treeLines(root, 0).join('\n') : ''
    }
    case 'BarChart':
    case 'LineChart': {
      // Labels × series under the table's limit (§02_10): a row per label that fits. Nothing drawn: the frame's word.
      const data = chartOf(node)
      if (drawnValues(data).length === 0) return `${node.component}: empty`
      const keep = rowsWithin(data.series.length + 1, data.labels.length)
      const rows = data.labels.slice(0, keep).map((label, i) => [label, ...data.series.map(s => {
        const v = s.values[i] ?? null
        return v === null ? '' : String(v)
      })])
      const table = markdownTable([data.unit ?? '', ...data.series.map(s => s.name)], rows)
      const more = data.labels.length - keep
      return more > 0 ? `${table}\n\n… ${more} more rows` : table
    }
    case 'PieChart': {
      const slices = pieOf(node).slices
      if (slices.length === 0) return 'PieChart: empty'
      return markdownTable(['label', 'value', 'percent'], slices.map(s => [s.label, String(s.value), `${s.percent}%`]))
    }
    case 'Gantt': {
      // [SP_VIS_02_10] ` | start | end | duration` under the table's limit; no bar — the frame's word.
      const table = ganttTable(node)
      const rows = table.rows.filter((row): row is string[] => row !== null)
      if (!rows.some(row => row[3] !== '')) return 'Gantt: empty'
      const keep = rowsWithin(table.columns.length, rows.length)
      const text = markdownTable(table.columns, rows.slice(0, keep))
      return rows.length > keep ? `${text}\n\n… ${rows.length - keep} more rows` : text
    }
    case 'Svg':
      // A removed Svg (its root is not <svg>) draws nothing, so its alt says nothing.
      return svgSize(textOf(a.source)) ? textOf(a.alt) : ''
    case 'Diagram': {
      // The whole source: a converted picture shows all of it, not CODE_MAX_LINES of it.
      const format = textOf(a.format)
      return `${format} diagram:\n\n${codeFence(textOf(a.source), format, false)}`
    }
    case 'Form':
      return `Form «${textOf(a.title)}»: ${nodesOf(a.fields).map(f => textOf(f.args.label)).join(', ')}`
    case 'Choices':
      return `Choices: ${listOf(a.options).map(textOf).join(' | ')}`
    default:
      return view ? sessionAlternative(node, view) : ''
  }
}

/** [SP_SESS_01_14] A note in words: its time, a subagent's name for its note, the text. */
function noteLine(n: NoteView, v: SessionDraw): string {
  return `${v.format.time(n.at)} ${n.by === 'agent' && n.agentName !== null ? `${n.agentName}: ` : ''}${n.text}`
}

/**
 * [SP_SESS_01_10] [SP_SESS_02_12] The alternative of a session component from the section's data: what its drawer
 * shows, in the page's words (review of PL_SESS phase 6). Other components say nothing here.
 */
function sessionAlternative(node: TreeNode, v: SessionDraw): string {
  const d = v.data
  const a = node.args
  switch (node.component) {
    case 'TaskHeader': {
      // [SP_SESS_01_14] The header's parts in words: title and state, the goal, the place in the plan and the cost.
      const place = a.progress === false ? null : planPlace(v)
      const progress = place === null || d.task.progress === null ? '' : `${d.task.progress} %`
      const cost = a.time === false ? [] : headerCost(v).map(c => (c.label === '' ? c.value : `${c.label} ${c.value}`))
      return paragraphs([
        `**${d.task.title || v.labels.noTask}** — ${stateWord(v)}`, d.task.goal ?? '',
        [place ?? '', progress, ...cost].filter(t => t !== '').join(' · '),
      ])
    }
    case 'StageList': {
      // [SP_SESS_01_14] Every stage of the current plan with all its items and notes: what a row could not hold.
      const stages = currentPlan(d.stages)
      const onPlan = planNotes(v).map(n => `- ${v.format.time(n.at)} ${n.text}`)
      if (stages.length === 0 && onPlan.length === 0) return v.labels.empty.stages
      return [...(stages.length === 0 ? [v.labels.empty.stages] : []), ...stages.map(s => {
        const marks = [
          s.attempt > 1 ? v.labels.attempt(s.attempt) : '',
          s.items.length > 0 ? v.labels.list.itemsOf(s.items.filter(i => i.status === 'closed').length, s.items.length) : '',
        ].filter(t => t !== '')
        const result = s.status === 'running' ? s.goal ?? '' : stageResult(s)
        const lines = [`- ${s.sign} ${s.n}. ${s.title}${marks.length > 0 ? ` (${marks.join(', ')})` : ''}${result === '' ? '' : ` — ${result}`}`]
        if (s.attempt > 1 && s.reason) lines.push(`  ↩ ${v.labels.attempt(s.attempt)}: ${s.reason}`)
        for (const i of s.items) lines.push(`  - ${i.status === 'closed' ? '✓' : '○'} ${i.text}${i.plan === null ? '' : ` · ${i.plan}`}`)
        for (const n of s.notes) lines.push(`  - ${noteLine(n, v)}`)
        if (s.trail.length > 0) lines.push(`  ${v.labels.actions} ${s.trail.map(t => t.text).join(' · ')}`)
        return lines.join('\n')
      }), ...onPlan].join('\n')
    }
    case 'StageBand':
      return bandBlocks(d.stages).map(b => b.kind === 'stage'
        ? `- ${b.stage.sign} ${b.stage.n}. ${b.stage.title}${b.stage.attempt > 1 ? ` (${v.labels.attempt(b.stage.attempt)})` : ''}`
        : b.kind === 'before' ? `- ${b.sign} ×${b.count}` : `- +${b.count}`).join('\n') || v.labels.empty.stages
    case 'NowLine': {
      // [SP_SESS_01_14] In the working mode each running agent with its current action; else the activity line.
      const running = d.view.mode === 'working' ? nowAgents(v) : []
      return running.length === 0 ? d.activity.line : running.map(g => `- ${g.agentName}: ${g.action ?? v.labels.agent.running}`).join('\n')
    }
    case 'AgentTree':
      // [SP_SESS_01_14] Every node with its state, its current action, its plan's stages and its notes, unfolded or not.
      return d.agents.map(g => {
        const pad = '  '.repeat(g.depth)
        const lines = [`${pad}- ${g.id === MAIN ? v.labels.mainAgent : `${g.type}: ${g.description}`} — ${v.labels.agent[g.status]} · ${v.format.duration(g.time)}`]
        if (g.action !== null && g.status === 'running') lines.push(`${pad}  ${g.action}`)
        if (g.plan !== null) {
          lines.push(`${pad}  ${g.plan.title} — ${g.plan.place}`)
          for (const st of g.plan.stages) lines.push(`${pad}  - ${st.sign} ${st.n}. ${st.title}${st.attempt > 1 ? ` (${v.labels.attempt(st.attempt)})` : ''}`)
        }
        for (const n of g.notes) lines.push(`${pad}  - ${v.format.time(n.at)} ${n.text}`)
        return lines.join('\n')
      }).join('\n') || v.labels.empty.agents
    case 'NoteFeed': {
      const notes = noteFeedNotes(node, v)
      return notes.map(n => `- ${noteLine(n, v)}`).join('\n') || v.labels.empty.notes
    }
    case 'ObjectMap':
      return mapText(node, v)
    case 'Metrics':
      return `${v.format.duration(d.metrics.time)} · ${v.format.int(d.metrics.tokens)} tokens · ${d.metrics.tools} tools · ${d.metrics.agents} agents`
    case 'Timeline':
      return d.activity.summary
    default:
      return ''
  }
}

/**
 * [SP_SESS_02_24] The text of a map: the title with the summary, then the view in force — the rows of the tree or the
 * tiles by group with an indent per level (the name, the state, in the working mode the reads and the changes; the
 * folded rows by their own text), or the graph as a flow.
 */
function mapText(node: TreeNode, v: SessionDraw): string {
  const l = v.labels.map
  const working = v.data.view.mode === 'working'
  const kind = mapKind(node, v)
  const objects = mapObjects(node, v)
  const head = `${l.title}: ${mapSummary(node, v)}`
  if (mapEmpty(node, v)) return `${head}\n${v.labels.empty.objects}`
  if (kind === 'graph') return `${head}\n${flowText(objectMapFlow(node, v).flow)}`
  const object = (name: string, o: MapTile['view']): string =>
    o ? `${name} — ${l.state[o.state]}${working ? ` · ${o.reads} ${l.reads} · ${o.changes} ${l.changes}` : ''}` : name
  const closed = (c: { name: string; count: number }): string => `+ ${c.name} (${l.objects(c.count)})`
  if (kind === 'tree') {
    const rows = mapTree(v.mapStructure, objects).map(r => {
      const pad = '  '.repeat(r.depth)
      if (r.kind === 'object') return `${pad}- ${object(r.name, r.view)}`
      if (r.kind === 'links') return `${pad}→ ${r.names.join(', ')}`
      return r.kind === 'closed' ? `${pad}${closed(r)}` : `${pad}${l.more(r.names.length, r.names.join(', '))}`
    })
    return [head, ...rows].join('\n')
  }
  const tiles = mapTiles(v.mapStructure, objects)
  const block = (g: { tiles: readonly MapTile[]; more: number }, pad: string): string[] =>
    [...g.tiles.map(m => `${pad}- ${object(m.name, m.view)}`), ...(g.more > 0 ? [`${pad}- ${v.labels.more(g.more)}`] : [])]
  return [
    head,
    ...tiles.groups.flatMap(g => [`- ${object(g.name ?? '', g.view)}`, ...block(g, '  ')]),
    ...tiles.closed.map(closed),
    ...(tiles.rest ? block(tiles.rest, '') : []),
  ].join('\n')
}

/** Non-empty parts joined by an empty line (the native table's too, native.ts). */
export function paragraphs(parts: readonly string[]): string {
  return parts.filter(p => p !== '').join('\n\n')
}

/** A cell of a Markdown table: `|` escaped, line breaks as spaces. */
function cell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\r\n', ' ').replaceAll('\n', ' ').replaceAll('\r', ' ')
}

/** A Markdown table: a header, its rule, the rows. */
function markdownTable(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.map(cell).join(' | ')} |`
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n')
}

/** A fenced code block, cut as drawn (CODE_MAX_LINES) unless `cut` is false; the fence longer than any run of backticks inside. */
function codeFence(source: string, language: string | null, cut = true): string {
  const { lines, more } = codeLines(source, cut ? undefined : Infinity)
  let longest = 0
  let run = 0
  for (const ch of source) {
    run = ch === '`' ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  const fence = '`'.repeat(Math.max(3, longest + 1))
  const body = `${fence}${language ?? ''}\n${lines.join('\n')}\n${fence}`
  return more > 0 ? `${body}\n… ${more} more lines` : body
}

/**
 * [SP_VIS_02_10] Flow: `Flow (<n> nodes, <m> edges):`, an edge per line in description order
 * `- <from> → <to>[ (<label>)]`, then the nodes without edges; `Groups: <label>: a, b; …`; `Now:` the
 * nodes of tone `active`. Nodes go by their labels.
 */
function flowText(flow: TreeNode): string {
  const nodes = nodesOf(flow.args.nodes)
  const edges = nodesOf(flow.args.edges)
  const labels = new Map(nodes.map(n => [textOf(n.args.id), optText(n.args.label) ?? textOf(n.args.id)]))
  const name = (id: string): string => labels.get(id) ?? id
  const lines = [`Flow (${nodes.length} nodes, ${edges.length} edges):`]
  const linked = new Set<string>()
  for (const edge of edges) {
    const from = textOf(edge.args.from)
    const to = textOf(edge.args.to)
    const label = optText(edge.args.label)
    linked.add(from)
    linked.add(to)
    lines.push(`- ${name(from)} → ${name(to)}${label ? ` (${label})` : ''}`)
  }
  for (const node of nodes) if (!linked.has(textOf(node.args.id))) lines.push(`- ${name(textOf(node.args.id))}`)
  const groups = nodesOf(flow.args.groups)
  if (groups.length > 0) {
    lines.push(`Groups: ${groups.map(g => `${textOf(g.args.label)}: ${listOf(g.args.members).map(m => name(textOf(m))).join(', ')}`).join('; ')}`)
  }
  const now = nodes.filter(n => n.args.tone === 'active').map(n => name(textOf(n.args.id)))
  if (now.length > 0) lines.push(`Now: ${now.join(', ')}`)
  return lines.join('\n')
}

/** [SP_VIS_02_10] Sequence: `1. A → B: text`; a reply `A ⇢ B: text`; a note `note over A[, B]: text`. */
function sequenceText(seq: TreeNode): string {
  return nodesOf(seq.args.messages)
    .map((m, k) => {
      const from = textOf(m.args.from)
      const to = textOf(m.args.to)
      const text = textOf(m.args.text)
      const kind = textOf(m.args.kind)
      if (kind === 'note') return `${k + 1}. note over ${from}${to !== from ? `, ${to}` : ''}: ${text}`
      return `${k + 1}. ${from} ${kind === 'reply' ? '⇢' : '→'} ${to}: ${text}`
    })
    .join('\n')
}

/** [SP_VIS_02_10] Tree: a list indented two spaces per level, `- label`. */
function treeLines(item: TreeNode, depth: number): string[] {
  return [`${'  '.repeat(depth)}- ${textOf(item.args.label)}`, ...nodesOf(item.args.children).flatMap(child => treeLines(child, depth + 1))]
}
