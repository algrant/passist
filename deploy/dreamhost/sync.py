#!/usr/bin/env python3
"""passist sync backend as a plain cgi script (e.g. on dreamhost).

One POST endpoint, json in and out:
  {"action": "create", "code": "...", "data": {...}}  -> {"ok": true}
  {"action": "fetch",  "code": "..."}                 -> {"data": {...}, "updatedAt": "..."}
  {"action": "save",   "code": "...", "data": {...}}  -> {"ok": true}
  {"action": "wish",   "message": "...", "page": "/"} -> {"ok": true}

data is an opaque json snapshot (currently { patterns, lists }).
Wishes are anonymous feedback, appended to wishes.jsonl - no ip or
identity is stored with them (rate limiting uses separate, hashed,
auto-expiring counters).

Codes are client-generated three word combinations; accounts are json
files named by the sha256 of the code, so the codes themselves never
touch the disk. Keep DATA_DIR outside the web root.
"""

import hashlib
import json
import os
import re
import sys
import time

DATA_DIR = os.path.expanduser(os.environ.get('PASSIST_SYNC_DIR', '~/passist-sync-data'))
MAX_BYTES = 200_000                      # a saved list is a few kb; this is plenty
CODE_RE = re.compile(r'^[a-z]+-[a-z]+-[a-z]+$')
RATE_LIMITS = {                          # action: (max requests, per seconds, per ip)
    'create': (20, 24 * 3600),
    'fetch': (120, 600),
    'save': (240, 600),
    'wish': (20, 24 * 3600),
}
MAX_WISH_CHARS = 1000
MAX_WISHES_BYTES = 5_000_000             # stop accepting before the disk does


def respond(status, obj):
    sys.stdout.write('Status: %d\r\n' % status)
    sys.stdout.write('Content-Type: application/json\r\n\r\n')
    sys.stdout.write(json.dumps(obj))
    sys.exit(0)


def rate_limit(ip, action):
    limit, window = RATE_LIMITS[action]
    path = os.path.join(DATA_DIR, 'ratelimit-%s.json' %
                        hashlib.sha256(('%s:%s' % (ip, action)).encode()).hexdigest()[:16])
    cutoff = time.time() - window
    try:
        with open(path) as f:
            stamps = [t for t in json.load(f) if t > cutoff]
    except (OSError, ValueError):
        stamps = []
    if len(stamps) >= limit:
        respond(429, {'error': 'too many requests, try again later'})
    stamps.append(time.time())
    write_atomic(path, json.dumps(stamps))


def write_atomic(path, content):
    tmp = path + '.tmp.%d' % os.getpid()
    with open(tmp, 'w') as f:
        f.write(content)
    os.replace(tmp, path)


def main():
    os.makedirs(DATA_DIR, exist_ok=True)

    if os.environ.get('REQUEST_METHOD') != 'POST':
        respond(405, {'error': 'post only'})
    try:
        length = int(os.environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        length = 0
    if length <= 0 or length > MAX_BYTES:
        respond(413, {'error': 'request too large'})
    try:
        body = json.loads(sys.stdin.read(length))
    except ValueError:
        respond(400, {'error': 'bad json'})

    action = body.get('action')
    if action not in RATE_LIMITS:
        respond(400, {'error': 'unknown action'})
    ip = os.environ.get('REMOTE_ADDR', 'unknown')

    if action == 'wish':
        rate_limit(ip, action)
        message = str(body.get('message') or '').strip()
        page = str(body.get('page') or '')
        if not message or len(message) > MAX_WISH_CHARS:
            respond(400, {'error': 'a wish is 1 to %d characters' % MAX_WISH_CHARS})
        if not page.startswith('/') or len(page) > 300:
            page = ''
        wishes = os.path.join(DATA_DIR, 'wishes.jsonl')
        if os.path.exists(wishes) and os.path.getsize(wishes) > MAX_WISHES_BYTES:
            respond(507, {'error': 'the wish box is full'})
        with open(wishes, 'a') as f:
            f.write(json.dumps({
                'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                'page': page,
                'message': message,
            }) + '\n')
        respond(200, {'ok': True})

    code = str(body.get('code') or '')
    if not CODE_RE.match(code) or len(code) > 60:
        respond(400, {'error': 'bad code'})

    rate_limit(ip, action)

    path = os.path.join(DATA_DIR, hashlib.sha256(code.encode()).hexdigest() + '.json')

    if action == 'fetch':
        try:
            with open(path) as f:
                respond(200, json.load(f))
        except OSError:
            respond(404, {'error': 'unknown code'})

    # create and save store the snapshot
    data = body.get('data')
    if not isinstance(data, (dict, list)):
        respond(400, {'error': 'data must be an object'})
    if action == 'create' and os.path.exists(path):
        respond(409, {'error': 'code taken'})
    if action == 'save' and not os.path.exists(path):
        respond(404, {'error': 'unknown code'})

    # keep the previous snapshot: one bad save is always undoable
    # (restore with: mv <hash>.json.prev <hash>.json)
    if action == 'save':
        try:
            with open(path) as f:
                write_atomic(path + '.prev', f.read())
        except OSError:
            pass

    write_atomic(path, json.dumps({
        'data': data,
        'updatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
    }))
    respond(200, {'ok': True})


if __name__ == '__main__':
    main()
