#!/usr/bin/env python3
"""Generate tests/fixtures/openui.ts from the OpenUI 1.0 conformance fixtures.

[PL_VIS_P2] [SP_VIS_05_05] Tests have no file access (`claude plugin test`), so the fixtures that fit
the notation subset (SP_VIS §02_04) become a TypeScript module, with the test vocabulary built from
the fixtures' library.json. Run from the repository root, with the clone in ext_repos/openui:

    python3 mods/visual/tests/fixtures/make_fixtures.py
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
CLONE = ROOT / 'ext_repos' / 'openui'
FIXTURES = CLONE / 'spec' / 'fixtures' / '1.0'
OUT = Path(__file__).resolve().parent / 'openui.ts'
AREAS = ['grammar', 'streaming', 'errors', 'entry']

# Cases whose result depends on something other than syntax (SP_VIS §02_05, plan PL_VIS phase 2).
EXCLUDED = {
    'entry/007-no-root-component-call': 'the result depends on the root component of the library; '
                                        'the fallback root of the mod is deliberately different (SP_VIS §02_05)',
}
RESERVED = ('Query', 'Mutation', 'Action')


def strip_strings_and_comments(text):
    """Program text with quoted strings blanked out and comments removed."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in '"\'':
            q, i = c, i + 1
            while i < n and text[i] != q:
                i += 2 if text[i] == '\\' else 1
            i += 1
            out.append(' "" ')
            continue
        if c == '#' or text.startswith('//', i):
            while i < n and text[i] != '\n':
                i += 1
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def program_text(text):
    """The program out of its fences (SP_VIS §02_03, step 1): prose outside the blocks is not checked."""
    lines = text.split('\n')
    if not any(line.startswith('```') for line in lines):
        return text
    block, inside = [], False
    for line in lines:
        if line.startswith('```'):
            inside = not inside
        elif inside:
            block.append(line)
    return '\n'.join(block)


def outside_subset(text):
    """Why the program uses syntax outside the subset (SP_VIS §02_04), or None."""
    code = strip_strings_and_comments(program_text(text))
    for name in RESERVED:
        if re.search(r'\b%s\s*\(' % name, code):
            return 'reserved call `%s`' % name
    checks = [('$', 'state variables `$`'), ('@', 'functions `@`'), ('{', 'objects `{}`'), ('?', 'ternary `?`'),
              ('==', 'operators'), ('!', 'operators'), ('&', 'operators'), ('|', 'operators'), ('<', 'operators'),
              ('>', 'operators'), ('+', 'operators'), ('*', 'operators'), ('%', 'operators')]
    for sign, why in checks:
        if sign in code:
            return why
    if re.search(r'[A-Za-z_)\]]\s*\.', code) or re.search(r'\.\s*[A-Za-z_]', code):
        return 'member access `.`'
    if re.search(r'[A-Za-z0-9_)\]"]\s*-', code):
        return 'subtraction `-` after a value'
    if re.search(r'(?<![A-Za-z0-9_])/(?!/)', code):
        return 'operators'
    return None


def summary_line(case, why):
    return '//   %s — %s' % (case, why)


def type_of(prop, components, blocks):
    """The vocabulary type string of a JSON Schema property, or None when the subset has no such type."""
    def ref(r):
        name = r.split('/')[-1]
        return name if name in components else None
    if 'enum' in prop and prop.get('type') == 'string':
        return 'enum(%s)' % '|'.join(prop['enum'])
    t = prop.get('type')
    if t in ('string', 'number'):
        return t
    if t == 'boolean':
        return 'bool'
    if t == 'array':
        items = prop.get('items')
        if not items:
            return None
        refs = [ref(x['$ref']) for x in items.get('anyOf', [])] if 'anyOf' in items else [ref(items['$ref'])] if '$ref' in items else None
        if refs is None:
            inner = type_of(items, components, blocks)
            return 'list<%s>' % inner if inner else None
        if None in refs:
            return None
        if set(refs) == blocks:
            return 'list<block>'
        return 'list<comp<%s>>' % '|'.join(refs)
    if '$ref' in prop:
        name = ref(prop['$ref'])
        return 'comp<%s>' % name if name else None
    if 'anyOf' in prop:
        refs = [ref(x.get('$ref', '')) for x in prop['anyOf']]
        return 'comp<%s>' % '|'.join(refs) if None not in refs else None
    return None


def library_rows():
    """Rows of the test vocabulary from library.json, and the components left out with the reason."""
    library = json.loads((FIXTURES / 'library.json').read_text())
    defs = library['schema']['$defs']
    components = list(library['components'])
    root_children = defs[library['root']]['properties']['children']['items']['anyOf']
    blocks = {r['$ref'].split('/')[-1] for r in root_children}
    rows, skipped = {}, {}
    for name in components:
        d = defs[name]
        args, bad = [], None
        for key, prop in d.get('properties', {}).items():
            t = type_of(prop, components, blocks)
            if t is None:
                bad = '`%s` has no type in the subset' % key
                break
            args.append('%s%s: %s' % (key, '' if key in d.get('required', []) else '?', t))
        if bad:
            skipped[name] = bad
            continue
        cls = 'layout' if name in blocks else 'part'
        rows[name] = [name, cls, ', '.join(args), d.get('description', '')[:90]]
    changed = True
    while changed:
        changed = False
        for name, row in list(rows.items()):
            for other in skipped:
                if re.search(r'\b%s\b' % other, row[2]):
                    skipped[name] = 'refers to %s, left out' % other
                    del rows[name]
                    changed = True
                    break
    return list(rows.values()), skipped


def main():
    if not FIXTURES.is_dir():
        sys.exit('no fixtures at %s: clone the OpenUI repository into ext_repos/openui' % FIXTURES)
    commit = subprocess.run(['git', '-C', str(CLONE), 'rev-parse', '--short', 'HEAD'],
                            capture_output=True, text=True, check=True).stdout.strip()
    license_text = (CLONE / 'LICENSE').read_text().strip()
    cases, accepted, rejected = [], [], []
    for area in AREAS:
        for folder in sorted(p for p in (FIXTURES / area).iterdir() if p.is_dir()):
            case = '%s/%s' % (area, folder.name)
            chunks_file = folder / 'chunks.json'
            chunks = json.loads(chunks_file.read_text()) if chunks_file.exists() else None
            text = ''.join(chunks) if chunks is not None else (folder / 'input.oui').read_text()
            if (folder / 'patch.oui').exists() or (folder / 'interactions.json').exists():
                why = 'editing or interaction case'
            else:
                why = EXCLUDED.get(case) or outside_subset(text)
            if why:
                rejected.append(summary_line(case, why))
                continue
            accepted.append(case)
            expected = json.loads((folder / 'expected.json').read_text())
            cases.append({'name': case, 'input': None if chunks is not None else text, 'chunks': chunks, 'expected': expected})
    rows, skipped = library_rows()
    header = [
        '// Generated by tests/fixtures/make_fixtures.py; do not edit by hand. [PL_VIS_P2] [SP_VIS_05_05]',
        '// Source: OpenUI 1.0 conformance fixtures, spec/fixtures/1.0 of https://github.com/thesysdev/openui,',
        '// commit %s (clone in ext_repos/openui). The license of the source follows.' % commit,
        '//',
    ] + ['// ' + line if line else '//' for line in license_text.split('\n')] + [
        '//',
        '// Accepted (%d): %s' % (len(accepted), ', '.join(accepted)),
        '// Rejected (outside the notation subset of SP_VIS §02_04, or excluded by the plan):',
    ] + rejected + [
        '// Test vocabulary: the components of library.json with the same positional signatures; left out:',
    ] + ['//   %s — %s' % (name, why) for name, why in skipped.items()] + ['']
    body = [
        "import type { VocabRow } from '../../hooks/notation/vocab'",
        '',
        '/** An error of expected.json: `statementId` absent matches any statement. */',
        'export type OpenUiError = { code: string; statementId?: string }',
        '',
        '/** expected.json of a case (keys of OpenUI Appendix B). */',
        'export type OpenUiExpected = {',
        '  root: unknown',
        '  errors: OpenUiError[]',
        '  unresolved: string[]',
        '  orphans: string[]',
        '  incomplete: boolean',
        '  errorObjects?: Record<string, unknown>[]',
        '}',
        '',
        '/** One case: `input` for a program case, `chunks` for a streaming one. */',
        'export type OpenUiCase = { name: string; input: string | null; chunks: string[] | null; expected: OpenUiExpected }',
        '',
        '/** The test vocabulary from library.json. */',
        'export const LIBRARY_ROWS: readonly VocabRow[] = %s' % json.dumps(rows, indent=2, ensure_ascii=False),
        '',
        '/** The accepted cases. */',
        'export const CASES: readonly OpenUiCase[] = %s' % json.dumps(cases, indent=2, ensure_ascii=False),
        '',
    ]
    OUT.write_text('\n'.join(header + body))
    print('wrote %s: %d cases, %d rejected, %d library rows, skipped %s' % (OUT.relative_to(ROOT), len(cases), len(rejected), len(rows), ', '.join(skipped)))
    for line in rejected:
        print(line)


if __name__ == '__main__':
    main()
