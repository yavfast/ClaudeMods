#!/usr/bin/env python3
# [SP_VIS_02_15] [PL_VIS_P9] Smoke test of the page server outside the host (the plugin tests have no
# process or network). Run by hand:  python3 -I mods/visual/page/smoke.py
# Checks: the token (403), the document (application/xhtml+xml, well-formed XML), SSE `snapshot` at once
# and after a change, `: ping`, POST /event (204 + an EVENT line, 400, 413), a busy port, the exit on a
# `stopped` snapshot and when the parent process is gone. [SP_SESS_02_16] [PL_SESS_P8]: no SSE `session` while
# `page/session.json` is missing, the event after the file is written and after its change, `CLIENTS <n>` lines on
# a connection and a disconnection of the event stream. [SP_SESS_02_31] [SP_SESS_DEC_41]: the blinking dot's style —
# the period BLINK_PERIOD_MS of hooks/session/constants.ts and the reduced-motion rule. [SP_SESS_02_39] [PL_SESS_P27]:
# the listener of the local network, opened and closed by the snapshot's `lan` (on a machine with no such address —
# its error line); [SP_SESS_02_41]: the phone's width is one number in the styles and the script.

import http.client
import json
import os
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, 'server.py')
TOKEN = 'ab' * 16
POLL_MS, PING_MS, MAX_BYTES = 50, 300, 16384
failures = []


def check_blink(page):
    # [SP_SESS_02_31] [SP_SESS_DEC_41] The page's style blinks the dot with the period of the constant the spec names;
    # reduced motion stops it.
    with open(os.path.join(HERE, '..', 'hooks', 'session', 'constants.ts'), encoding='utf-8') as f:
        found = re.search(r'export const BLINK_PERIOD_MS = ([0-9_]+)', f.read())
    period = int(found.group(1).replace('_', '')) / 1000 if found else None
    secs = lambda v: f'{v:g}s'
    check('the dot blinks with BLINK_PERIOD_MS', period is not None and f'.sv-blink {{ animation: sv-blink {secs(period)} ' in page, f'period {period}')
    check('reduced motion stops the blink', '@media (prefers-reduced-motion: reduce) { .sv-blink { animation: none; } }' in page)
    check('no three dots are left', '.sv-dots' not in page)


def check(name, ok, detail=''):
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f' — {detail}'))
    if not ok:
        failures.append(name)


def write_state(folder, value, name='state.json'):
    os.makedirs(os.path.join(folder, 'page'), exist_ok=True)
    path = os.path.join(folder, 'page', name)
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        f.write(json.dumps(value))
    os.replace(path + '.tmp', path)


def lines_of(proc):
    """The server's stdout lines after READY, read by a thread, so a check can wait for one with a timeout."""
    lines = queue.Queue()

    def read():
        for line in proc.stdout:
            lines.put(line)

    threading.Thread(target=read, daemon=True).start()
    return lines


def next_line(lines, timeout=3.0):
    try:
        return lines.get(timeout=timeout)
    except queue.Empty:
        return ''


def snapshot(seq, status='running'):
    return {'seq': seq, 'gallery': [], 'selected': None, 'vis': None, 'status': status}


def argv(folder, port=0, session='1'):
    return [sys.executable, '-u', SERVER, folder, str(port), TOKEN, str(POLL_MS), str(PING_MS), str(MAX_BYTES), session]


def ready(proc):
    line = proc.stdout.readline()
    if not line.startswith('READY '):
        raise SystemExit(f'no READY: {line!r} {proc.stderr.read() if proc.stderr else ""}')
    return json.loads(line[6:])['port']


def request(port, method, path, body=None, headers=None, host='127.0.0.1'):
    conn = http.client.HTTPConnection(host, port, timeout=5)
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


def refused(host, port):
    try:
        request(port, 'GET', '/?t=' + TOKEN, host=host)
        return False
    except OSError:
        return True


def check_lan(folder, port, lines):
    # [SP_SESS_02_39] `lan` in the snapshot opens the listener, a new number has it said again, no `lan` closes it with
    # its event streams; the listener of this machine stays.
    write_state(folder, {**snapshot(10), 'lan': 1})
    line = next_line(lines)
    check('LAN line on `lan`', line.startswith('LAN {'), repr(line))
    said = json.loads(line[4:]) if line.startswith('LAN {') else {}
    if 'error' in said:
        check('LAN: no address of a local network here, said so', said['error'] != '')
        print('      (the checks over the network address are left out)')
        write_state(folder, snapshot(11))
        return
    host, lan_port = said['host'], said['port']
    check('LAN: the same port at another address', lan_port == port and host != '127.0.0.1', repr(said))
    check('LAN: 403 without the token', request(lan_port, 'GET', '/', host=host)[0].status == 403)
    check('LAN: the document', request(lan_port, 'GET', '/?t=' + TOKEN, host=host)[0].status == 200)
    resp, _, _ = request(lan_port, 'POST', '/event?t=' + TOKEN, json.dumps({'type': 'sess.request', 'id': 'session'}), host=host)
    line = next_line(lines)
    check('LAN: POST /event gives an EVENT line', resp.status == 204 and line == 'EVENT {"type":"sess.request","id":"session"}\n', repr(line))
    resp, _, conn = request(lan_port, 'GET', '/events?t=' + TOKEN, host=host)
    check('LAN: its event stream counts', next_line(lines) == 'CLIENTS 1\n')
    check('LAN: SSE snapshot at once', any(b.startswith('event: snapshot') for b in sse_events(resp, 1)))
    # A connection the browser keeps for its next request.
    kept = http.client.HTTPConnection(host, lan_port, timeout=5)
    kept.request('GET', '/?t=' + TOKEN)
    kept.getresponse().read()
    write_state(folder, {**snapshot(11), 'lan': 2})
    line = next_line(lines)
    check('LAN: a new number says the address again', line == 'LAN ' + json.dumps(said, separators=(',', ':')) + '\n', repr(line))
    write_state(folder, snapshot(12))
    line = next_line(lines)
    check('LAN closed: its event stream ends', line == 'CLIENTS 0\n', repr(line))
    resp.close()
    conn.close()
    kept.sock.settimeout(3)
    try:
        over = kept.sock.recv(1) == b''
    except OSError as e:
        over = not isinstance(e, TimeoutError)
    check('LAN closed: a kept connection ends', over)
    kept.close()
    check('LAN closed: no connection', refused(host, lan_port))
    check('LAN closed: this machine still served', request(port, 'GET', '/?t=' + TOKEN)[0].status == 200)


def check_phone(page):
    # [SP_SESS_02_41] One width makes a phone for the styles and for the script.
    widths = re.findall(r'\(max-width: (\d+)px\)', page)
    check('the phone is one width in the styles and the script', len(widths) >= 2 and set(widths) == {'600'}, repr(widths))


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
    check_blink(data.decode('utf-8'))
    check_phone(data.decode('utf-8'))

    lines = lines_of(proc)
    resp, _, conn = request(port, 'GET', '/events?t=' + TOKEN)
    check('CLIENTS 1 on a connection', next_line(lines) == 'CLIENTS 1\n')
    first = sse_events(resp, 1)
    check('SSE snapshot at once', first[:1] == ['event: snapshot\ndata: ' + json.dumps(snapshot(1)) + '\n'], repr(first))
    write_state(folder, snapshot(2))
    later = sse_events(resp, 3)
    check('SSE snapshot after a change', any('"seq": 2' in b for b in later), repr(later))
    check('SSE ping', any(b.startswith(': ping') for b in later + sse_events(resp, 2)), repr(later))
    check('no SSE session while page/session.json is missing', not any(b.startswith('event: session') for b in first + later), repr(later))
    session = {'seq': 1, 'mode': 'working', 'rows': []}
    write_state(folder, session, 'session.json')
    blocks = sse_events(resp, 3)
    check('SSE session after the file is written', ('event: session\ndata: ' + json.dumps(session) + '\n') in blocks, repr(blocks))
    write_state(folder, {**session, 'seq': 2}, 'session.json')
    blocks = sse_events(resp, 3)
    check('SSE session after a change', any(b.startswith('event: session') and '"seq": 2' in b for b in blocks), repr(blocks))
    resp2, _, conn2 = request(port, 'GET', '/events?t=' + TOKEN)
    check('CLIENTS 2 on a second connection', next_line(lines) == 'CLIENTS 2\n')
    second_first = sse_events(resp2, 2)
    check('SSE session at once on a connection', any(b.startswith('event: session') and '"seq": 2' in b for b in second_first), repr(second_first))
    # The response holds the socket's file: both must close for the server to see the disconnection.
    resp2.close()
    conn2.close()
    resp.close()
    conn.close()
    # A disconnection shows at the next write to the stream (a ping), so the two lines come within a few pings.
    gone = [next_line(lines, PING_MS / 1000 * 6), next_line(lines, PING_MS / 1000 * 6)]
    check('CLIENTS 1, then 0 on disconnections', gone == ['CLIENTS 1\n', 'CLIENTS 0\n'], repr(gone))

    resp, _, _ = request(port, 'POST', '/event?t=' + TOKEN, json.dumps({'type': 'select', 'id': 'toolu_X'}), {'Content-Type': 'application/json'})
    line = next_line(lines)
    check('POST /event: 204 and an EVENT line', resp.status == 204 and line == 'EVENT {"type":"select","id":"toolu_X"}\n', repr(line))
    check('POST /event: no JSON is 400', request(port, 'POST', '/event?t=' + TOKEN, 'nope')[0].status == 400)
    check('POST /event: no string type is 400', request(port, 'POST', '/event?t=' + TOKEN, '{"type":1,"id":"x"}')[0].status == 400)
    check('POST /event: over the limit is 413', request(port, 'POST', '/event?t=' + TOKEN, 'x' * (MAX_BYTES + 1))[0].status == 413)
    check('POST /event: no token is 403', request(port, 'POST', '/event', '{"type":"select","id":"x"}')[0].status == 403)

    check_lan(folder, port, lines)

    other = tempfile.mkdtemp(prefix='visual-smoke-')
    write_state(other, snapshot(1))
    # The second server runs with the session view part off: a page/session.json there is never served.
    write_state(other, {'seq': 9, 'mode': 'working', 'rows': []}, 'session.json')
    busy = subprocess.Popen(argv(other, port, '0'), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    second = ready(busy)
    check('a busy port gives another one', second not in (0, port), f'{second} vs {port}')
    resp3, _, conn3 = request(second, 'GET', '/events?t=' + TOKEN)
    blocks = sse_events(resp3, 2, 1.0)
    check('the part off: no SSE session from an old page/session.json', blocks[:1] and blocks[0].startswith('event: snapshot') and not any(b.startswith('event: session') for b in blocks), repr(blocks))
    resp3.close()
    conn3.close()
    write_state(other, snapshot(2, 'stopped'))
    try:
        busy.wait(timeout=3)
        check('exit on a stopped snapshot (second server)', True)
    except subprocess.TimeoutExpired:
        busy.kill()
        check('exit on a stopped snapshot (second server)', False, 'still running')

    write_state(folder, snapshot(20, 'stopped'))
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
