{
    'name': 'Solar Calculator',
    'summary': 'Pick appliances, get the matching EURONET solar system',
    'description': 'The EURONET solar calculator as an Odoo app. Opens inside Odoo from its own menu, '
                   'and is also served at /solar-calculator.',
    'version': '18.0.1.0.0',
    'category': 'Sales',
    'author': 'EURONET',
    'website': 'https://www.euronetworld.com',
    'license': 'LGPL-3',
    'depends': ['web'],
    'data': ['views/menu.xml'],
    'assets': {
        'web.assets_backend': [
            'euronet_solar_calculator/static/src/solar_calculator_action.js',
        ],
    },
    'application': True,
    'installable': True,
}
