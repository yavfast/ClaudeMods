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
# [SP_SESS_02_42] [SP_SESS_02_43] [PL_SESS_P28]: the certificate by mkcert (or the page over http without it), the rights of
# a device nobody confirmed, the code and the device's key.

import http.client
import json
import os
import queue
import re
import shutil
import socket
import ssl
import stat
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
# Every session folder stands in BASE, so the folder `.lan` the servers share is a temporary one, and so is the authority.
BASE = tempfile.mkdtemp(prefix='visual-smoke-')
LAN = os.path.join(BASE, '.lan')
os.environ['CAROOT'] = os.path.join(BASE, 'caroot')
PHONE = {'User-Agent': 'Mozilla/5.0 (Linux; Android 13; <b>Pixel</b>) AppleWebKit/537.36 Chrome/159.0 Mobile Safari/537.36'}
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


def connection(host, port, tls=False):
    if not tls:
        return http.client.HTTPConnection(host, port, timeout=5)
    # A device that trusts the authority: the certificate must name the address.
    return http.client.HTTPSConnection(host, port, timeout=5, context=ssl.create_default_context(cafile=os.path.join(os.environ['CAROOT'], 'rootCA.pem')))


def request(port, method, path, body=None, headers=None, host='127.0.0.1', tls=False):
    conn = connection(host, port, tls)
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
    host, lan_port, tls = said['host'], said['port'], said['tls']
    have = shutil.which('mkcert') is not None
    check('LAN: the same port at another address', lan_port == port and host != '127.0.0.1', repr(said))
    check('LAN: TLS with mkcert here, else why not', tls == have and (tls or said.get('why') == 'mkcert is not installed'), repr(said))

    def ask(method, path, body=None, headers=None):
        return request(lan_port, method, path, body if body is None or isinstance(body, str) else json.dumps(body), headers, host, tls)

    check('LAN: 403 without the token', ask('GET', '/')[0].status == 403)
    check('LAN: the document', ask('GET', '/?t=' + TOKEN)[0].status == 200)
    if tls:
        check_certificate(host, lan_port, ask)
    resp, _, conn = ask('GET', '/events?t=' + TOKEN)
    check('LAN: its event stream counts', next_line(lines) == 'CLIENTS 1\n')
    first = sse_events(resp, 2)
    wanted = {'remote': True, 'control': False, 'tls': tls}
    check('LAN: SSE first says it only looks, then the snapshot', len(first) == 2 and you_of(first[0]) == wanted and first[1].startswith('event: snapshot'), repr(first))
    check_pair(port, ask, lines, tls)
    # A connection the browser keeps for its next request.
    kept = connection(host, lan_port, tls)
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
    if tls:
        check_remade(folder, lines, host)


def pem_of(host):
    """The newest certificate of the address in the shared folder."""
    made = [os.path.join(LAN, n) for n in os.listdir(LAN) if n.startswith(host + '-') and n.endswith('.pem')]
    return max(made, key=lambda p: os.stat(p).st_mtime_ns)


def you_of(block):
    return json.loads(block.split('data: ', 1)[1]) if block.startswith('event: you\n') else None


def check_certificate(host, port, ask):
    # [SP_SESS_02_42] The authority's certificate for a device; the key's file is the person's alone; a silent
    # connection holds nobody; no encryption — no page.
    resp, data, _ = ask('GET', '/ca.crt?t=' + TOKEN)
    with open(os.path.join(os.environ['CAROOT'], 'rootCA.pem'), 'rb') as f:
        check('TLS: /ca.crt is the authority', resp.status == 200 and data == f.read() and resp.getheader('Content-Type') == 'application/x-x509-ca-cert')
    check('TLS: /ca.crt needs the token', ask('GET', '/ca.crt')[0].status == 403)
    check('TLS: the certificate and its key are the person\'s alone', stat.S_IMODE(os.stat(pem_of(host)).st_mode) == 0o600 and stat.S_IMODE(os.stat(LAN).st_mode) == 0o700)
    silent = socket.create_connection((host, port))
    began = time.monotonic()
    check('TLS: a silent connection holds nobody', ask('GET', '/?t=' + TOKEN)[0].status == 200 and time.monotonic() - began < 2)
    silent.close()
    try:
        plain = request(port, 'GET', '/?t=' + TOKEN, host=host)[0].status
    except (OSError, http.client.HTTPException):
        plain = None
    check('TLS: no page over http', plain is None, repr(plain))


def check_remade(folder, lines, host):
    # [SP_SESS_02_42] The same certificate at the next opening; another authority makes its own.

    def opened(seq):
        write_state(folder, {**snapshot(seq), 'lan': seq})
        said = next_line(lines, 10)
        with open(pem_of(host), 'rb') as f:
            made = f.read()
        write_state(folder, snapshot(seq + 1))
        time.sleep(0.7)
        return said, made

    with open(pem_of(host), 'rb') as f:
        before = f.read()
    said, made = opened(13)
    check('TLS: the next opening keeps the certificate', '"tls":true' in said and made == before, repr(said))
    shutil.rmtree(os.environ['CAROOT'])
    said, made = opened(15)
    check('TLS: another authority has the certificate made anew', '"tls":true' in said and made != before, repr(said))


def check_pair(port, ask, lines, tls):
    # [SP_SESS_02_43] A device nobody confirmed only looks; the code from the chat confirms it; `devices.json` holds a
    # hash; without the file it only looks again.
    def event(kind, headers=None):
        return ask('POST', '/event?t=' + TOKEN, {'type': kind, 'id': 'session'}, headers)[0].status

    looks = ['select', 'view', 'rep', 'sess.mode', 'sess.mapview', 'sess.stageopen', 'sess.agentopen', 'sess.width']
    got = [event(k) for k in looks]
    check('a device that only looks: the events of the view pass', got == [204] * len(looks) and [json.loads(next_line(lines)[6:])['type'] for _ in looks] == looks, repr(got))
    acts = ['sess.request', 'sess.level', 'save', 'whatever']
    got = [event(k) for k in acts]
    check('a device that only looks: the rest is 403', got == [403] * len(acts), repr(got))
    got = [request(port, 'POST', '/event?t=' + TOKEN, json.dumps({'type': k, 'id': 'session'}))[0].status for k in acts]
    check('this machine: every event passes', got == [204] * len(acts) and [json.loads(next_line(lines)[6:])['type'] for _ in acts] == acts, repr(got))
    check('this machine: confirmed without a code', request(port, 'POST', '/pair?t=' + TOKEN, '{}')[0].status == 204)

    def pair(body, headers=None):
        return ask('POST', '/pair?t=' + TOKEN, body, headers or PHONE)[0]

    check('pair: 403 without the token', ask('POST', '/pair', {})[0].status == 403)
    check('pair: another form is 400', [pair(b).status for b in ('[]', {'code': 123456}, {'code': '12345'}, {'code': '１２３４５６'}, {'x': 1})] == [400] * 5)
    check('pair: a code nobody asked for is 410', pair({'code': '000000'}).status == 410)
    status, line = pair({}).status, next_line(lines)
    said = json.loads(line[5:]) if line.startswith('PAIR {') else {}
    code = said.get('code', '')
    check('pair: a code for the chat, the device in our words', status == 202 and re.fullmatch('[0-9]{6}', code) is not None and said.get('name') == 'Chrome, Android' and set(said) == {'code', 'from', 'name'}, repr(line))
    check('pair: asked again at once, the same code stands', pair({}).status == 202)
    wrong = '000000' if code != '000000' else '000001'
    check('pair: a wrong code is 403', pair({'code': wrong}).status == 403)
    resp = pair({'code': code})
    cookie = resp.getheader('Set-Cookie', '')
    key = cookie.split(';')[0]
    check('pair: the code confirms', resp.status == 204 and re.fullmatch(('sv_device' if tls else 'sv_device_http') + '=[0-9a-f]{32}', key) is not None and 'HttpOnly; SameSite=Strict' in cookie and cookie.endswith('; Secure') == tls, repr(cookie))
    line = next_line(lines)
    check('pair: a line for the chat, and only one code was said', line.startswith('PAIRED {') and 'Chrome, Android' in line, repr(line))
    check('pair: a used code is 410', pair({'code': code}).status == 410)
    check('pair: a new code too soon is 429', pair({}).status == 429)
    path = os.path.join(LAN, 'devices.json')
    with open(path, encoding='utf-8') as f:
        text = f.read()
    check('devices.json: a hash, for the person alone', key[10:] not in text and stat.S_IMODE(os.stat(path).st_mode) == 0o600)
    mine = {'Cookie': 'other=1; ' + key}
    check('a confirmed device: every event passes', [event(k, mine) for k in acts] == [204] * len(acts))
    for _ in acts:
        next_line(lines)
    check('another key only looks', event('sess.request', {'Cookie': key.split('=')[0] + '=' + 'ab' * 16}) == 403)
    resp, _, conn = ask('GET', '/events?t=' + TOKEN, None, mine)
    next_line(lines)
    check('a confirmed device: SSE says so', you_of(sse_events(resp, 1)[0]) == {'remote': True, 'control': True, 'tls': tls})
    os.remove(path)
    blocks = [you_of(b) for b in sse_events(resp, 4)]
    check('forgotten: SSE says so', {'remote': True, 'control': False, 'tls': tls} in blocks, repr(blocks))
    check('forgotten: it only looks', event('sess.request', mine) == 403)
    resp.close()
    conn.close()
    line = next_line(lines)
    check('its stream ends', line == 'CLIENTS 1\n', repr(line))


def check_codes():
    # [SP_SESS_02_43] Five tries on one code, its time, one code per address, an old confirmation: the clock is ours here.
    sys.dont_write_bytecode = True
    sys.path.insert(0, HERE)
    import devices
    clock = [1000.0]
    real = devices.time
    devices.time = type('T', (), {'monotonic': staticmethod(lambda: clock[0]), 'time': staticmethod(lambda: clock[0])})
    try:
        codes = devices.Codes()
        _, code = codes.ask('a')
        wrong = '000000' if code != '000000' else '000001'
        got = [codes.answer('a', wrong, lambda: 'k')[0] for _ in range(6)]
        check('codes: five tries, then none is good', got == [403] * 5 + [410] and codes.answer('a', code, lambda: 'k')[0] == 410, repr(got))
        check('codes: too soon after them', codes.ask('a') == (429, None))
        clock[0] += devices.PAIR_AGAIN_S
        _, code = codes.ask('a')
        check('codes: another address has none', codes.answer('b', code, lambda: 'k')[0] == 410)

        def broken():
            raise OSError('disk')

        try:
            codes.answer('a', code, broken)
            failed = False
        except OSError:
            failed = True
        check('codes: a device not saved keeps the code', failed and codes.answer('a', code, lambda: 'k') == (204, 'k'))
        clock[0] += devices.PAIR_AGAIN_S
        _, code = codes.ask('a')
        clock[0] += devices.PAIR_CODE_S
        check('codes: an old code is not good', codes.answer('a', code, lambda: 'k')[0] == 410)
        folder = os.path.join(BASE, 'old')
        kept = devices.Devices(folder)
        key = kept.add('x')
        known = kept.knows(key)
        clock[0] += devices.DEVICE_S
        check('devices: confirmed for DEVICE_DAYS', known and not kept.knows(key))
        kept.add('y')
        check('devices: an old record goes with the next write', len(kept.read()) == 1)
        names = [devices.name_of(a) for a in ('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1', 'Mozilla/5.0 (Macintosh) Chrome/1 Safari/1 Edg/1', 'curl/8 ; Code 123456', '')]
        check('devices: names of our words', names == ['Safari, iPhone', 'Edge, macOS', 'unknown device', 'unknown device'], repr(names))
    finally:
        devices.time = real


def check_no_mkcert():
    # [SP_SESS_02_42] Without the program the page opens over http and says why; once it is there, the next number of `lan`
    # brings the certificate. [SP_SESS_02_43] The cookie of http has its own name: a browser keeps a `Secure` one from it.
    folder = tempfile.mkdtemp(dir=BASE)
    write_state(folder, {**snapshot(1), 'lan': 1})
    empty = tempfile.mkdtemp(dir=BASE)
    proc = subprocess.Popen(argv(folder), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env={**os.environ, 'PATH': empty})
    ready(proc)
    lines = lines_of(proc)
    line = next_line(lines)
    said = json.loads(line[4:]) if line.startswith('LAN {') else {}
    if 'error' not in said:
        check('no mkcert: not encrypted, said so', said.get('tls') is False and said.get('why') == 'mkcert is not installed', repr(line))
        check('no mkcert: the page over http', request(said['port'], 'GET', '/?t=' + TOKEN, host=said['host'])[0].status == 200)
        there = lambda body: request(said['port'], 'POST', '/pair?t=' + TOKEN, json.dumps(body), PHONE, said['host'])[0]
        there({})
        cookie = there({'code': json.loads(next_line(lines)[5:])['code']}).getheader('Set-Cookie', '')
        next_line(lines)
        check('no mkcert: a cookie of its own name, not Secure', cookie.startswith('sv_device_http=') and 'Secure' not in cookie, repr(cookie))
        passed = request(said['port'], 'POST', '/event?t=' + TOKEN, '{"type":"save","id":"x"}', {'Cookie': 'sv_device=' + 'ab' * 16 + '; ' + cookie.split(';')[0]}, said['host'])[0].status
        check('no mkcert: the confirmed device acts', passed == 204 and next_line(lines).startswith('EVENT '), repr(passed))
        write_state(folder, {**snapshot(2), 'lan': 2})
        line = next_line(lines)
        check('no mkcert: asked again, the same page and reason', json.loads(line[4:]) == said, repr(line))
        if shutil.which('mkcert'):
            os.symlink(shutil.which('mkcert'), os.path.join(empty, 'mkcert'))
            write_state(folder, {**snapshot(3), 'lan': 3})
            line = next_line(lines, 10)
            check('mkcert installed since: asked again, the page is encrypted', json.loads(line[4:]) == {'host': said['host'], 'port': said['port'], 'tls': True}, repr(line))
    proc.kill()
    proc.wait()


def check_phone(page):
    # [SP_SESS_02_41] One width makes a phone for the styles and for the script.
    widths = re.findall(r'\(max-width: (\d+)px\)', page)
    check('the phone is one width in the styles and the script', len(widths) >= 2 and set(widths) == {'600'}, repr(widths))


def main():
    folder = tempfile.mkdtemp(dir=BASE)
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
    check('SSE: this machine is confirmed', [you_of(b) for b in sse_events(resp, 1)] == [{'remote': False, 'control': True, 'tls': False}])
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
    second_first = sse_events(resp2, 3)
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
    check_codes()
    check_no_mkcert()

    other = tempfile.mkdtemp(dir=BASE)
    write_state(other, snapshot(1))
    # The second server runs with the session view part off: a page/session.json there is never served.
    write_state(other, {'seq': 9, 'mode': 'working', 'rows': []}, 'session.json')
    busy = subprocess.Popen(argv(other, port, '0'), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    second = ready(busy)
    check('a busy port gives another one', second not in (0, port), f'{second} vs {port}')
    resp3, _, conn3 = request(second, 'GET', '/events?t=' + TOKEN)
    blocks = sse_events(resp3, 3, 1.0)[1:]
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

    third = tempfile.mkdtemp(dir=BASE)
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

    # mkcert leaves the authority's key read-only; its folder is ours.
    shutil.rmtree(BASE, ignore_errors=True)
    print(f'\n{len(failures)} failed' if failures else '\nall passed')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
