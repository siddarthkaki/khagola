#!/usr/bin/env python3
# Copyright 2026 Siddarth Kaki
# SPDX-License-Identifier: Apache-2.0
"""
खगोलः (khagolaḥ) — Jyotisha Siddhanta Planetarium Local Static Server (Zero Dependencies)
Supports HTTP Byte-Range requests (RFC 7233) so the browser-native NASA SPICE
DAF/SPK reader can stream only the needed Chebyshev pages from kernels/de432s.bsp,
mirroring GitHub Pages static hosting behavior.
"""

import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
RANGE_RE = re.compile(r"bytes=(\d+)-(\d*)")


class RangeStaticHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def send_head(self):
        range_hdr = self.headers.get("Range")
        if not range_hdr:
            return super().send_head()

        path = self.translate_path(self.path)
        if os.path.isdir(path) or not os.path.isfile(path):
            return super().send_head()

        m = RANGE_RE.match(range_hdr.strip())
        if not m:
            return super().send_head()

        file_size = os.path.getsize(path)
        start = int(m.group(1))
        end = int(m.group(2)) if m.group(2) else file_size - 1
        end = min(end, file_size - 1)

        if start >= file_size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{file_size}")
            self.end_headers()
            return None

        ctype = self.guess_type(path)
        length = end - start + 1
        f = open(path, "rb")
        f.seek(start)

        self.send_response(206)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.send_header("Content-Length", str(length))
        self.send_header("Last-Modified", self.date_time_string(os.fstat(f.fileno()).st_mtime))
        self.end_headers()
        self._range_remaining = length
        return f

    def copyfile(self, source, outputfile):
        remaining = getattr(self, "_range_remaining", None)
        if remaining is None:
            return super().copyfile(source, outputfile)
        self._range_remaining = None
        bufsize = 64 * 1024
        while remaining > 0:
            chunk = source.read(min(bufsize, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def log_message(self, format, *args):
        sys.stdout.write("[khagolaḥ] " + (format % args) + "\n")
        sys.stdout.flush()


def main():
    port = int(os.environ.get("PORT", "8090"))
    host = os.environ.get("HOST", "127.0.0.1")
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer((host, port), RangeStaticHandler)
    print(f"[khagolaḥ] Serving planetarium on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[khagolaḥ] Shutting down.")
        server.server_close()


if __name__ == "__main__":
    main()
