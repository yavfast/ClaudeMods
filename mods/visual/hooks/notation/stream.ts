// [SP_VIS_02_06] The streaming parse of a description being written (OpenUI 1.0 §4): complete
// statements are parsed once and kept, the tail is closed implicitly on every read, and the end of the
// stream gives the batch result (§02_04).

import type { VisError } from '../errors'
import { lex, prepareStart } from './lex'
import { assemble, parseFrom, parseStatement, statementRanges, type Program, type Range, type Statement } from './parse'

/**
 * [SP_VIS_02_06] The streaming parse of one growing `source`. `push` only appends; the result is read
 * on demand (`program`, `end`), so a reader that redraws at most every REDRAW_MIN_MS lexes the tail once
 * per redraw, not once per chunk.
 */
export class NotationStream {
  private text = ''
  /** Prepared text of `text` (`prepareStart`) as the last read saw it. */
  private prepared = ''
  /** Offset in `prepared` after the newline of the last complete statement. */
  private doneEnd = 0
  /** Complete statements in text order, past MAX_STATEMENTS too (the batch parse counts them). */
  private done: Statement[] = []
  /** Parse problems of the complete statements, in text order. */
  private doneProblems: VisError[] = []

  /** Appends a chunk of `source`. */
  push(chunk: string): void {
    this.text += chunk
  }

  /**
   * [SP_VIS_02_06] The streamed result: the complete statements and the tail closed implicitly
   * (`complete: false`). A tail that needed closing does not replace a complete statement of its name;
   * a tail that does not parse gives no statement.
   */
  program(): Program {
    const range = this.advance()
    const statements = [...this.done]
    const problems = [...this.doneProblems]
    if (range) {
      const tailProblems: VisError[] = []
      const tail = parseStatement(range.tokens, false, tailProblems)
      if (tail && !(range.open && this.done.some(statement => statement.name === tail.name))) {
        statements.push(tail)
        problems.push(...tailProblems)
      }
    }
    // `prepareStart` trims the start, so a prepared text of blanks only is empty
    return assemble(statements, problems, this.prepared.length === 0)
  }

  /**
   * [SP_VIS_02_06] The result at the end of the stream: the complete statements and the tail, trimmed
   * at its end, read as the batch parse reads its last statement. Equal to `parse` of the whole text.
   */
  end(): Program {
    this.advance()
    const problems = [...this.doneProblems]
    const prepared = this.prepared.trimEnd()
    const statements = [...this.done, ...parseFrom(prepared, this.doneEnd, problems)]
    return assemble(statements, problems, prepared.length === 0)
  }

  /**
   * Prepares the text again and parses the statements completed since the last read; returns the tail's
   * range, if any. When the prepared text no longer starts with the complete part (a fence arrived), the
   * cache is dropped (§02_06, item 4).
   */
  private advance(): Range | undefined {
    const prepared = prepareStart(this.text)
    if (!prepared.startsWith(this.prepared.slice(0, this.doneEnd))) {
      this.doneEnd = 0
      this.done = []
      this.doneProblems = []
    }
    this.prepared = prepared
    for (const range of statementRanges(lex(prepared, this.doneEnd))) {
      if (range.end === null) return range
      const statement = parseStatement(range.tokens, true, this.doneProblems)
      if (statement) this.done.push(statement)
      this.doneEnd = range.end
    }
    return undefined
  }
}
