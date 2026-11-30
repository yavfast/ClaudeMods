// [PL_SESS_P7] [SP_SESS_01_16] [SP_SESS_02_15] The strip above the prompt: the fields of `Page.strip` in their
// order from the view data, the page's state always last; joined by ` · `, at most STRIP_MAX characters, cut from
// the end of the fields. Pure: the snapshot step computes it with every snapshot, the server stopped too.

import { STRIP_MAX } from './constants'
import type { Lang } from './labels'
import type { ViewData } from './viewdata'

/** [SP_SESS_01_11] The fields of `Page.strip` (the vocabulary's enum of `Page.strip` names the same; a test compares them). */
export const STRIP_FIELDS = ['stage', 'progress', 'agents', 'focus', 'time'] as const

/** [SP_SESS_01_11] A field of `Page.strip`. */
export type StripField = (typeof STRIP_FIELDS)[number]

/** [SP_SESS_01_11] `Page.strip` when the layout gives none. */
export const STRIP_DEFAULT: readonly StripField[] = ['stage', 'progress', 'agents', 'focus']

/**
 * [SP_SESS_01_16] The page's state: `open` — a tab is connected; `idle` — the server runs (or starts), no tab;
 * `failed` — the server failed; `stopped` — no server.
 */
export type PageState = 'open' | 'idle' | 'failed' | 'stopped'

/** What the strip is made of. */
export type StripInput = {
  fields: readonly StripField[]
  data: ViewData
  /** The name of the newest `hot` object, or null. */
  focus: string | null
  page: PageState
  lang: Lang
}

/** [SP_SESS_01_16] The words of the strip by language. */
const WORDS: Readonly<Record<Lang, {
  stage: (n: number, of: number) => string
  progress: (p: number) => string
  agents: (k: number) => string
  focus: (name: string) => string
  page: Readonly<Record<PageState, string>>
}>> = {
  en: {
    stage: (n, of) => `Stage ${n}/${of}`,
    progress: p => `${p}%`,
    agents: k => `agents: ${k}`,
    focus: name => `focus: ${name}`,
    page: { open: 'page ●', idle: 'page ○', failed: 'page unavailable', stopped: 'page: /visual page' },
  },
  uk: {
    stage: (n, of) => `Етап ${n}/${of}`,
    progress: p => `${p} %`,
    agents: k => `агенти: ${k}`,
    focus: name => `фокус: ${name}`,
    page: { open: 'сторінка ●', idle: 'сторінка ○', failed: 'сторінка недоступна', stopped: 'сторінка: /visual page' },
  },
}

/** The separator of the fields. */
const SEP = ' · '

/**
 * [SP_SESS_01_16] The text of one field, or null when it is empty: `stage` — the running stage's number of the
 * current plan, else the title of the last finished one (agent's reading: with nothing running and nothing finished
 * the field is empty); `progress` — null progress empty; `agents` — running nodes, 0 empty; `focus` — no `hot`
 * object empty; `time` — the time summary.
 */
function fieldText(field: StripField, input: StripInput): string | null {
  const words = WORDS[input.lang]
  const { data } = input
  switch (field) {
    case 'stage': {
      const current = data.stages.filter(s => !s.earlierPlan)
      if (current.length === 0) return null
      const running = current.find(s => s.status === 'running')
      if (running) return words.stage(current.indexOf(running) + 1, current.length)
      const finished = current.filter(s => s.status === 'done' || s.status === 'skipped' || s.status === 'failed')
      return finished.length > 0 ? finished[finished.length - 1]!.title : null
    }
    case 'progress': return data.task.progress === null ? null : words.progress(data.task.progress)
    case 'agents': {
      const k = data.agents.filter(a => a.status === 'running').length
      return k === 0 ? null : words.agents(k)
    }
    case 'focus': return input.focus === null ? null : words.focus(input.focus)
    case 'time': return data.activity.summary === '' ? null : data.activity.summary
  }
}

/**
 * [SP_SESS_01_16] The strip: the non-empty fields in their order, then the page's state; a longer line loses fields
 * from the end, and a first field still too long is clipped with `…`; the page's state stays.
 */
export function stripLine(input: StripInput): string {
  const page = WORDS[input.lang].page[input.page]
  const parts: string[] = []
  for (const field of input.fields) {
    const text = fieldText(field, input)
    if (text !== null) parts.push(text.replace(/\s+/g, ' ').trim())
  }
  while (parts.length > 0 && [...parts, page].join(SEP).length > STRIP_MAX) {
    if (parts.length > 1) {
      parts.pop()
      continue
    }
    const room = STRIP_MAX - page.length - SEP.length - 1
    parts[0] = room > 0 ? `${parts[0]!.slice(0, room)}…` : ''
    if (parts[0] === '') parts.pop()
    break
  }
  return [...parts, page].join(SEP)
}

/** Markdown's own characters in a text, escaped so the strip shows them as typed. */
function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>|#]/g, c => `\\${c}`)
}

/**
 * [SP_SESS_01_16] The strip as the band draws it (Markdown): the text as typed, the page's state — its last field — a
 * link to the page's address while the server runs, as the pane's page line (SP_VIS_02_13).
 */
export function stripMarkdown(strip: string, address: string | null): string {
  const cut = strip.lastIndexOf(SEP)
  const head = cut < 0 ? '' : strip.slice(0, cut + SEP.length)
  const page = cut < 0 ? strip : strip.slice(cut + SEP.length)
  return `${escapeMarkdown(head)}${address === null ? escapeMarkdown(page) : `[${escapeMarkdown(page)}](${address})`}`
}
