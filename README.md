# Return Ledger

[Open Return Ledger](https://coolcode.ca/returnledger/) to track purchases, return windows, refund check dates and warranties in your browser. By Jeffrey Dyer.

<!-- coolcode:guide -->
Open the example desk lamp, choose Edit entry and change Awaiting refund to Refund received. The pending amount drops from $74.50 to zero. Your first purchase starts a separate ledger. Back up before leaving or opt into browser storage.
<!-- /coolcode:guide -->

## Track a purchase

1. Choose **Add purchase**. Enter an item, a store and the purchase date. The default is the current date on your device. Add the actual cutoff from the seller, an HTTPS policy link, notes and an optional receipt photo.
2. Choose a status. An item can keep several dates, even when only one is active.

   | Status | Active calendar dates |
   | --- | --- |
   | Deciding | Return by and warranty end |
   | To send back | Return by |
   | Awaiting refund | Check refund |
   | Keeping | Warranty end |
   | Refund received or Closed | None |

3. Open a row to see its details and edit it. The first active date controls its position and urgency. A past date stays visible until you change the status or date. A date does not prove whether a return is possible or a refund is late. Check time-of-day cutoffs, shipping requirements and policies with the seller.
4. **Refunds pending** sums the balance entered for each item awaiting a refund, in Canadian cents. Enter the amount still owed if you received a partial credit. The purchase price is independent. Blank balances are counted separately. **Due within 7 days** covers today through seven calendar days ahead. **Past due** counts earlier active dates. Each item contributes only once to the date totals. All totals and exports cover the whole displayed ledger, independent of filters.

The starter items are fictional. Their dates move relative to your local date. You can edit or export them separately. Start empty, add your first purchase, or restore your own backup to leave the example.

## Back up and restore

- Your entries stay in memory by default. Closing or refreshing the tab loses them. **Back up** downloads a plain JSON file with the complete ledger, including notes, links, and any saved receipt copies. **Restore** checks its format and contents before asking whether to replace the ledger. Only restore backups you trust. Confirm you have a usable copy before clearing anything.
- After leaving the example, **Save in this browser** opts into persistent local storage at `coolcode:returnledger:records-v1`. **Stop saving** removes that stored copy and keeps your current tab open. **Clear my ledger** clears the active list and the associated local copy. Files you downloaded are independent.
- Records and backups are unencrypted. Anyone using the same browser profile and scripts on the shared coolcode.ca origin can potentially access stored entries. Keep sensitive details and payment information out. Site data can be cleared, especially in private browsing. Use one tab for edits. If a saved copy changes in another tab or the browser runs out of space, download your current backup before reloading.
- Local JSON backups support up to 1,000 entries and 24 MB. Browser storage quotas can be considerably smaller. Optional receipts are JPEG, PNG or WebP files up to 8 MB. The browser generates a JPEG copy with a maximum long edge of 1,500 pixels. Check legibility and keep your original.
- The ledger does no web lookups. Opening the seller link visits its destination. Sitewide CoolCode search and aggregate page counts are separate from purchase inputs. Avoid entering private details in the sitewide search.

## Calendar export

**Export deadlines (.ics)** creates an [iCalendar file](https://www.rfc-editor.org/rfc/rfc5545) containing one all-day event for each active date, including past dates. Events have stable IDs per item and date type, private classification, date and item name. They omit prices, stores, policy links, notes and receipts. Import only into a calendar you trust. Check that calendar’s visibility and set any notifications there. This static export does not update or remove previously imported events. Reimport behaviour varies by calendar.

To try a transfer, export the example, open [Calendar Repair](https://coolcode.ca/calendarrepair/) and choose the downloaded file. The three sample dates are the lamp refund check, the shoe return deadline and the headphone warranty end. The tools share no ledger data automatically.

## Expand or customize

Edit `web/config.mjs` to change the near-term window, image and backup limits, or starter data. Example dates are integer day offsets from today. To add another item inside the samples array, use a row such as

```js
{name:'Kettle', store:'Example Market', purchased:-5, price:'60.00', status:'decide', returns:9, warranty:360}
```

The browser derives counts, dates and totals from the records. Keep storage limits compatible with existing backups. The versioned schema, date handling and iCalendar writer live in `web/model.mjs`. The interface uses `web/app.mjs`, `web/index.html` and `web/style.css`.

## Test and publish

Use Python 3.12+ and Node 24+. No application dependencies, external data collection, API credentials, scheduled refresh, inactivity guard or watchdog probe are needed. The build runs offline.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install --with-deps chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/ for local preview. For an installed Chromium set `CHROMIUM_PATH` to the executable. The UI tests exercise a project subpath at desktop and phone widths using fictional entries and a temporary browser profile. Playwright is only used for testing.

Commit the tested sources and push to `main`. The Browser tool workflow checks the application and publishes the generated site using GitHub Pages (Actions source). Do not commit `dist/`. Verify the published app with `python3 tests/browser_smoke.py --live`. Follow the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md) to synchronize the hub guide, catalogue metadata, repository audit, static scheduling declaration, visitor registration and sitemap.

## Price checks

The optional price check belongs to Deciding and Keeping purchases. Enter a seller-specific review date, SKU, purchase channel and new price. Confirm the seller, item and channel before comparing prices on the same tax and quantity basis. The difference is the original amount minus the lower offer, in cents. It neither predicts eligibility nor changes the pending refund total. Store the offer source in Notes. Calendar export includes the review date and item name, excluding prices, notes and SKU. Earlier version 1 backups load with blank review fields.
