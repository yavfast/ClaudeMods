# [SP_SESS_01_24] [SP_SESS_02_43] The devices the person confirmed (`devices.json` of the shared folder: hashes of
# their keys, never the keys) and the codes that confirm them (this process's memory).

import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time

from certs import locked

PAIR_CODE_S, PAIR_TRIES, PAIR_AGAIN_S, DEVICE_DAYS = 300, 5, 30, 30
DEVICE_S = DEVICE_DAYS * 86400

BROWSERS = (('Edg', 'Edge'), ('Firefox', 'Firefox'), ('FxiOS', 'Firefox'), ('Chrome', 'Chrome'), ('CriOS', 'Chrome'), ('Safari', 'Safari'))
SYSTEMS = (('iPhone', 'iPhone'), ('iPad', 'iPad'), ('Android', 'Android'), ('Windows', 'Windows'), ('Macintosh', 'macOS'), ('Linux', 'Linux'))


def name_of(agent):
    """A device in words of ours: the text a device sends never reaches the chat."""
    found = [next((name for sign, name in known if sign in agent), None) for known in (BROWSERS, SYSTEMS)]
    return ', '.join(name for name in found if name) or 'unknown device'


def cookie_name(tls):
    """A browser lets no page over http replace or send a `Secure` cookie, so each scheme has a cookie of its own."""
    return 'sv_device' if tls else 'sv_device_http'


def key_in(cookies, tls):
    """The device's key in a Cookie header; other programs of this address set cookies of their own there."""
    found = re.search('(?:^|;)\\s*' + cookie_name(tls) + '=([0-9a-f]{32})\\s*(?:;|$)', cookies or '')
    return found.group(1) if found else None


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


class Devices:
    def __init__(self, folder):
        self.folder, self.path = folder, os.path.join(folder, 'devices.json')
        self.seen, self.list = None, []

    def read(self):
        """The records of the file; [] for a file that is missing or is not ours."""
        try:
            with open(self.path, 'r', encoding='utf-8') as f:
                value = json.load(f)
        except (OSError, ValueError):
            return []
        records = value.get('devices') if isinstance(value, dict) else None
        return [r for r in records if isinstance(r, dict) and isinstance(r.get('key'), str) and isinstance(r.get('at'), int)] if isinstance(records, list) else []

    def knows(self, key):
        """Whether the key is a confirmed device's; the file is read again only when it changed."""
        if key is None:
            return False
        try:
            st = os.stat(self.path)
            ident = (st.st_ino, st.st_mtime_ns, st.st_size)
        except OSError:
            return False
        seen, records = self.seen, self.list
        if ident != seen:
            records = self.read()
            self.list, self.seen = records, ident
        wanted, now = digest(key), time.time()
        return any(hmac.compare_digest(r['key'].encode(), wanted.encode()) and now - r['at'] < DEVICE_S for r in records)

    def add(self, name):
        """A new device's key; its record is on the disk. OSError when it is not."""
        key, now = secrets.token_hex(16), int(time.time())
        with locked(self.folder):
            records = [r for r in self.read() if now - r['at'] < DEVICE_S] + [{'key': digest(key), 'name': name, 'at': now}]
            handle = os.open(self.path + '.new', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(handle, 'w', encoding='utf-8') as f:
                json.dump({'v': 1, 'devices': records}, f)
            os.replace(self.path + '.new', self.path)
        return key


class Codes:
    """One code per device address, in this process's memory."""

    def __init__(self):
        self.lock, self.by = threading.Lock(), {}

    def live(self, address, now):
        held = self.by.get(address)
        return held if held and held['code'] is not None and now - held['at'] < PAIR_CODE_S else None

    def ask(self, address):
        """(status, a new code or None): 202 — a code is good, 429 — too soon for a new one."""
        with self.lock:
            now = time.monotonic()
            held = self.by.get(address)
            if held and now - held['at'] < PAIR_AGAIN_S:
                return (202 if self.live(address, now) else 429), None
            self.by = {a: h for a, h in self.by.items() if now - h['at'] < PAIR_CODE_S}
            code = '%06d' % secrets.randbelow(1000000)
            self.by[address] = {'code': code, 'at': now, 'tries': 0}
            return 202, code

    def answer(self, address, code, confirm):
        """204 with what `confirm` gave, 403 — another code, 410 — no code is good. A failed `confirm` keeps the code."""
        with self.lock:
            held = self.live(address, time.monotonic())
            if held is None:
                return 410, None
            if not hmac.compare_digest(held['code'].encode(), code.encode()):
                held['tries'] += 1
                if held['tries'] >= PAIR_TRIES:
                    held['code'] = None
                return 403, None
            key = confirm()
            held['code'] = None
            return 204, key
