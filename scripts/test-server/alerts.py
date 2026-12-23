"""A pretend healthchecks.io: two checks exist. Like the real one, it answers 200 to an address that doesn't."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = b"OK" if self.path in ("/ping/site", "/ping/backup") else b"OK (not found)"
        print("PING", self.path, flush=True)
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


ThreadingHTTPServer(("", 80), Handler).serve_forever()
