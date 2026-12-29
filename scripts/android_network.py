"""A local stand-in for Kestrel. Exercise Android fetch, compression and disconnects."""
from contextlib import contextmanager
import base64
import gzip
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import zlib


class CoachHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.headers.get("Authorization") != "Bearer android-fixture":
            self.send_error(400)
            return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/v1/responses":
            from io import BytesIO
            from PIL import Image
            assert self.headers["Prefer"] == "return=minimal"
            body = json.loads(gzip.decompress(data))
            if isinstance(body["input"], str):
                assert body["tools"][0]["name"] == "workout_history"
                self.server.lookups.append(len(data))
                self.send_error(503)
                return
            image = body["input"][0]["content"][0]
            assert image["type"] == "input_image" and image["detail"] == "high"
            jpeg = base64.b64decode(image["image_url"].split(",", 1)[1], validate=True)
            assert jpeg.startswith(b"\xff\xd8") and jpeg.endswith(b"\xff\xd9")
            with Image.open(BytesIO(jpeg)) as decoded:
                decoded.load()
                self.server.photo_sizes.append(decoded.size)
            self.server.photos.append(len(data))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"status":"completed","output":[{"type":"message","content":[{"text":"Gym photo"}]}]}')
            return
        assert self.path == "/v1/setlist/coach"
        base = self.headers.get("Setlist-Base")
        key = self.headers["Setlist-Turn"]
        if base:
            assert self.headers["Content-Encoding"] == "deflate"
            z = zlib.decompressobj(zdict=self.server.bases[base])
            raw = z.decompress(data) + z.flush()
            assert z.eof
        else:
            assert self.headers["Content-Encoding"] == "gzip"
            raw = gzip.decompress(data)
        assert "Power House" in json.loads(json.loads(raw)["input"][0]["content"])["trainingGuidance"]
        self.server.bases[key] = raw[-32768:]
        self.server.requests.append(dict(key=key, base=base, raw=raw, size=len(data)))
        n = len(self.server.requests)
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Connection", "close")
        self.end_headers()
        with gzip.GzipFile(fileobj=self.wfile, mode="wb") as stream:
            stream.write(b"\n")
            stream.flush()
            if n == 1:
                stream.write('"خذ وقتك"\n'.encode())
                stream.flush()
                self.server.finish.wait(25)
            if n == self.server.drop:
                # The connection ends with no terminal output. The phone must
                # recover using the same turn key without saving this preview.
                stream.write(b'"Partial"\n')
                return
            answer = "Two reps in reserve." if n == 1 else "Keep the last rep controlled."
            output = {"output": [{"type": "message", "content": [{"text": answer}]}]}
            stream.write(json.dumps(output).encode() + b"\n")


@contextmanager
def coach_server(adb, *, drop=2):
    with ThreadingHTTPServer(("127.0.0.1", 0), CoachHandler) as server:
        server.requests = []
        server.photos = []
        server.lookups = []
        server.photo_sizes = []
        server.bases = {}
        server.finish = threading.Event()
        server.drop = drop
        threading.Thread(target=server.serve_forever, daemon=True).start()
        device_port = "tcp:18576"
        adb("reverse", "--no-rebind", device_port, f"tcp:{server.server_port}")
        try:
            yield server
        finally:
            server.finish.set()
            server.shutdown()
            adb("reverse", "--remove", device_port)
