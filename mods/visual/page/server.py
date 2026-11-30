#!/usr/bin/env python3
# [SP_VIS_02_15] The page server of the visual mod: listens on 127.0.0.1 only, serves the page document,
# streams the snapshot file of the session folder over SSE and passes the page's events to the mod as
# stdout lines. Every request needs the token. The mod passes the constants (one home: SP_VIS §01_11).
#
#   python3 -u server.py <session dir> <port, 0: any> <token> <PAGE_POLL_MS> <PAGE_PING_MS> <PAGE_EVENT_MAX_BYTES> <session: 1|0>
#
# stdout: `READY {"port":<n>}` once listening, then `EVENT <json>` per accepted POST /event and, [SP_SESS_02_16],
# `CLIENTS <n>` on every connection and disconnection of the event stream. The session view's snapshot
# (`page/session.json`) goes to the pages as the SSE event `session`, the same way as `snapshot`; with no such file
# the server and the page behave as before.
# It exits when its parent process is gone (the host), or once the snapshot says `"status":"stopped"`.

import hmac
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

SESSION_DIR, WANTED_PORT, TOKEN = sys.argv[1], int(sys.argv[2]), sys.argv[3]
POLL_S, PING_S, MAX_BYTES = int(sys.argv[4]) / 1000, int(sys.argv[5]) / 1000, int(sys.argv[6])
# [SP_SESS_02_16] With the session view part off the server never reads page/session.json (an earlier process's file).
SESSION_ON = len(sys.argv) > 7 and sys.argv[7] == '1'
STATE = os.path.join(SESSION_DIR, 'page', 'state.json')
SESSION = os.path.join(SESSION_DIR, 'page', 'session.json')
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page.xhtml'), 'rb') as f:
    DOCUMENT = f.read()

OUT = threading.Lock()
CLIENTS = [0]


def emit(kind, value):
    """One line of stdout for the mod; lines never interleave."""
    with OUT:
        sys.stdout.write(kind + ' ' + json.dumps(value, separators=(',', ':')) + '\n')
        sys.stdout.flush()


def read_file(path):
    """A snapshot file: (its identity, its text), or (None, None) while it is missing."""
    try:
        st = os.stat(path)
        with open(path, 'r', encoding='utf-8') as f:
            return (st.st_ino, st.st_mtime_ns, st.st_size), f.read()
    except OSError:
        return None, None


def read_state():
    return read_file(STATE)


def connected(step):
    """[SP_SESS_02_16] The count of open event streams after a connection (+1) or a disconnection (-1), as a line."""
    with OUT:
        CLIENTS[0] += step
        sys.stdout.write('CLIENTS ' + str(CLIENTS[0]) + '\n')
        sys.stdout.flush()


def sse(name, text):
    """One SSE event: each line of the file's text on its own `data:` line."""
    data = ''.join('data: ' + line + '\n' for line in text.split('\n'))
    return ('event: ' + name + '\n' + data + '\n').encode('utf-8')


def stopped(text):
    try:
        return json.loads(text).get('status') == 'stopped'
    except (ValueError, AttributeError):
        return False


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def allowed(self):
        given = parse_qs(urlparse(self.path).query).get('t', [''])[0]
        return hmac.compare_digest(given.encode(), TOKEN.encode())

    def plain(self, code, close=False):
        self.send_response(code)
        self.send_header('Content-Length', '0')
        if close:
            self.send_header('Connection', 'close')
            self.close_connection = True
        self.end_headers()

    def do_GET(self):
        if not self.allowed():
            return self.plain(403)
        path = urlparse(self.path).path
        if path == '/':
            self.send_response(200)
            self.send_header('Content-Type', 'application/xhtml+xml; charset=utf-8')
            self.send_header('Content-Length', str(len(DOCUMENT)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(DOCUMENT)
            return
        if path == '/events':
            return self.events()
        self.plain(404)

    def events(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'keep-alive')
        self.end_headers()
        self.close_connection = True
        sent = None
        sent_session = None
        pinged = time.monotonic()
        connected(1)
        try:
            while True:
                ident, text = read_state()
                if ident is not None and ident != sent:
                    sent = ident
                    self.wfile.write(sse('snapshot', text))
                    self.wfile.flush()
                    if stopped(text):
                        return
                # [SP_SESS_02_16] The session view's snapshot: at once when it is there, then on each change.
                ident, text = read_file(SESSION) if SESSION_ON else (None, None)
                if ident is not None and ident != sent_session:
                    sent_session = ident
                    self.wfile.write(sse('session', text))
                    self.wfile.flush()
                if time.monotonic() - pinged >= PING_S:
                    pinged = time.monotonic()
                    self.wfile.write(b': ping\n\n')
                    self.wfile.flush()
                time.sleep(POLL_S)
        except (BrokenPipeError, ConnectionResetError, OSError):
            return
        finally:
            connected(-1)

    def do_POST(self):
        if not self.allowed():
            return self.plain(403, close=True)
        if urlparse(self.path).path != '/event':
            return self.plain(404, close=True)
        try:
            length = int(self.headers.get('Content-Length') or '0')
        except ValueError:
            return self.plain(400, close=True)
        if length > MAX_BYTES:
            return self.plain(413, close=True)
        body = self.rfile.read(length) if length > 0 else b''
        try:
            value = json.loads(body.decode('utf-8'))
        except (UnicodeDecodeError, ValueError):
            return self.plain(400)
        if not isinstance(value, dict) or not isinstance(value.get('type'), str) or not isinstance(value.get('id'), str):
            return self.plain(400)
        emit('EVENT', value)
        self.plain(204)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def watch(parent):
    """Exits when the parent is gone, or a short while after the snapshot says `stopped` (the pages get it first)."""
    while True:
        time.sleep(0.5)
        if os.getppid() != parent:
            os._exit(0)
        ident, text = read_state()
        if ident is not None and stopped(text):
            time.sleep(POLL_S * 3)
            os._exit(0)


def main():
    parent = os.getppid()
    try:
        server = Server(('127.0.0.1', WANTED_PORT), Handler)
    except OSError:
        server = Server(('127.0.0.1', 0), Handler)
    threading.Thread(target=watch, args=(parent,), daemon=True).start()
    emit('READY', {'port': server.server_address[1]})
    server.serve_forever()


if __name__ == '__main__':
    main()
