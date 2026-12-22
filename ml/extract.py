"""Extract pre-buy Operator and plant-site examples from North American GRID feeds."""

import csv
import io
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime
from pathlib import Path

import orjson
import zstandard

from .opening import OPENING_FEATURES, Opening
from .sites import plant_site

DATA = Path(os.environ.get('STL_DATA_DIR', '../stl-hackathon-2026-grid-starter'))
OUTPUT = Path('../roundiq-ml')
LEAGUES = ('VCT Americas - ', 'Game Changers NA - ')
START = 'game-started-round'
LOCK = 'round-ended-freezetime'
PLANT = 'player-completed-plantBomb'
OPENING = 'opening'


def index():
    with (DATA / 'val/series.csv').open(newline='') as f:
        series = {s['series_id']: s for s in csv.DictReader(f) if s['event'].startswith(LEAGUES)}
    games = defaultdict(dict)
    with (DATA / 'meta/games.csv').open(newline='') as f:
        for game in csv.DictReader(f):
            sid = game['series_id']
            if game['title'] != 'val' or sid not in series:
                continue
            if game['session_valid'] == 'True' and game['finished'] == 'True':
                games[sid][int(game['session']), game['game_id']] = game
    for sid, maps in games.items():
        yield series[sid], maps


def snapshots(path):
    session = 0
    opening = None
    with path.open('rb') as raw, zstandard.ZstdDecompressor().stream_reader(raw) as stream:
        for line in io.BufferedReader(stream, buffer_size=1024 * 1024):
            if (opening is None and b'game-started-round' not in line and b'round-ended-freezetime' not in line
                    and b'grid-started-feed' not in line and b'player-completed-plantBomb' not in line):
                continue
            envelope = orjson.loads(line)
            at = datetime.fromisoformat(envelope['occurredAt'])
            for event in envelope['events']:
                kind = event['type']
                if opening and (at > opening.deadline or kind in (START, LOCK, 'grid-started-feed')):
                    yield (session, opening.game), opening.number, OPENING, opening.features()
                    opening = None
                if kind == 'grid-started-feed':
                    session += 1
                elif kind in (START, LOCK, PLANT) and event['includesFullState']:
                    game = event['seriesState']['games'][-1]
                    number = game['segments'][-1]['sequenceNumber']
                    yield (session, game['id']), number, kind, fields(kind, game, event['actor']['id'])
                    if kind == LOCK:
                        opening = Opening(game, at)
                if opening:
                    opening.observe(event, at)


def features(game):
    teams = {t['side']: t for t in game['teams']}
    defense, attack = teams['defender'], teams['attacker']
    players = defense['players']
    agents = {p['character']['name'] for p in players}
    return {
        'team': defense['id'], 'attacker': attack['id'], 'map': game['map']['name'],
        'composition': '/'.join(sorted(p['character']['name'] for p in attack['players'])),
        'defense_composition': '/'.join(sorted(agents)),
        'attack_rifles': sum(p['money'] >= 2900 for p in attack['players']),
        'round': game['segments'][-1]['sequenceNumber'],
        'score': defense['score'], 'opponent_score': attack['score'],
        'credits': defense['money'], 'opponent_credits': attack['money'],
        'max_credits': max(p['money'] for p in players),
        'can_afford': sum(p['money'] >= 4700 for p in players),
        'jett': int('jett' in agents), 'chamber': int('chamber' in agents),
    }


def fields(kind, game, actor):
    if kind == START:
        return {**features(game), 'site': 'none'}
    if kind == PLANT:
        return {'site': plant_site(game, actor)}
    defense = next(t for t in game['teams'] if t['side'] == 'defender')
    if len(defense['players']) != 5:
        return {}
    held = any(item['id'] == 'operator' and item['quantity'] > 0
               for player in defense['players'] for item in player['inventory']['items'])
    return {'lock_team': defense['id'], 'operator': int(held)}


def examples(series, maps, events):
    # Replayed starts discard both labels from the abandoned attempt.
    rounds = defaultdict(dict)
    for key, number, kind, values in events:
        if key not in maps:
            continue
        if kind == START:
            rounds[key][number] = values
        elif number in rounds[key]:
            rounds[key][number].update(values)

    for key, meta in maps.items():
        expected = int(meta['team1_score']) + int(meta['team2_score'])
        rows = rounds[key]
        if len(rows) != expected or any(i not in rows or rows[i].get('lock_team') != rows[i]['team']
                                        for i in range(1, expected + 1)):
            print(f"Skipping incomplete map {meta['game_id']} in {series['series_id']}", flush=True)
            continue
        for number in range(1, expected + 1):
            row, prior = rows[number], rows.get(number - 1)
            del row['lock_team']
            if 'opening_active' not in row:
                row['opening_active'] = 0
                row.update(dict.fromkeys(OPENING_FEATURES))
            same_side = prior is not None and prior['team'] == row['team']
            yield {
                'series': series['series_id'], 'event': series['event'],
                'game': meta['game_id'], 'started_at': meta['started_at'], **row,
                'previous_operator': prior['operator'] if same_side else -1,
                'previous_win': int(row['score'] > prior['score']) if same_side else -1,
            }


def extract(job):
    series, maps = job
    return list(examples(series, maps, snapshots(DATA / series['file'])))


def main():
    OUTPUT.mkdir(exist_ok=True)
    jobs = list(index())
    path = OUTPUT / 'rounds.csv'
    temporary = path.with_suffix('.tmp')
    writer = None
    count = 0
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as pool, temporary.open('w', newline='') as f:
        for i, rows in enumerate(pool.map(extract, jobs), 1):
            if rows and writer is None:
                writer = csv.DictWriter(f, fieldnames=rows[0].keys())
                writer.writeheader()
            if rows:
                writer.writerows(rows)
                count += len(rows)
            if i % 25 == 0:
                print(f'{i}/{len(jobs)} series processed', flush=True)
    if not count:
        raise ValueError('No complete rounds in GRID inputs')
    temporary.replace(path)
    print(f'{count} rounds from {len(jobs)} eligible series → {path}')


if __name__ == '__main__':
    main()
