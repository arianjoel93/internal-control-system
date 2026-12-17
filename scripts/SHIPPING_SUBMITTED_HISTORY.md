# Submitted quotation history

Rate previews are session-only server-signed snapshots (six-hour validity), not quotation rows. The browser submits that token and a selected rate ID to Logistics. The Edge function validates signature, expiry and authenticated seller UUID; amounts and package contents come from the trusted snapshot, never an unsigned browser payload.

`submit_shipping_quote_snapshot` commits the quote, package rows, rates and preparation atomically, assigns the permanent folio, and handles repeated submissions without duplicating them. The RPC is available only to service_role. Existing persisted quotations remain supported for already-open/legacy submission flows. Internal Logistics recotizations keep their persistence because preparation records reference them.

`shipping_submitted_quote_history` reads the quote/preparation join: all submitted statuses, including DISPATCHED, stay in the history. It excludes unsent historical quotation rows without deleting them or changing completed shipments. Identity and permitted admin scope come from the verified Edge handler. Ordinary accounts receive their own seller UUID only; admins preserve the existing explicit All scope.

The frontend defaults to current calendar month in America/Mexico_City, with previous month and current calendar year presets. Periods filter the preparation submission date, not the date of dispatch. Information and Map share scope/search/period. The map loads all pages, uses yellow for not dispatched and green for DISPATCHED, displays missing-location counts and offers a shipment selector for overlapping destinations. Aggregate connections are approximate postal links, not road routes or live tracking. The existing new-quotation map still offers a separate road estimate.

The frontend must be published together with this workflow: old frontend builds do not transmit the signed draft token. Reload open sessions after publishing.

Migration: `scripts/sql/shipping-submitted-history.sql` (applied as shipping_submitted_quote_history).
Validation: rollback SQL verifies atomicity, duplicates, seller isolation, Mexico date boundaries and retention after dispatch; unit tests cover signature tampering/expiry and calendar presets; browser checks cover all pages, colors, overlapping destinations, modal sizing and signed submission at 320/390/1440 px.
