// [SP_MAIL_02_06] Result: what was done with a request. A triage session records it for the request it holds; the
// main agent of the project closes a todo, or settles a request that waits for the person or for another project.

import { notify } from './live'
import type { Mail } from './memory'
import { requestTo } from './moves'
import { keyOf, shortName } from './project'
import { appendNews, boxDir, loadNews, newNews, newsValid, readLetter, readRequest, readRun, writeNews, writeRequest, writeRun } from './store'
import { reply } from './send'
import { type Answer, BOX_BUSY, done, fail } from './texts'
import type { Id, Letter, NewsItem, Outcome, Request, RequestState } from './types'

export const RESULT_OUTCOMES = ['answered', 'noted', 'todo', 'person', 'asked', 'declined', 'done'] as const
export type ResultOutcome = (typeof RESULT_OUTCOMES)[number]
export type ResultInput = { request: Id | null; outcome: ResultOutcome; text: string | null; todoRef: string | null }

/** The outcomes a caller may record for a request in a state (the first table of SP_MAIL_02_06). */
const ALLOWED: { readonly [role in 'triage' | 'main']: { readonly [state in RequestState]?: readonly ResultOutcome[] } } = {
  triage: { triage: ['answered', 'noted', 'todo', 'person', 'asked', 'declined'] },
  main: { todo: ['done', 'declined'], person: ['answered', 'noted', 'todo', 'declined'], asked: ['answered', 'noted', 'todo', 'declined'] },
}

/** The state an outcome leads to, and the outcome a closed request keeps (the second table). */
const LEADS: { readonly [o in ResultOutcome]: { state: RequestState; outcome: Outcome | null; letter: boolean } } = {
  answered: { state: 'closed', outcome: 'answered', letter: true },
  noted: { state: 'closed', outcome: 'noted', letter: false },
  todo: { state: 'todo', outcome: null, letter: true },
  person: { state: 'person', outcome: null, letter: false },
  asked: { state: 'asked', outcome: null, letter: false },
  declined: { state: 'closed', outcome: 'declined', letter: true },
  done: { state: 'closed', outcome: 'done', letter: true },
}

type Recorded = { ok: true; request: Request; news: NewsItem | null; answered: boolean } | { ok: false; answer: Answer; lost?: true }

/** The letter of the sender the reply answers: the newest one of the request's author in the thread, else the first. */
async function senderLetter(mail: Mail, request: Request): Promise<Letter | null> {
  const key = keyOf(mail.own)
  const dir = boxDir(mail.root, key)
  for (let i = request.thread.length - 1; i >= 0; i--) {
    const ref = request.thread[i]
    if (ref === undefined || ref.box !== key) continue
    const read = await readLetter(mail.store, dir, ref.letter)
    if (read.kind === 'ok' && (i === 0 || read.value.from.project === request.from.project)) return read.value
  }
  return null
}

export async function result(mail: Mail, input: ResultInput): Promise<Answer> {
  const { store, mem, host } = mail
  const triage = mem.role === 'triage'
  const id = triage ? mem.held : input.request
  if (id === null) return fail('NO_REQUEST', triage ? 'this session holds no request; call op "take" first' : 'name the request: its id from op "book"')
  if (triage && input.request !== null && input.request !== id) return fail('BAD_INPUT', `request: this session holds request ${id}; leave "request" out`)
  const asked = input.outcome === 'asked' ? mem.askedFor.get(id) : undefined
  if (input.outcome === 'asked' && triage && asked === undefined) {
    return fail('NO_ASKED_LETTER', 'this launch sent no letter to another project for this request; send it first with op "send"')
  }
  const live = await host.live()
  const key = keyOf(mail.own)
  const dir = boxDir(mail.root, key)
  const session = host.session()
  const lead = LEADS[input.outcome]

  const recorded = await mail.locks.within(dir, session, async (): Promise<Recorded> => {
    const read = await readRequest(store, dir, id)
    if (read.kind === 'missing') return { ok: false, answer: fail('NO_REQUEST', `request ${id} is not in this project's mailbox; take its id from op "book"`) }
    if (read.kind === 'bad') return { ok: false, answer: fail('STORE_FAILED', `the record of request ${id} cannot be read`) }
    const r = read.value
    const allowed = ALLOWED[triage ? 'triage' : 'main'][r.state] ?? []
    const holder = !triage || (r.takenBy !== null && r.takenBy.run === mem.run)
    // a request this session no longer holds is not in its hands
    if (!holder) return { ok: false, lost: true, answer: fail('BAD_STATE', `request ${id} is in state "${r.state}"; this session no longer holds it`) }
    if (!allowed.includes(input.outcome)) {
      const why = allowed.length > 0 ? `allowed here: ${allowed.join(', ')}` : 'no result can be recorded for it here'
      return { ok: false, answer: fail('BAD_STATE', `request ${id} is in state "${r.state}"; ${why}`) }
    }
    const now = store.now()
    // the answer to the letter of `asked` is in the thread already: nothing to wait for, the request is new again
    let answered = false
    if (input.outcome === 'asked' && asked !== undefined) {
      for (const ref of r.thread) {
        if (ref.box !== key) continue
        const l = await readLetter(store, dir, ref.letter)
        // by the thread of the asked letter: the answer may reply to a later letter of that thread
        if (l.kind === 'ok' && l.value.threadBox === asked.box && l.value.thread === asked.letter) answered = true
      }
    }
    const to: RequestState = answered ? 'new' : lead.state
    const moved = requestTo(r, to, triage ? `run:${mem.run ?? ''}` : `session:${session}`, now)
    if (moved === null) return { ok: false, answer: fail('BAD_STATE', `request ${id} is in state "${r.state}"; it cannot become "${to}"`) }
    const next: Request = {
      ...moved, outcome: lead.outcome, resultText: input.text, todoRef: input.outcome === 'todo' ? input.todoRef : r.todoRef,
      askedLetter: input.outcome === 'asked' && !answered ? (asked ?? null) : null,
    }
    await writeRequest(store, dir, next)

    // the news of the table; news of this request its new state made untrue go
    let item: NewsItem | null = null
    if (answered) item = null
    else if (input.outcome === 'person' || input.outcome === 'asked') item = newNews(store, input.outcome, { request: id })
    else if (triage && input.outcome === 'todo') item = newNews(store, 'todo', { request: id })
    else if (triage && input.outcome === 'noted') item = newNews(store, 'noted', { request: id, letter: r.thread[0] ?? null })
    const news = await loadNews(store, dir)
    const kept = news.items.filter(n => n.request !== id || (n.kind !== 'todo' && n.kind !== 'person' && n.kind !== 'asked') || newsValid(n, { request: next.state }))
    if (item !== null || kept.length !== news.items.length) {
      const trimmed = { ...news, items: kept }
      await writeNews(store, dir, item === null ? trimmed : appendNews(trimmed, item))
    }
    if (triage && mem.run !== null) {
      const run = await readRun(store, dir, mem.run)
      if (run.kind === 'ok') await writeRun(store, dir, { ...run.value, results: run.value.results + 1 })
      else host.debug(`agent-mail: result: the record of launch ${mem.run} cannot be read, the result is not counted`)
    }
    return { ok: true, request: next, news: item, answered }
  })
  if (!recorded.ok) return BOX_BUSY()
  if (!recorded.value.ok) {
    if (triage && recorded.value.lost && mem.held === id) mem.held = null
    return recorded.value.answer
  }
  const { request, news, answered } = recorded.value
  if (triage && mem.held === id) mem.held = null
  // a second `asked` for this request needs a new letter
  if (answered) mem.askedFor.delete(id)

  let status = 'no letter to the sender'
  if (lead.letter) {
    const orig = await senderLetter(mail, request)
    const own = shortName(mail.own)
    const text = input.outcome === 'todo' ? [`Accepted as a todo of project ${own}.`, ...(input.text === null ? [] : [input.text])].join('\n') : (input.text ?? '')
    if (orig === null) status = 'the letter to answer is gone: no reply written'
    else {
      const replied = await reply(mail, orig, key, true, text, false, live, request.from.role === 'triage' ? request.forRequest : null)
      status = replied.ok ? `reply ${replied.letter.id}: ${replied.status}` : `the reply was not written — ${replied.answer.text}`
    }
  }
  if (news !== null) await notify(mail, dir, news, live)
  const state = request.outcome === null ? request.state : `${request.state} (${request.outcome})`
  if (answered) status = 'the answer to your letter is in the thread already: take the request again'
  return done(`request ${request.id}: ${state}${request.todoRef !== null ? `, todo ${request.todoRef}` : ''}\n${status}`)
}
