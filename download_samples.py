"""Download only the CC0 guitar notes used by Air Guitar's chord voicings."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent / 'web' / 'samples'
SOURCE = 'https://raw.githubusercontent.com/designerzen/Open-GeneralMIDI-SoundFont/main/OpenGM24'
NOTES = (40, 41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 61, 62, 64, 65, 66, 67)
INSTRUMENTS = {'steel': 'acoustic_guitar_steel-mp3', 'nylon': 'acoustic_guitar_nylon-mp3'}


def fetch(url):
    with urlopen(url, timeout=45) as response:
        return response.read()


def install():
    ROOT.mkdir(parents=True, exist_ok=True)
    manifest = {'license': 'CC0-1.0', 'banks': {}}
    jobs = []
    for bank, folder in INSTRUMENTS.items():
        directory = ROOT / bank
        directory.mkdir(exist_ok=True)
        metadata_bytes = fetch(f'{SOURCE}/{folder}/SOURCE.json')
        metadata = json.loads(metadata_bytes)
        if metadata.get('license') != 'CC0-1.0':
            raise ValueError('Unexpected sample license')
        (directory / 'SOURCE.json').write_bytes(metadata_bytes)
        (directory / 'LICENSE.txt').write_bytes(fetch(f'{SOURCE}/{folder}/LICENSE.txt'))
        entries = {sample['midi']: sample for sample in metadata['samples']}
        manifest['banks'][bank] = {}
        for midi in NOTES:
            sample = entries[midi]
            target = directory / f'{midi}.mp3'
            manifest['banks'][bank][str(midi)] = {
                'url': f'/samples/{bank}/{midi}.mp3', 'sha256': sample['sha256']}
            jobs.append((f'{SOURCE}/{folder}/{sample["file"]}', target, sample['sha256']))

    def download(job):
        url, target, expected = job
        data = target.read_bytes() if target.exists() else fetch(url)
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'Sample checksum mismatch: {target.name}')
        target.write_bytes(data)
        return len(data)

    with ThreadPoolExecutor(max_workers=6) as pool:
        sizes = list(pool.map(download, jobs))
    (ROOT / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    print(f'Installed and SHA-256 verified {len(sizes)} CC0 guitar samples ({sum(sizes)/1024/1024:.1f} MB).')


if __name__ == '__main__':
    install()
