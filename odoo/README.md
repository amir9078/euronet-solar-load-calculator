# Solar Calculator, Odoo app

`euronet_solar_calculator` is the calculator packaged as an Odoo app (written for Odoo 16, 17 and 18).

- Adds a **Solar Calculator** app to the Odoo home screen. It opens the calculator inside Odoo.
- Also serves the calculator at `/solar-calculator` on the Odoo address, without a login.
- The calculator files in `static/app` are a copy of the website. After changing the website, run
  `node scripts/build-odoo.mjs` from the project folder to refresh the copy, then upgrade the app in Odoo.

## Install

Custom apps need Odoo.sh or your own server. Odoo Online (the standard `*.odoo.com` plan) cannot install them.

- **Own server:** copy the `euronet_solar_calculator` folder into the addons folder, restart Odoo,
  turn on developer mode, Apps > Update Apps List, search "Solar Calculator", Install.
- **Odoo.sh:** add the `euronet_solar_calculator` folder to the Odoo.sh repository and push, then install it from Apps.
