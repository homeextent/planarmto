# PlanarMTO Retail Price Sync Guide (`RETAIL-SYNC-R1`)

This runbook explains how the 2-tier Ontario retail pricing pipeline works, how administrators refresh prices weekly, how estimators use **`Sync Retail Prices`** inside PlanarMTO, and how to expand the catalogue as PlanarMTO grows beyond the original 114 retail-sync keys *(current `v2.21.0` Master Material Catalogue: `213` canonical variants — indices `0..197` preserved byte-for-byte: `114` core retail-sync keys + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile + `14` Site Deck Framing — plus `15` Site Shared Utility Trench Service Lines, zero `unmapped::`)*.

---

## 1. How the 2-Tier System Works

PlanarMTO stays a **100% offline-capable WordPress plugin** with zero embedded web scraping. Retail price collection is handled externally and bridged via PlanarMTO's canonical 9-column Material CSV contract:

1. **Local Retail Scraper (`planarmto-retail-takeoff`):** Scrapes current Ontario Home Depot Canada shelf prices for mapped SKUs and writes them into the Google Sheet (`Retail_SKU_Sync` tab).
2. **Published Google Sheet (`CSV_EXPORT` tab):** Formula-links positive shelf prices to PlanarMTO's 9-column `v2.16.1` schema (`Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date`), leaving unpriced/trade-quoted rows strictly blank (`""`, never `$0.00`).
3. **WordPress Admin & Allowlisted REST Proxy (`planar-mto.php`):**
   - Configured in **WordPress Admin → PlanarMTO → Retail Price Feed** (`wp_options` key `planarmto_retail_feed_url`).
   - Fetched server-side via `GET /wp-json/planarmto/v1/retail-feed` using `wp_safe_remote_get()` with strict HTTPS + `docs.google.com/spreadsheets/d/e/...output=csv` allowlisting (15 s timeout, 2 MB cap, HTML/header validation).
   - Only a boolean `retailFeedConfigured` flag is exposed to the browser — never the raw Google Sheets URL. Clearing the URL in WP Admin disables the Sync button cleanly.
4. **PlanarMTO Material Catalogue (`Sync Retail Prices`):** Fetches the CSV through the proxy and opens PlanarMTO's pre-apply **Diff Review** panel with **`[✓] Preserve my manual overrides`** enabled by default.

---

## 2. Weekly Admin Refresh (Manual)

Run either option from your `planarmto-retail-takeoff` checkout:

- **Option A — Companion Web UI:**
  Start the local companion app and open `http://localhost:3000`, then click **Refresh Prices** to update the Google Sheet's `Retail_SKU_Sync` tab (which automatically updates the published `CSV_EXPORT` feed).
- **Option B — One-Line CLI:**
  ```bash
  cd /media/jeremy/MEDIA/dev/repos/planarmto-retail-takeoff
  .venv/bin/python sync_takeoff_rates.py --source-mode gsheet --refresh-prices
  ```

---

## 3. Optional Weekly Automation on Ubuntu Linux

### Option A: `cron` (Mondays at 6:00 AM)
Run `crontab -e` and add:
```cron
0 6 * * 1 cd /media/jeremy/MEDIA/dev/repos/planarmto-retail-takeoff && .venv/bin/python sync_takeoff_rates.py --source-mode gsheet --refresh-prices >> /var/log/planarmto-retail-sync.log 2>&1
```
*(Or log to `~/planarmto-retail-sync.log` if running as a non-root user without write access to `/var/log`.)*

### Option B: User `systemd` Timer (Mondays at 6:00 AM)

Create `~/.config/systemd/user/planarmto-retail-sync.service`:
```ini
[Unit]
Description=PlanarMTO Weekly Retail Price Refresh
After=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/media/jeremy/MEDIA/dev/repos/planarmto-retail-takeoff
ExecStart=/media/jeremy/MEDIA/dev/repos/planarmto-retail-takeoff/.venv/bin/python sync_takeoff_rates.py --source-mode gsheet --refresh-prices
StandardOutput=append:%h/planarmto-retail-sync.log
StandardError=append:%h/planarmto-retail-sync.log
```

Create `~/.config/systemd/user/planarmto-retail-sync.timer`:
```ini
[Unit]
Description=Run PlanarMTO Weekly Retail Price Refresh every Monday at 06:00

[Timer]
OnCalendar=Mon *-*-* 06:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

Enable and verify:
```bash
systemctl --user daemon-reload
systemctl --user enable --now planarmto-retail-sync.timer
systemctl --user list-timers planarmto-retail-sync.timer
```

---

## 4. Estimator Usage Inside PlanarMTO

1. Switch to **Takeoff Report** mode and open **Material Catalogue & Optional Pricing**.
2. Click **`Sync Retail Prices`** (next to `Export CSV` / `Import CSV`).
3. Inspect the **Review Material CSV Import** panel:
   - **Summary badges** show exact counts for `Updated`, `New`, `Unchanged`, `Manual Overrides Protected`, `Skipped (Blank/Invalid)`, and `Unit Mismatch`.
   - **`[✓] Preserve my manual overrides`** is checked by default so any rate you typed by hand (`source: 'manual_override'`) is protected from being overwritten by the retail feed. Uncheck it only if you explicitly want retail feed prices to replace your manual overrides.
   - Blank cells from trade-quoted rows are always skipped and never coerced to `$0.00`.
4. Click **Apply N Reviewed Rates**.
5. Persist your choice:
   - Click **Save to Project** to update only the active project's pricing snapshot (existing saved projects remain isolated).
   - Click **Save to Master** if you also want your browser-local Master Material Catalogue updated for future projects.
6. **30-Day Freshness Badge:** PlanarMTO parses each row's `Updated Date` (`YYYY-MM-DD`) and flags any priced row older than 30 days as stale so you know when to click **`Sync Retail Prices`** again.

---

## 5. Expanding the Catalogue Later (114 → 120+ SKUs)

When future PlanarMTO releases add new pre-seeded material variants:

1. Export the updated baseline CSV from PlanarMTO (**Material Catalogue → Export CSV** on a blank project; exported as `catalog_planarmto_current.csv` per PR #85) and save it in `planarmto-retail-takeoff`.
2. Rebuild the migration workbook while preserving all existing locked SKUs, search queries, and conversion factors:
   ```bash
   cd /media/jeremy/MEDIA/dev/repos/planarmto-retail-takeoff
   .venv/bin/python scripts/build_catalog_workbook.py \
     --catalog catalog_planarmto_v2_17_0.csv \
     --existing-workbook PlanarMTO_v2.16.1_Retail_Sync.xlsx \
     --out PlanarMTO_v2.17.0_Retail_Sync.xlsx
   ```
3. Verify 0 missing/extra keys, 0 `Unit` mismatches, and 0 `$0.00` rate risks:
   ```bash
   .venv/bin/python sync_takeoff_rates.py \
     --source-mode xlsx \
     --workbook PlanarMTO_v2.17.0_Retail_Sync.xlsx \
     --export-only \
     --csv-out /tmp/catalogue_check.csv \
     --check-catalog catalog_planarmto_v2_17_0.csv
   ```
4. Upload the updated sheet to Google Sheets (if the published URL changes, paste the new `output=csv` URL into **WordPress Admin → PlanarMTO** and click **Save Retail Feed URL**).
