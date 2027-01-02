# [SP_SESS_01_24] [SP_SESS_02_42] The certificate of the page's listener in the local network, made by mkcert
# (https://github.com/FiloSottile/mkcert) with its own local authority, and the folder `.lan` the servers of every
# session of this machine share. `mkcert -install` is never run: the browsers of this machine need no authority.

import contextlib
import fcntl
import hashlib
import os
import ssl
import subprocess
import time

# The age a certificate is made anew at (mkcert gives 825 days), and how long one command of mkcert may take.
CERT_DAYS, MKCERT_S = 700, 8


class NoCertificate(Exception):
    """Why the listener has no certificate, in words for the person."""


def shared_folder(session_dir):
    return os.path.join(os.path.dirname(os.path.abspath(session_dir)), '.lan')


@contextlib.contextmanager
def locked(folder):
    """The folder, made when it is missing, held against the servers of the other sessions."""
    os.makedirs(folder, mode=0o700, exist_ok=True)
    handle = os.open(os.path.join(folder, 'lock'), os.O_RDWR | os.O_CREAT, 0o600)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield
    finally:
        os.close(handle)


def mkcert(*args):
    """The output of one command of mkcert."""
    try:
        done = subprocess.run(('mkcert',) + args, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=MKCERT_S)
    except FileNotFoundError:
        raise NoCertificate('mkcert is not installed')
    except subprocess.TimeoutExpired:
        raise NoCertificate('mkcert gave no answer in ' + str(MKCERT_S) + ' s')
    except OSError as e:
        raise NoCertificate('mkcert: ' + (e.strerror or str(e)))
    if done.returncode != 0:
        said = [line.strip() for line in done.stderr.split('\n') if line.strip()]
        raise NoCertificate('mkcert: ' + (said[-1] if said else 'exited with code ' + str(done.returncode)))
    return done.stdout.strip()


def name_for(folder, host, authority):
    """The certificate's file carries a mark of the authority that made it: another authority has one of its own."""
    with open(authority, 'rb') as f:
        return os.path.join(folder, host + '-' + hashlib.sha256(f.read()).hexdigest()[:8] + '.pem')


def fresh(pem):
    try:
        return time.time() - os.stat(pem).st_mtime < CERT_DAYS * 86400
    except OSError:
        return False


def certificate(folder, host):
    """[SP_SESS_02_42] (the TLS context for the address, the authority's certificate file); NoCertificate says why none."""
    try:
        authority = os.path.join(mkcert('-CAROOT'), 'rootCA.pem')
        with locked(folder):
            pem = name_for(folder, host, authority) if os.path.exists(authority) else None
            if pem is None or not fresh(pem):
                # One name for both: mkcert writes the certificate and its key into one file, mode 600. It makes the
                # authority as well when there is none.
                made = os.path.join(folder, host + '.new')
                mkcert('-cert-file', made, '-key-file', made, host)
                pem = name_for(folder, host, authority)
                os.replace(made, pem)
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.minimum_version = ssl.TLSVersion.TLSv1_2
            context.load_cert_chain(pem)
        return context, authority
    except OSError as e:
        # ssl.SSLError is an OSError as well.
        raise NoCertificate('certificate: ' + (e.strerror or str(e)))
