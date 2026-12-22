"""Plant labels from the planter's position at spike placement."""

from math import dist

# Site callouts in world centimetres, ordered A/B[/C], rounded to 1 cm.
# https://valorant-api.com/v1/maps (callouts where regionName == 'Site')
ANCHORS = {
    'abyss': ((4300, -200), (-4425, -1175)),
    'ascent': ((6154, -6626), (-2344, -7549)),
    'bind': ((10748, 2664), (11108, -4831)),
    'breeze': ((4825, 6325), (6450, -5650)),
    'corrode': ((3458, -1825), (-2717, -1175)),
    'fracture': ((8126, 3374), (8178, -5942)),
    'haven': ((6309, -9226), (1885, -9231), (-2378, -9011)),
    'icebox': ((-6400, 3200), (1725, 2575)),
    'lotus': ((7736, 5557), (6368, 668), (6677, -4266)),
    'pearl': ((6614, 5570), (5800, -2850)),
    'split': ((6589, -6761), (-2167, -6265)),
    'summit': ((7675, 11600), (8550, 1375)),
    'sunset': ((1000, 3200), (-600, -5850)),
}
SITES = ('A', 'B', 'C')


def plant_site(game, player_id):
    position = next((p.get('position') for t in game['teams'] for p in t['players']
                     if p['id'] == player_id), None)
    if position:
        # Keep circles disjoint even on Corrode (62 m apart) and Haven (43 m).
        anchors = ANCHORS[game['map']['name']]
        radius = 3000 if len(anchors) == 2 else 2000
        for site, anchor in zip(SITES, anchors):
            if dist((position['x'], position['y']), anchor) <= radius:
                return site
    return 'unknown'
