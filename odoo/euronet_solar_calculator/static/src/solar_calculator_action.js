/** @odoo-module **/

import { registry } from "@web/core/registry";
import { Component, xml } from "@odoo/owl";

// Shows the calculator page inside the Odoo screen
class SolarCalculatorAction extends Component {}
SolarCalculatorAction.template = xml`
    <div class="o_action" style="height: 100%; width: 100%;">
        <iframe src="/euronet_solar_calculator/static/app/index.html" title="Solar Calculator"
                style="width: 100%; height: 100%; border: 0; display: block;"/>
    </div>`;

registry.category("actions").add("euronet_solar_calculator.app", SolarCalculatorAction);
