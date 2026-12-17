# Shipping quote map

The new quotation's Rates tab lazily loads `ShippingRouteMap` below Results and Packaging summary. It is a visual reference and does not change FedEx requests or pricing.

- Leaflet 1.9.4; OpenStreetMap standard tiles, visible attribution, normal browser caching, no prefetch/offline downloads.
- Mexico postal centroids: `public/data/shipping-mx-postal.json`, derived from GeoNames (CC BY 4.0). Regenerate with `python scripts/build_shipping_postal_locations.py`. See the adjacent attribution file.
- Coordinates represent postal areas, not verified customer or warehouse street locations. Missing coordinates show an unavailable state without invented points.
- Roads: FOSSGIS OSRM-compatible car endpoint. Only approximate postal coordinates are transmitted; names, orders, prices and addresses are kept in the page. The vehicle marks the route midpoint and is not live tracking.
- Requests are serialized with at least 1.1 seconds between starts per browser module; identical routes are deduplicated and React Query retains results. No polling. The public service is for modest interactive use and has no availability guarantee. Before substantially scaling, select a provider with suitable quotas or self-host OSRM.
- Configure `VITE_SHIPPING_ROUTING_URL` with an OSRM Route API base ending in `/route/v1/driving`; an empty value disables road routing. There are no API keys in this implementation.
- Failed/invalid routes display a dashed direct connection and explicitly label its straight-line distance. Routing failures do not block quoting.
- The hover/touch/keyboard popup displays the current quote reference, seller name, customer, packages, products, weights, best service, FedEx delivery estimate and quoted price. It does not pick or change the service submitted to Logistics.

Provider documentation:
https://leafletjs.com/reference-1.9.4.html
https://operations.osmfoundation.org/policies/tiles/
https://routing.openstreetmap.de/about.html
https://project-osrm.org/docs/v5.24.0/api/
https://download.geonames.org/export/zip/

Validation: `node --test --experimental-strip-types src/features/shipping/__tests__/shippingRouteMath.test.ts`; browser checks with synthetic records cover hover, touch, focus, responsive layouts, missing locations, routing and tile failure, plus the full quotation flow. A live request using only public postal-area coordinates verified road service availability and CORS on 2026-11-17.
