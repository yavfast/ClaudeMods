// [SP_SESS_02_17] [SP_SESS_04_05] The keeper's operation `offer` over a copy of the session state: put up an offer
// (a question with 2–4 options the person answers on the page) or close one. Pure: the caller (tool.ts) owns the
// chain, the write and the keeper's account. The answer comes back as a page request (session/requests.ts).

import { ABOUT_MAX, CLOSED_KEPT, MAX_OPEN_OFFERS, OPTION_MAX, QUESTION_MAX } from './constants'
import { type OpInput, type OpOutcome, refused } from './keeper'
import type { MapContext } from './map'
import { charCount, cleanText, clipText } from './text'
import { levelAllows, type Offer, type Time, type ViewState } from './types'

/** [SP_SESS_02_17] The answer line of a new offer (after `session_view: offer ok — `). */
const OPEN_TAIL = 'open; the answer comes as a page request'

/** [SP_SESS_02_17] The warning when the person can only see an offer. */
export const SEE_ONLY = 'level presentation — the person can only see it'

/** [SP_SESS_01_17] Offers kept: open, answered and at most CLOSED_KEPT newest closed ones. */
function pruneOffers(view: ViewState): void {
  const closed = view.offers.filter(o => o.status === 'closed')
  if (closed.length <= CLOSED_KEPT) return
  const drop = new Set(closed.sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0)).slice(0, closed.length - CLOSED_KEPT))
  view.offers = view.offers.filter(o => !drop.has(o))
}

/** [SP_SESS_02_17] `offer {close}`: an open or answered offer is closed with a new revision. */
function closeOffer(id: string, s: { view: ViewState }, now: Time): OpOutcome {
  const offer = s.view.offers.find(o => o.id === id)
  if (offer === undefined || offer.status === 'closed') {
    return refused('UNKNOWN_OFFER', `offer "${clipText(id, 40)}" is unknown or closed`, 'close an open offer by its id (o<n>)')
  }
  offer.status = 'closed'
  offer.closedAt = now
  offer.rev = s.view.nextRev++
  pruneOffers(s.view)
  return { kind: 'ok', view: s.view, summary: `${offer.id} closed` }
}

/** One option of the input after its check: its label, its explanation and its object. */
type OptionIn = Offer['options'][number]

/**
 * [SP_SESS_02_17] [SP_SESS_03_05] The options: 2–4 objects with a non-empty label each (OFFER_FORM for a count out
 * of range, an empty or a repeated label), a label within OPTION_MAX and an explanation within ABOUT_MAX
 * (TOO_LONG), an object of the maps (UNKNOWN_OBJECT).
 */
function optionsOf(raw: unknown[], ctx: MapContext): OptionIn[] | ReturnType<typeof refused> {
  if (raw.length < 2 || raw.length > 4) return refused('OFFER_FORM', `options has ${raw.length} options`, 'give 2–4 options')
  const out: OptionIn[] = []
  const seen = new Set<string>()
  for (let i = 0; i < raw.length; i++) {
    const o = raw[i] as Record<string, unknown>
    const label = cleanText(o.label as string)
    if (label === '') return refused('OFFER_FORM', `options[${i}].label is empty`, 'every option needs a label')
    if (charCount(label) > OPTION_MAX) return refused('TOO_LONG', `options[${i}].label has ${charCount(label)} characters`, `at most ${OPTION_MAX} characters`)
    if (seen.has(label)) return refused('OFFER_FORM', `options[${i}].label repeats "${clipText(label, 40)}"`, 'labels must differ')
    seen.add(label)
    const about = typeof o.about === 'string' ? cleanText(o.about) : ''
    if (charCount(about) > ABOUT_MAX) return refused('TOO_LONG', `options[${i}].about has ${charCount(about)} characters`, `at most ${ABOUT_MAX} characters`)
    const object = typeof o.object === 'string' && o.object !== '' ? o.object : null
    if (object !== null && !ctx.index?.objects.has(object)) {
      return refused('UNKNOWN_OBJECT', `options[${i}].object "${clipText(object, 40)}" is not on the map`, 'use the id of an object of the project map or the task map')
    }
    out.push({ label, about: about === '' ? null : about, object })
  }
  return out
}

/**
 * [SP_SESS_02_17] `offer`: `{question, options}` puts up an offer, `{close}` closes one. The same open offer (the
 * same question and labels) is `unchanged`; MAX_OPEN_OFFERS open ones refuse a new one (LIMIT). At the level
 * `presentation` the answer warns that the person can only see it.
 */
export function opOffer(input: OpInput, s: { view: ViewState }, now: Time, ctx: MapContext): OpOutcome {
  const hasClose = input.close !== undefined && input.close !== null
  if (hasClose && (input.question !== undefined || input.options !== undefined)) {
    return refused('BAD_INPUT', 'give either close or question with options', 'offer {question, options} or offer {close}')
  }
  if (hasClose) return closeOffer(input.close as string, s, now)
  if (input.question === undefined || input.question === null) return refused('BAD_INPUT', 'question is missing', 'question: a string')
  if (input.options === undefined || input.options === null) return refused('BAD_INPUT', 'options is missing', 'options: a list of {label, about?, object?}')
  const question = cleanText(input.question as string)
  if (question === '') return refused('EMPTY', 'question is empty')
  if (charCount(question) > QUESTION_MAX) return refused('TOO_LONG', `question has ${charCount(question)} characters`, `at most ${QUESTION_MAX} characters`)
  const options = optionsOf(input.options as unknown[], ctx)
  if (!Array.isArray(options)) return options
  const view = s.view
  const warnings = view.level === 'presentation' ? [SEE_ONLY] : undefined
  const labels = JSON.stringify(options.map(o => o.label))
  const same = view.offers.find(o => o.status === 'open' && o.question === question && JSON.stringify(o.options.map(x => x.label)) === labels)
  if (same) return { kind: 'unchanged', why: `offer ${same.id} is already open`, warnings }
  const open = view.offers.filter(o => o.status === 'open').length
  if (open >= MAX_OPEN_OFFERS) return refused('LIMIT', `${open} offers are open`, `close one first (at most ${MAX_OPEN_OFFERS} open)`)
  const offer: Offer = {
    id: `o${view.nextSeq++}`, question, options, status: 'open', rev: view.nextRev++, openedAt: now, closedAt: null, answer: null,
  }
  view.offers.push(offer)
  return { kind: 'ok', view, summary: `${offer.id} ${OPEN_TAIL}`, warnings }
}

/** [SP_SESS_01_17] OfferView: an offer or a dialog as the page and the layout's paths see it. */
export type OfferView = {
  id: string
  kind: 'offer' | 'dialog'
  questions: { question: string; header: string | null; options: { label: string; about: string | null; object: string | null }[]; multi: boolean }[]
  rev: number
  open: boolean
  answerable: boolean
  freeText: boolean
}

/**
 * [SP_SESS_01_17] The dialogs and the offers of the view as OfferView: the dialogs first (the agent waits on an open
 * one), then the offers, each in its order with the closed ones kept. `answerable` — open at a level that allows a
 * choice, and for a dialog its race ([SP_SESS_02_22]); `freeText` — a dialog at the level `full`.
 */
export function offerViews(view: ViewState): OfferView[] {
  const can = levelAllows(view.level, 'choice')
  const dialogs = view.dialogs.map(d => ({
    id: d.id,
    kind: 'dialog' as const,
    questions: d.questions.map(q => ({
      question: q.question, header: q.header, options: q.options.map(x => ({ label: x.label, about: x.description, object: null })), multi: q.multiSelect,
    })),
    rev: d.rev,
    open: d.status === 'open',
    answerable: d.status === 'open' && can && d.answerable,
    freeText: view.level === 'full',
  }))
  const offers = view.offers.map(o => ({
    id: o.id,
    kind: 'offer' as const,
    questions: [{ question: o.question, header: null, options: o.options.map(x => ({ label: x.label, about: x.about, object: x.object })), multi: false }],
    rev: o.rev,
    open: o.status === 'open',
    answerable: o.status === 'open' && can,
    freeText: false,
  }))
  return [...dialogs, ...offers]
}
