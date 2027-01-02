#!/usr/bin/env python3
# [SP_VIS_02_15] The page server of the visual mod: listens on 127.0.0.1, serves the page document,
# streams the snapshot file of the session folder over SSE and passes the page's events to the mod as
# stdout lines. Every request needs the token. The mod passes the constants (one home: SP_VIS §01_11).
#
#   python3 -u server.py <session dir> <port, 0: any> <token> <PAGE_POLL_MS> <PAGE_PING_MS> <PAGE_EVENT_MAX_BYTES> <session: 1|0>
#
# stdout: `READY {"port":<n>}` once listening, then `EVENT <json>` per accepted POST /event and, [SP_SESS_02_16],
# `CLIENTS <n>` on every connection and disconnection of the event stream. The session view's snapshot
# (`page/session.json`) goes to the pages as the SSE event `session`, the same way as `snapshot`; with no such file
# the server and the page behave as before.
# [SP_SESS_02_39] While the snapshot `page/state.json` carries `lan` (a number, new at each opening), a second listener
# serves the same page with the same token on the machine's address in the local network; stdout says
# `LAN {"host":"<IPv4>","port":<n>}` or `LAN {"error":"<why>"}` when that changes.
# It exits when its parent process is gone (the host), or once the snapshot says `"status":"stopped"`.

import hmac
import ipaddress
import json
import os
import socket
import socketserver
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

SESSION_DIR, WANTED_PORT, TOKEN = sys.argv[1], int(sys.argv[2]), sys.argv[3]
POLL_S, PING_S, MAX_BYTES = int(sys.argv[4]) / 1000, int(sys.argv[5]) / 1000, int(sys.argv[6])
# [SP_SESS_02_16] With the session view part off the server never reads page/session.json (an earlier process's file).
SESSION_ON = len(sys.argv) > 7 and sys.argv[7] == '1'
# [SP_SESS_01_23] How often the machine's address in the local network is looked up again, and how long a connection
# from the network lives with no answer of its device, seconds.
LAN_CHECK_S, LAN_SILENT_S = 10, 30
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


def state_of(text):
    """The snapshot's fields; {} for a text that is no JSON object."""
    try:
        value = json.loads(text)
    except ValueError:
        return {}
    return value if isinstance(value, dict) else {}


def stopped(text):
    return state_of(text).get('status') == 'stopped'


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def allowed(self):
        if self.server.closed:
            # A connection kept from before the network listener closed.
            return False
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
            while not self.server.closed:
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
    closed = False

    def server_bind(self):
        # HTTPServer.server_bind asks the DNS for the address's name: seconds in a network whose DNS does not answer.
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


class LanServer(Server):
    """[SP_SESS_02_39] The listener of the local network. `close` ends every connection it took: a browser that kept one
    would go on asking a closed listener, after the access opens again too."""

    def __init__(self, *args):
        self.taken = set()
        super().__init__(*args)

    def get_request(self):
        # A phone that sleeps or leaves the network closes nothing: unanswered data ends the connection, and so does a
        # request that does not arrive.
        conn, address = super().get_request()
        conn.settimeout(LAN_SILENT_S)
        if hasattr(socket, 'TCP_USER_TIMEOUT'):
            conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_USER_TIMEOUT, LAN_SILENT_S * 1000)
        self.taken.add(conn)
        return conn, address

    def shutdown_request(self, request):
        self.taken.discard(request)
        super().shutdown_request(request)

    def open(self):
        threading.Thread(target=self.serve_forever, daemon=True).start()
        return self

    def close(self):
        self.closed = True
        self.shutdown()
        self.server_close()
        for conn in list(self.taken):
            try:
                conn.shutdown(socket.SHUT_RDWR)
            except OSError:
                # Ended by its own side meanwhile.
                pass


def lan_address():
    """The machine's own address on its default route (a UDP socket is connected, nothing is sent): (address, why none)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(('203.0.113.1', 9))
            host = probe.getsockname()[0]
    except OSError:
        return None, 'no local network address'
    address = ipaddress.ip_address(host)
    if address.is_loopback or address.is_unspecified:
        return None, 'no local network address'
    return (host, None) if address.is_private else (None, host + ' is not a private address')


def lan_step(lan, port):
    """[SP_SESS_02_39] The listener for the machine's address of now — the one given while the address is the same —
    and what the line `LAN` says of it."""
    host, why = lan_address()
    if lan is not None and lan.server_address[0] != host:
        lan.close()
        lan = None
    if host is None:
        return None, {'error': why}
    if lan is None:
        try:
            lan = LanServer((host, port), Handler).open()
        except OSError:
            try:
                lan = LanServer((host, 0), Handler).open()
            except OSError as e:
                return None, {'error': e.strerror or str(e)}
    return lan, {'host': host, 'port': lan.server_address[1]}


def watch(parent, port):
    """Exits when the parent is gone, or a short while after the snapshot says `stopped` (the pages get it first).
    [SP_SESS_02_39] Keeps the listener of the local network while the snapshot asks for it."""
    seen, state = None, {}
    lan, asked, said, looked = None, None, None, 0
    while True:
        time.sleep(0.5)
        if os.getppid() != parent:
            os._exit(0)
        ident, text = read_state()
        if ident is not None and ident != seen:
            seen, state = ident, state_of(text)
        if state.get('status') == 'stopped':
            time.sleep(POLL_S * 3)
            os._exit(0)
        if state.get('lan') != asked:
            asked, said, looked = state.get('lan'), None, None
        if asked is None:
            if lan is not None:
                lan.close()
                lan = None
        elif looked is None or time.monotonic() - looked >= LAN_CHECK_S:
            looked = time.monotonic()
            lan, line = lan_step(lan, port)
            if line != said:
                said = line
                emit('LAN', line)


def main():
    parent = os.getppid()
    try:
        server = Server(('127.0.0.1', WANTED_PORT), Handler)
    except OSError:
        server = Server(('127.0.0.1', 0), Handler)
    emit('READY', {'port': server.server_address[1]})
    threading.Thread(target=watch, args=(parent, server.server_address[1]), daemon=True).start()
    server.serve_forever()


if __name__ == '__main__':
    main()
