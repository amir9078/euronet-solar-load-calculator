from odoo import http
from odoo.http import request


class SolarCalculator(http.Controller):

    # short public address for the calculator, for customers and for links
    @http.route('/solar-calculator', type='http', auth='public')
    def solar_calculator(self, **kw):
        return request.redirect('/euronet_solar_calculator/static/app/index.html')
