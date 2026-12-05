"""Build a clean static website; no Python environment or personal files included."""
from pathlib import Path
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'dist'
ASSETS = ['index.html', 'style.css', 'app.mjs', 'music.mjs', 'gestures.mjs', 'hand-icons.mjs',   'transport.mjs', 'tracker.worker.mjs']


def build():
    manifest = json.loads((ROOT / 'web/samples/manifest.json').read_text())
    # Verify the same bundled recordings used by the browser before packaging.
    for bank in manifest['banks'].values():
        for note in bank.values():
            source = ROOT / 'web' / note['url'].lstrip('/')
            if hashlib.sha256(source.read_bytes()).hexdigest() != note['sha256']:
                raise ValueError(f'Sample integrity check failed: {source.name}')
    model = ROOT / 'models/hand_landmarker.task'
    if not model.is_file():
        raise FileNotFoundError('Download models/hand_landmarker.task using the README setup instructions first.')
    OUTPUT.mkdir(exist_ok=True)
    for name in ['references.mjs', 'songs.mjs']:
        (OUTPUT / name).unlink(missing_ok=True)
    for name in ASSETS:
        shutil.copy2(ROOT / 'web' / name, OUTPUT / name)
    shutil.copytree(ROOT / 'web/samples', OUTPUT / 'samples', dirs_exist_ok=True)
    (OUTPUT / 'models').mkdir(exist_ok=True)
    shutil.copy2(model, OUTPUT / 'models' / model.name)
    (OUTPUT / '_headers').write_text('/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(self), microphone=()\n', encoding='utf-8')
    print(f'Static release ready: {OUTPUT}')
    print('Publish the dist directory at the root of an HTTPS static site.')


if __name__ == '__main__':
    build()

