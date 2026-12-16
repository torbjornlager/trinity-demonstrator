"""Run python3 tools/build_studio_help.py after editing either Studio guide.
Pandoc produces local help fragments for native and static deployments.
"""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/vendor/studio/help'
PAGES = [('STUDIO_GUIDE', 'guide'), ('STUDIO_EXAMPLES', 'examples')]


def build():
    OUT.mkdir(exist_ok=True)
    for source, basename in PAGES:
        md = (ROOT / 'docs' / (source + '.md')).read_text()
        md = md.replace('](STUDIO_EXAMPLES.md)', '](examples.html)').replace('](../examples/', '](../../../examples/')
        body = subprocess.run(['pandoc', '--id-prefix=help-', '--no-highlight', '-f', 'gfm', '-t', 'html5'],
                              input=md, capture_output=True, check=True, text=True).stdout
        (OUT / (basename + '.html')).write_text(
            f'<!-- Generated from docs/{source}.md by tools/build_studio_help.py -->\n' + body)


if __name__ == '__main__':
    build()
