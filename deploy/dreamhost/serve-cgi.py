#!/usr/bin/env python3
"""Tiny local cgi runner for sync.py, used by the vite dev proxy.

    PASSIST_SYNC_DIR=/tmp/passist-sync python3 deploy/dreamhost/serve-cgi.py [port]

Invokes sync.py per request exactly like a web server's cgi handler
would, so development exercises the real production code path.
"""

import os
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sync.py')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8199


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('content-length') or 0))
        env = dict(
            os.environ,
            REQUEST_METHOD='POST',
            CONTENT_LENGTH=str(len(body)),
            REMOTE_ADDR=self.client_address[0],
        )
        out = subprocess.run([sys.executable, SCRIPT], input=body,
                             capture_output=True, env=env).stdout.decode()
        head, _, payload = out.partition('\r\n\r\n')
        status = 500
        for line in head.splitlines():
            if line.lower().startswith('status:'):
                status = int(line.split()[1])
        self.send_response(status)
        self.send_header('content-type', 'application/json')
        self.end_headers()
        self.wfile.write(payload.encode())

    def log_message(self, *args):
        pass


print('serving sync.py on http://127.0.0.1:%d' % PORT)
HTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
