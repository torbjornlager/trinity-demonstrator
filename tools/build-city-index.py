"""Build the local Trinity city index from a DB-IP City Lite CSV or CSV.gz."""
import argparse
import csv
import gzip
import os
from pathlib import Path
from socket import inet_pton, AF_INET, AF_INET6
from struct import Struct
from tempfile import NamedTemporaryFile

# Fixed-size range records followed by a deduplicated UTF-8 place table.
record = Struct('>17s17sIH')


def key(address):
    if ':' in address:
        return b'6' + inet_pton(AF_INET6, address)
    return b'4' + bytes(12) + inet_pton(AF_INET, address)


def build(source, target):
    places = {}
    data = bytearray()
    last = b''
    count = 0
    opener = gzip.open if source.suffix == '.gz' else open
    with NamedTemporaryFile(dir=target.parent, delete=False) as out:
        try:
            out.write(b'CITY' + bytes(4))
            with opener(source, 'rt', encoding='utf-8-sig', newline='') as stream:
                for first, end, _, country, _, city, _, _ in csv.reader(stream):
                    if not city or country == 'ZZ':
                        continue
                    lo, hi = key(first), key(end)
                    if lo <= last or hi < lo or lo[0] != hi[0]:
                        raise ValueError(f'Unsorted or overlapping range at {first}')
                    last = hi
                    place = (country + '\t' + city.replace('\t', ' ')).encode()
                    if place not in places:
                        places[place] = len(data)
                        data.extend(place)
                    out.write(record.pack(lo, hi, places[place], len(place)))
                    count += 1
            if not count:
                raise ValueError('No city records')
            out.write(data)
            out.seek(4)
            out.write(count.to_bytes(4, 'big'))
            out.close()
            os.replace(out.name, target)
        finally:
            Path(out.name).unlink(missing_ok=True)
    print(f'{count} ranges, {len(places)} places')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    build(args.source, args.target)
