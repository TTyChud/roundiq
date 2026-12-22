import unittest
from datetime import datetime, timedelta

import pandas as pd

from .extract import LOCK, PLANT, START, examples, fields
from .opening import Opening
from .sites import plant_site
from .train_sites import legal_probabilities, prior_rates, with_history
from .train import FEATURES, baseline, split


def snapshot(number, defender, operator=False):
    items = [{'id': 'operator', 'quantity': 1}] if operator else []
    player = {'money': 5000, 'character': {'name': 'jett'}, 'inventory': {'items': items}}
    return {'map': {'name': 'split'}, 'segments': [{'sequenceNumber': number}], 'teams': [
        {'id': defender, 'side': 'defender', 'score': number - 1, 'money': 25000,
         'players': [dict(player, id=str(i)) for i in range(5)]},
        {'id': 'other', 'side': 'attacker', 'score': 0, 'money': 14000,
         'players': [{'id': 'p', 'money': 2800, 'character': {'name': 'raze'}}]},
    ]}


class PipelineTest(unittest.TestCase):
    def rows(self, events):
        key = (1, 'game')
        maps = {key: {'game_id': 'game', 'team1_score': '2', 'team2_score': '0', 'started_at': '2025-01-01'}}
        return list(examples({'series_id': '1', 'event': 'event'}, maps,
                             [(key, game['segments'][-1]['sequenceNumber'], kind, fields(kind, game, 'planter'))
                              for kind, game in events]))

    def test_prior_rates_exclude_current_and_previous_utc_day(self):
        rows = pd.DataFrame({'map': 'split', 'attacker': 'red', 'team': 'blue',
                             'started_at': ['2025-01-03', '2025-01-01', '2025-01-02'],
                             'site': ['B', 'A', 'B']})
        prior_rates(rows)
        self.assertEqual(rows.map_rate_A.tolist(), [2 / 3, 0.5, 0.5])
        self.assertAlmostEqual(rows.attack_rate_A.iloc[0], 9 / 13)
        self.assertEqual(rows.defense_rate_C.tolist(), [0, 0, 0])

    def test_cutoff_excludes_future_positions_and_already_planted_rounds(self):
        start = datetime(2025, 1, 1)
        game = snapshot(1, 'red')
        game['id'] = 'game'
        window = Opening(game, start)
        player = game['teams'][1]['players'][0]
        player['position'] = {'x': -2167, 'y': -6265}
        cast = {'type': 'player-used-ability', 'actor': {'id': 'p'}, 'seriesState': {'games': [game]}}
        window.observe(cast, start + timedelta(seconds=15))
        player['position'] = {'x': 6589, 'y': -6761}
        window.observe(cast, start + timedelta(seconds=15, milliseconds=1))
        self.assertEqual(window.features()['casts_B'], 1)
        self.assertEqual(window.features()['casts_A'], 0)
        self.assertEqual(window.features()['closest_B'], 0)
        window.observe({'type': PLANT}, start + timedelta(seconds=15))
        self.assertFalse(window.active)

    def test_plant_is_a_label_not_an_opening_route(self):
        plant = {'segments': [{'sequenceNumber': 2}], 'map': {'name': 'split'},
                 'teams': [{'players': [{'id': 'planter', 'position': {'x': -2400, 'y': -7000}}]}]}
        rows = self.rows([(START, snapshot(1, 'red')), (LOCK, snapshot(1, 'red')),
                          (START, snapshot(2, 'red')), (LOCK, snapshot(2, 'red')), (PLANT, plant)])
        self.assertEqual([r['site'] for r in rows], ['none', 'B'])
        plant['map']['name'] = 'haven'
        self.assertEqual(plant_site(plant, 'planter'), 'unknown')
        plant['teams'][0]['players'][0]['position']['y'] = -9000
        self.assertEqual(plant_site(plant, 'planter'), 'C')
        plant['map']['name'] = 'sunset'
        plant['teams'][0]['players'][0]['position'] = {'x': 1200, 'y': -4500}
        self.assertEqual(plant_site(plant, 'planter'), 'B')

    def test_history_skips_unresolved_and_never_crosses_attackers_or_maps(self):
        rounds = pd.DataFrame({'round': [1, 2, 3, 4, 13, 25, 1], 'game': [1] * 6 + [2],
                               'attacker': ['x', 'x', 'x', 'x', 'y', 'x', 'x'],
                               'site': ['A', 'none', 'unknown', 'C', 'B', 'A', 'A']})
        rows = with_history(rounds)
        self.assertEqual(rows.last_plant.tolist(), ['none', 'A', 'A', 'A', 'none', 'C', 'none'])
        self.assertEqual(rows.prior_A.tolist(), [0, 1, 1, 1, 0, 1, 0])
        self.assertEqual(rows.prior_C.tolist(), [0, 0, 0, 0, 0, 1, 0])

    def test_site_probabilities_respect_map_geometry(self):
        weights = pd.DataFrame([[2, 2, 6], [2, 2, 6]]).to_numpy()
        probabilities = legal_probabilities(weights, pd.Series(['split', 'lotus']))
        self.assertEqual(probabilities.tolist(), [[0.5, 0.5, 0.0], [0.2, 0.2, 0.6]])

    def test_lock_only_changes_label_and_later_history(self):
        def replay(label):
            lock = snapshot(1, 'red', label)
            lock['teams'][0]['money'] = 0
            return self.rows([(START, snapshot(1, 'red')), (LOCK, lock),
                              (START, snapshot(2, 'red')), (LOCK, snapshot(2, 'red'))])
        with_op, without = replay(True), replay(False)
        self.assertEqual([with_op[0][f] for f in FEATURES], [without[0][f] for f in FEATURES])
        self.assertEqual(with_op[0]['credits'], 25000)
        self.assertEqual([r['previous_operator'] for r in with_op], [-1, 1])
        self.assertEqual(without[1]['previous_operator'], 0)

    def test_restart_discards_stale_lock_and_side_switch_resets_history(self):
        events = [(START, snapshot(1, 'red')), (LOCK, snapshot(1, 'red', True)),
                  (START, snapshot(2, 'blue')), (LOCK, snapshot(2, 'blue', True))]
        self.assertEqual(self.rows(events)[1]['previous_operator'], -1)
        self.assertEqual(self.rows(events + [(START, snapshot(2, 'blue'))]), [])

    def test_holdout_labels_never_set_baseline(self):
        frame = pd.DataFrame({'started_at': ['2025-01-01', '2025-02-01', '2026-01-01'],
                              'series': [1, 2, 3], 'operator': [1, 0, 1], 'can_afford': [2, 1, 4],
                              'previous_operator': 0, 'previous_win': 0})
        self.assertEqual(baseline(*split(frame)).tolist(), [0.5])
        frame.loc[2, 'series'] = 2
        with self.assertRaisesRegex(ValueError, 'crosses'):
            split(frame)
