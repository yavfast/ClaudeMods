#!/usr/bin/env python3
# [SP_VIS_02_15] [PL_VIS_P9] Smoke test of the page server outside the host (the plugin tests have no
# process or network). Run by hand:  python3 -I mods/visual/page/smoke.py
# Checks: the token (403), the document (application/xhtml+xml, well-formed XML), SSE `snapshot` at once
# and after a change, `: ping`, POST /event (204 + an EVENT line, 400, 413), a busy port, the exit on a
# `stopped` snapshot and when the parent process is gone.

import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, 'server.py')
TOKEN = 'ab' * 16
POLL_MS, PING_MS, MAX_BYTES = 50, 300, 16384
failures = []


def check(name, ok, detail=''):
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f' — {detail}'))
    if not ok:
        failures.append(name)


def write_state(folder, value):
    os.makedirs(os.path.join(folder, 'page'), exist_ok=True)
    path = os.path.join(folder, 'page', 'state.json')
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        f.write(json.dumps(value))
    os.replace(path + '.tmp', path)


def snapshot(seq, status='running'):
    return {'seq': seq, 'gallery': [], 'selected': None, 'vis': None, 'status': status}


def argv(folder, port=0):
    return [sys.executable, '-u', SERVER, folder, str(port), TOKEN, str(POLL_MS), str(PING_MS), str(MAX_BYTES)]


def ready(proc):
    line = proc.stdout.readline()
    if not line.startswith('READY '):
        raise SystemExit(f'no READY: {line!r} {proc.stderr.read() if proc.stderr else ""}')
    return json.loads(line[6:])['port']


def request(port, method, path, body=None, headers=None):
    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
    conn.request(method, path, body=body, headers=headers or {})
    resp = conn.getresponse()
    data = resp.read() if path.split('?')[0] != '/events' else b''
    return resp, data, conn


def sse_events(resp, want, timeout=3.0):
    """Reads SSE blocks until `want` of them were read (comments count as blocks)."""
    blocks, block = [], []
    deadline = time.monotonic() + timeout
    while len(blocks) < want and time.monotonic() < deadline:
        line = resp.fp.readline().decode('utf-8')
        if line == '':
            break
        if line == '\n':
            blocks.append(''.join(block))
            block = []
        else:
            block.append(line)
    return blocks


def main():
    folder = tempfile.mkdtemp(prefix='visual-smoke-')
    write_state(folder, snapshot(1))
    proc = subprocess.Popen(argv(folder), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    port = ready(proc)
    check('READY with a port', port > 0)

    check('403 without the token', request(port, 'GET', '/')[0].status == 403)
    check('403 with a wrong token', request(port, 'GET', '/?t=' + 'cd' * 16)[0].status == 403)
    resp, data, _ = request(port, 'GET', '/?t=' + TOKEN)
    check('GET / is application/xhtml+xml', resp.status == 200 and resp.getheader('Content-Type', '').startswith('application/xhtml+xml'))
    try:
        ET.fromstring(data)
        check('the document is well-formed XML', True)
    except ET.ParseError as e:
        check('the document is well-formed XML', False, str(e))

    resp, _, conn = request(port, 'GET', '/events?t=' + TOKEN)
    first = sse_events(resp, 1)
    check('SSE snapshot at once', first[:1] == ['event: snapshot\ndata: ' + json.dumps(snapshot(1)) + '\n'], repr(first))
    write_state(folder, snapshot(2))
    later = sse_events(resp, 3)
    check('SSE snapshot after a change', any('"seq": 2' in b for b in later), repr(later))
    check('SSE ping', any(b.startswith(': ping') for b in later + sse_events(resp, 2)), repr(later))
    conn.close()

    resp, _, _ = request(port, 'POST', '/event?t=' + TOKEN, json.dumps({'type': 'select', 'id': 'toolu_X'}), {'Content-Type': 'application/json'})
    line = proc.stdout.readline()
    check('POST /event: 204 and an EVENT line', resp.status == 204 and line == 'EVENT {"type":"select","id":"toolu_X"}\n', repr(line))
    check('POST /event: no JSON is 400', request(port, 'POST', '/event?t=' + TOKEN, 'nope')[0].status == 400)
    check('POST /event: no string type is 400', request(port, 'POST', '/event?t=' + TOKEN, '{"type":1,"id":"x"}')[0].status == 400)
    check('POST /event: over the limit is 413', request(port, 'POST', '/event?t=' + TOKEN, 'x' * (MAX_BYTES + 1))[0].status == 413)
    check('POST /event: no token is 403', request(port, 'POST', '/event', '{"type":"select","id":"x"}')[0].status == 403)

    other = tempfile.mkdtemp(prefix='visual-smoke-')
    write_state(other, snapshot(1))
    busy = subprocess.Popen(argv(other, port), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    second = ready(busy)
    check('a busy port gives another one', second not in (0, port), f'{second} vs {port}')
    write_state(other, snapshot(2, 'stopped'))
    try:
        busy.wait(timeout=3)
        check('exit on a stopped snapshot (second server)', True)
    except subprocess.TimeoutExpired:
        busy.kill()
        check('exit on a stopped snapshot (second server)', False, 'still running')

    write_state(folder, snapshot(3, 'stopped'))
    try:
        proc.wait(timeout=3)
        check('exit on a stopped snapshot', True)
    except subprocess.TimeoutExpired:
        proc.kill()
        check('exit on a stopped snapshot', False, 'still running')

    third = tempfile.mkdtemp(prefix='visual-smoke-')
    write_state(third, snapshot(1))
    parent_code = 'import subprocess, sys, time; p = subprocess.Popen(sys.argv[1:]); print("PID", p.pid, flush=True); time.sleep(1.0)'
    parent = subprocess.Popen([sys.executable, '-c', parent_code] + argv(third), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    child = int(parent.stdout.readline().split()[1])
    ready(parent)
    parent.wait(timeout=5)
    gone = False
    for _ in range(30):
        time.sleep(0.1)
        try:
            os.kill(child, 0)
        except ProcessLookupError:
            gone = True
            break
    check('exit when the parent is gone', gone)
    if not gone:
        os.kill(child, 9)

    for made in (folder, other, third):
        shutil.rmtree(made, ignore_errors=True)
    print(f'\n{len(failures)} failed' if failures else '\nall passed')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
