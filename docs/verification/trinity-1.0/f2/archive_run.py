"""Archive a completed run without changing timestamps in the source tree."""
from pathlib import Path
import sys
import tempfile
import zipfile


def archive(root):
    root = Path(root).resolve(strict=True)
    if not (root / 'status.json').is_file():
        raise ValueError('Expected an endurance run directory')
    target = root.parent / (root.name + '.zip')
    files = {path.relative_to(root.parent).as_posix(): path
             for path in sorted(root.rglob('*'))
             if path.is_file() and '.venv' not in path.relative_to(root).parts}
    with tempfile.TemporaryDirectory(dir=root.parent) as tmp:
        pending = Path(tmp) / target.name
        # Release files use epoch timestamps. ZIP dates start in 1980.
        with zipfile.ZipFile(pending, 'w', compression=zipfile.ZIP_DEFLATED,
                             strict_timestamps=False) as output:
            for name, path in files.items():
                output.write(path, name)
        with zipfile.ZipFile(pending) as check:
            if check.namelist() != list(files):
                raise ValueError('Archive inventory mismatch')
            for name, path in files.items():
                if check.read(name) != path.read_bytes():
                    raise ValueError('Archive content mismatch for ' + name)
        pending.replace(target)
    return target


if __name__ == '__main__':
    print(archive(sys.argv[1]))
