"""Serve only the browser app and hand model on this computer."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import re

ROOT = Path(__file__).resolve().parent


class AppHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        route = urlsplit(path).path
        if route == '/models/hand_landmarker.task':
            return str(ROOT / 'models' / 'hand_landmarker.task')
        if route == '/samples/manifest.json' or re.fullmatch(
                r'/samples/(steel|nylon)/(\d{2}\.mp3|LICENSE\.txt|SOURCE\.json)', route):
            return str(ROOT / 'web' / route.lstrip('/'))
        routes = {'/': 'index.html', '/index.html': 'index.html',
                  '/style.css': 'style.css', '/app.mjs': 'app.mjs',
                  '/music.mjs': 'music.mjs', '/gestures.mjs': 'gestures.mjs',
                  '/references.mjs': 'references.mjs', '/hand-icons.mjs': 'hand-icons.mjs', '/songs.mjs': 'songs.mjs',
                  '/audio-quality.html': 'audio-quality.html', '/transport.mjs': 'transport.mjs', '/tracker.worker.mjs': 'tracker.worker.mjs'}
        return str(ROOT / 'web' / routes.get(route, '__not_found__'))

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), AppHandler)
    print(f'Air Guitar Studio: http://localhost:{args.port}', flush=True)
    print('Keep this terminal open. Press Ctrl+C to stop.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
