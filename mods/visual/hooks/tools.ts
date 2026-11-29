// [SP_VIS_02_01] [SP_VIS_02_02] The static metadata of the tools: names, descriptions (TOOL_TEXT and
// EXPORT_TEXT, §02_06: the same bytes for one version of the mod) and input schemas. The schema of `show`
// lists `title`, `target`, `source`, `alt` in that order: the model writes its input in schema order, so the
// title and the place are known before the first chunks of the description. No `maxLength` and no closed objects: the tools check
// their input themselves and answer with their own codes (§03_01: unknown fields are ignored).

import { MAX_ALT, MAX_SOURCE_CHARS, MAX_TITLE } from './constants'
import { EXPORT_TEXT, toolText } from './notation/tooltext'
import { VOCAB_V1 } from './notation/vocab'

/** A tool as `$.tool.register` takes it. */
export type ToolSpec = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  isDeferred: boolean
}

/** [SP_VIS_02_01] The tool `show` (`mcp__visual__show`). */
export const SHOW_TOOL: ToolSpec = {
  name: 'show',
  description: toolText(VOCAB_V1),
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: `Title of the picture, up to ${MAX_TITLE} characters.` },
      target: { type: 'string', description: 'Where to show it: chat (the default, a card under this call) or pane (the pane opens; the chat keeps one line).' },
      source: { type: 'string', description: `The description in the notation, up to ${MAX_SOURCE_CHARS} characters.` },
      alt: { type: 'string', description: `Optional text alternative, up to ${MAX_ALT} characters; left out, the mod writes one.` },
    },
    required: ['title', 'source'],
  },
  isDeferred: false,
}

/** [SP_VIS_02_02] The tool `export` (`mcp__visual__export`). */
export const EXPORT_TOOL: ToolSpec = {
  name: 'export',
  description: EXPORT_TEXT,
  inputSchema: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'Target file, relative to the project root (or absolute inside it), ending with .svg.' },
      ref: { type: 'string', description: 'A shown visualization: vis:<id8>, <id8> or the full id.' },
      source: { type: 'string', description: `A description in the notation of show, up to ${MAX_SOURCE_CHARS} characters.` },
    },
    required: ['path'],
  },
  isDeferred: false,
}
