# EURONET Solar System Finder

Enter your load, or pick a home type, and get the best EURONET solar system **from what is in stock** in your country, with the inverter, batteries, panels and a fitting kit, ready to quote on WhatsApp or email.

Plain HTML, CSS and JavaScript. No build step, so it runs on GitHub Pages as it is.

## What it covers

| Goal | What it builds |
| --- | --- |
| Power backup with solar | Sized from the load the customer types in (watts, and monthly kWh if they have the bill) or from a home type and appliance list. Hybrid or off-grid inverter, battery bank on the inverter's voltage, panels. Without panels it can also use LF backup inverters |
| Cut my electricity bill | Grid-tied PV inverter (5 to 120 kW) and panels, no battery |
| No grid at all | Inverter, battery and enough panels for the whole day |
| Solar water pump | Existing AC motor (pump drive by HP, panels at 1.5 times the motor power), DC borewell pump by well depth, or DC surface pump by outlet size |
| Business, factory or project | From monthly kWh and highest load. Bill saving builds a grid-tied plant from a mix of PV inverters. Backup and off-grid compare paralleled RSZ or Pro or Edge hybrids, Ultra 30 kW with high-voltage packs, and 125 kW or 100 kW storage cabinets, with built-in or AC-coupled solar |

The catalogue (`js/catalog.js`) holds 52 inverters and storage cabinets (A, Shark, Onyx, RS, S, RSZ, Pro IP65, Edge, Ultra, LF, MF, PV, pump, C&I ESS), 30 batteries (lithium, gel Blue, Eco and FT, tubular, high-voltage packs), 6 panels, 11 charge controllers, 9 DC pumps and controllers, and 14 fitting kit parts. Inverters without their own solar charger (LF and MF) get panels through MPPT controllers, shown as the budget option. MF (modified sine) is only offered when nothing in the load has a compressor or pump. Parallel units follow the datasheets (RSZ up to 9, Pro 10 and 16 kW up to 6, Ultra up to 10, storage cabinets up to 10).

## How it picks

For the chosen country it builds every inverter, battery and panel combination the stock allows, keeps the ones that carry the running load and motor start, hold the backup energy on the right battery voltage and reach the solar goal, then scores them on fit, lithium life, stock depth and part count. The best one is shown first, with up to two alternatives (lead-acid battery version, outdoor IP65 version). If a part is short it says which other EURONET company holds it, and for short panels it offers a ready-now mix on a second solar input, a one-model swap, or shipping from another location. When stock forces a different answer it also shows our first choice, to order. If nothing in stock fits, it proposes items to order.

## Load entry

For the three home goals the customer types the load they want to run at one time, in watts. Monthly kWh from the bill is optional. "Pick my appliances" swaps those fields for a grid of appliance tiles: a tap adds one, the corner shows the count. The picked appliances list below the tiles lets the customer change the watts and the hours a day of each one. Both ways show running load, motor start and kWh a day live. The page is one column (three step cards, then the system); its layout is in `css/finder.css`, on top of the shared `css/style.css`.

## The sums

All figures sit in `ASSUMPTIONS` in `js/data.js`. `tests/engine.test.mjs` works two cases by hand.

- **Running load.** The typed watts, or for appliances the connected watts times the share that runs together.
- **Motor start.** With an AC, fridge or pump in a typed load, the biggest motor could be the whole load and starts at 2.5 times its running power, so the start adds 1.5 times the load, up to 3.3 kW (a 2 ton AC). For appliances it is the largest single start in the list.
- **Inverter.** Running load within 80% of the rating (95% at most, flagged as close to the limit) and the start within the published surge rating, or within the rating when no surge is published.
- **Daily use.** Monthly kWh divided by 30. Without a bill, 7 hours of a typed load, or each appliance's watts times duty times hours.
- **Backup energy.** Draw times hours. The draw is the average load, but a cut cannot use more than the whole day does, so a long cut is sized on the day's use spread over it.
- **Battery.** Backup energy, divided by 92% inverter efficiency, divided by usable depth (90% lithium, 50% lead-acid), plus 15% reserve. The bank is units times volts times amp-hours, on the inverter's own battery voltage, and must deliver the running power.
- **Backup time shown.** Usable energy times 92%, divided by the draw. When the draw is below the full load, the time with the full load on is shown beside it.
- **Solar.** Target share of daily use, divided by peak sun hours times a 75% performance ratio, gives the array watts. Yield is kWp times sun hours times 75%. With no grid the array is 20% bigger, and a system whose panels cannot make the whole day is ranked far down.

## Products shown first

`PREFERRED` at the bottom of `js/catalog.js` is the list of products EURONET wants shown first. It is edited in the code only, so customers never see or change it. Put the favourite at the top of each list. An entry is a product id (`rsz65`), a whole inverter series (`RSZ Series`) or a battery type (`lfp`, `gel`, `tubular`). Stock still decides what can be offered today, and a preferred product is never forced in when it cannot carry the load. Among the systems that do the job, the ones built on preferred products come first. `weight` sets how hard the preference pulls. Empty lists change nothing.

The first three lists apply to every country. A country's own list (`ae`, `sa`, `ng`), when it has entries, replaces the general one for that group in that country.

`prefer.html` is the picker for this list. It shows every inverter, battery and panel by category with the free stock in the UAE, KSA and Nigeria. Choose a country, press Show first on the products, put them in order and press Copy the list. It changes nothing by itself. Paste the copied block over `PREFERRED` in `js/catalog.js`, run the tests and push.

## Stock

`data/stock.json` is public and holds only free stock (on hand minus reserved) for catalogue items, capped at 50, per selling company. The UAE and every other country use EURONET UAE, Saudi Arabia uses EURONET KSA and Nigeria uses EURONET NIGERIA. No costs, prices or warehouse locations.

It refreshes by itself. The `Refresh stock from Odoo` workflow (`.github/workflows/stock.yml`) runs every 6 hours, and on demand from the Actions tab. It reads stock from Odoo over the API with `scripts/pull-odoo.mjs` (read-only), builds `data/stock.json`, runs the tests and publishes. It needs four repository secrets under Settings, Secrets and variables, Actions: `ODOO_URL`, `ODOO_DB`, `ODOO_USER` and `ODOO_API_KEY` (an Odoo API key for a user who can read Inventory in the three selling companies). If Odoo cannot be reached or returns nothing, the published stock is left as it is.

To refresh it by hand

1. Export products and stock quants for the solar categories from Odoo into `_data/odoo-stock.json` (git-ignored, never committed). The format is in `scripts/build-stock.mjs`.
2. Run `node scripts/build-stock.mjs`. It prints which catalogue items it found and which in-stock Odoo items are not in the catalogue yet (`--unmatched`).
3. Commit `data/stock.json` and push. GitHub Pages updates in about 30 seconds.

## Test

```
node tests/engine.test.mjs
node tests/show.mjs ae,sa,ng backup,off,grid,pump
```

The first runs about 730 checks across every country, goal, home type, typed-in load, backup length and pump size, plus the preferred-product ordering. The second prints what each case would be sold.

## Notes

- Figures come from the EURONET datasheets and product records. Solar input limits that are not published are estimated from charge current and flagged on screen.
- The LF 5500VA and PV 8 kW are left out because their datasheet figures are missing or unclear. DC pumps publish head and outlet only, so their panels are sized on the quote. The Nigeria all-in-one kits are not on the website, so they are not in the catalogue. PWM controllers are listed but not picked, because they waste most of a large panel.
- The page is `noindex` while it lives on github.io.
