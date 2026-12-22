"""Summarize spectator telemetry through 15 seconds after barrier drop."""

from collections import Counter
from datetime import timedelta
from math import dist

from .sites import ANCHORS, SITES

OPENING_FEATURES = ['attackers_alive'] + [
    f'{feature}_{site}' for site in SITES for feature in ('closest', 'mean', 'casts')
]


class Opening:
    def __init__(self, game, start):
        self.deadline = start + timedelta(seconds=15)
        self.game = game['id']
        self.number = game['segments'][-1]['sequenceNumber']
        self.anchors = ANCHORS[game['map']['name']]
        attackers = next(t for t in game['teams'] if t['side'] == 'attacker')
        self.players = {p['id'] for p in attackers['players']}
        self.positions = {}
        self.casts = Counter()
        self.active = True

    def observe(self, event, at):
        if at > self.deadline:
            return
        kind = event['type']
        if kind in ('player-completed-plantBomb', 'game-ended-round', 'team-won-round'):
            self.active = False
            return
        # Partial states omit unchanged players. Keep only positions already seen.
        for game in event['seriesState'].get('games', []):
            if game['id'] != self.game:
                continue
            for team in game.get('teams', []):
                for player in team.get('players', []):
                    pid = player['id']
                    if pid in self.players and player.get('position'):
                        p = player['position']
                        self.positions[pid] = (p['x'], p['y'])
        if kind == 'player-killed-player':
            victim = event['target']['id']
            self.players.discard(victim)
            self.positions.pop(victim, None)
        if kind == 'player-used-ability':
            position = self.positions.get(event['actor']['id'])
            if position:
                nearest = min(range(len(self.anchors)), key=lambda i: dist(position, self.anchors[i]))
                self.casts[nearest] += 1

    def features(self):
        values = {'opening_active': int(self.active), 'attackers_alive': len(self.players)}
        for i, site in enumerate(SITES):
            distances = [dist(p, self.anchors[i]) for p in self.positions.values()] if i < len(self.anchors) else []
            values[f'closest_{site}'] = min(distances, default=-1)
            values[f'mean_{site}'] = sum(distances) / len(distances) if distances else -1
            values[f'casts_{site}'] = self.casts[i]
        return values
