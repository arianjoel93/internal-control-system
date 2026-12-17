"""Build the public Mexico postal centroid lookup (GeoNames CC BY 4.0).
Run: python scripts/build_shipping_postal_locations.py [MX.zip]
"""
import io
import json
from pathlib import Path
import statistics
import sys
import urllib.request
import zipfile

source = 'https://download.geonames.org/export/zip/MX.zip'
raw = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(source, timeout=60).read()
rows = {}
with zipfile.ZipFile(io.BytesIO(raw)) as archive:
    for line in archive.read('MX.txt').decode('utf-8').splitlines():
        fields = line.split('\t')
        if len(fields) < 12:
            continue
        try:
            lat, lon = float(fields[9]), float(fields[10])
            accuracy = int(fields[11] or 0)
        except ValueError:
            continue
        if 14 <= lat <= 33 and -119 <= lon <= -86:
            rows.setdefault(fields[1], []).append((accuracy, lat, lon))
lookup = {}
for postal, points in rows.items():
    best = max(p[0] for p in points)
    points = [p for p in points if p[0] == best]
    lookup[postal] = [round(statistics.median(p[1] for p in points), 5), round(statistics.median(p[2] for p in points), 5)]
out = Path('public/data/shipping-mx-postal.json')
out.write_text(json.dumps(lookup, separators=(',', ':')), encoding='utf-8')
print(f'{len(lookup)} postal codes; {out.stat().st_size} bytes; origin 44190: {lookup.get("44190")}')
