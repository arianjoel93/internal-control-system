# Shipping map postal data

`shipping-mx-postal.json` is derived from GeoNames Mexico postal data:
https://download.geonames.org/export/zip/MX.zip

License: Creative Commons Attribution 4.0 https://creativecommons.org/licenses/by/4.0/
Attribution: GeoNames https://www.geonames.org/

Generated 2026-11-17 with `python scripts/build_shipping_postal_locations.py`.
For each postal code the median coordinates of rows with the highest available accuracy are retained.
These are approximate postal locations, not verified street addresses. No customer data is included.
