"""Estimate P(site | plant) at round start and backtest against plant history."""

import json

from catboost import CatBoostClassifier
import numpy as np
import pandas as pd

from .extract import OUTPUT
from .opening import OPENING_FEATURES
from .sites import ANCHORS, SITES
from .train import split

CATEGORIES = ['attacker', 'team', 'map', 'last_plant', 'composition', 'defense_composition']
COUNTS = ['prior_A', 'prior_B', 'prior_C']
FEATURES = CATEGORIES + COUNTS + [
    'round', 'score', 'opponent_score', 'credits', 'opponent_credits',
    'previous_win', 'previous_operator', 'jett', 'chamber', 'attack_rifles',
] + [f'{group}_rate_{site}' for group in ('map', 'attack', 'defense') for site in SITES]


def prior_rates(rows):
    # Aggregate completed UTC days only. A full day of separation prevents a
    # late-night map still in progress at midnight contributing future plants.
    days = pd.to_datetime(rows.started_at, utc=True, format='ISO8601').dt.floor('D')
    hits = pd.get_dummies(rows.site, dtype=int).reindex(columns=SITES, fill_value=0)
    for name, columns in [('map', ['map']), ('attack', ['map', 'attacker']), ('defense', ['map', 'team'])]:
        keys = [rows[c] for c in columns]
        daily = hits.groupby([*keys, days]).sum()
        totals = daily.groupby(level=list(range(len(keys)))).cumsum()
        # As-of lookup per key, including days with no matches for that team.
        dates = rows[columns].assign(started_at=days - pd.Timedelta(days=2), order=np.arange(len(rows)))
        merged = pd.merge_asof(dates.sort_values('started_at'), totals.reset_index().sort_values('started_at'),
                               on='started_at', by=columns)
        counts = merged.sort_values('order')[list(SITES)].fillna(0).to_numpy()
        if name == 'map':
            rates = legal_probabilities(counts + 1, rows['map'])
            map_rates = rates
        else:
            rates = (counts + 12 * map_rates) / (counts.sum(axis=1, keepdims=True) + 12)
        rows[[f'{name}_rate_{site}' for site in SITES]] = rates


def with_history(rows):
    rows = rows.sort_values(['game', 'round']).copy()
    groups = [rows.game, rows.attacker]
    planted = rows.site.where(rows.site.isin(SITES))
    for site, column in zip(SITES, COUNTS):
        hit = planted.eq(site).fillna(False).astype(int)
        rows[column] = hit.groupby(groups).cumsum() - hit
    prior = planted.groupby(groups).shift()
    rows['last_plant'] = prior.groupby(groups).ffill().fillna('none')
    return rows


def legal_probabilities(weights, maps):
    # Two-site maps cannot have C, even when the global classifier gives it mass.
    probabilities = weights.astype(float, copy=True)
    probabilities[maps.map(lambda name: len(ANCHORS[name]) == 2).to_numpy(), 2] = 0
    probabilities /= probabilities.sum(axis=1, keepdims=True)
    return probabilities


def metrics(actual, probability):
    correct = probability[np.arange(len(actual)), actual]
    return {
        'log_loss': float(-np.log(correct).mean()),
        'brier': float(np.square(probability - np.eye(3)[actual]).sum(axis=1).mean()),
        'top_1': float((probability.argmax(axis=1) == actual).mean()),
    }


def coverage(rows):
    return {
        'series': rows.series.nunique(), 'maps': rows.game.nunique(), 'rounds': len(rows),
        'plants': int(rows.site.isin(SITES).sum()), 'unresolved': int((rows.site == 'unknown').sum()),
    }


def fit(labeled, test, features, filename):
    model = CatBoostClassifier(loss_function='MultiClass', iterations=120, depth=4, learning_rate=0.05,
                               random_seed=42, cat_features=CATEGORIES, allow_writing_files=False, verbose=False)
    model.fit(labeled[features], labeled.site)
    if tuple(model.classes_) != SITES:
        raise ValueError('Training requires examples from sites A, B and C')
    model.save_model(str(OUTPUT / filename))
    return legal_probabilities(model.predict_proba(test[features]), test['map'])


def main():
    rows = pd.read_csv(OUTPUT / 'rounds.csv', dtype={'team': str, 'attacker': str})
    rows = with_history(rows)
    prior_rates(rows)
    train, test = split(rows)
    labeled = train[train.site.isin(SITES)]
    prediction = fit(labeled, test, FEATURES, 'site.cbm')
    active = test.opening_active.eq(1).to_numpy()
    opening = np.full_like(prediction, np.nan)
    opening[active] = fit(labeled[labeled.opening_active == 1], test[active],
                          FEATURES + OPENING_FEATURES, 'site_15s.cbm')
    history = legal_probabilities(test[COUNTS].to_numpy() + 1, test['map'])
    counts = pd.crosstab(labeled['map'], labeled.site)
    map_counts = counts.reindex(index=test['map'], columns=SITES, fill_value=0)
    map_prior = legal_probabilities(map_counts.to_numpy() + 1, test['map'])
    valid = test.site.isin(SITES).to_numpy()
    actual = pd.Categorical(test.site, categories=SITES).codes
    eligible = active & valid
    report = {
        'train': coverage(train), 'holdout': coverage(test),
        'history': metrics(actual[valid], history[valid]), 'map_prior': metrics(actual[valid], map_prior[valid]),
        'catboost': metrics(actual[valid], prediction[valid]),
        'opening': {
            'eligible_plants': int(eligible.sum()),
            'pre_buy': metrics(actual[eligible], prediction[eligible]),
            'at_15s': metrics(actual[eligible], opening[eligible]),
        },
    }
    forecasts = test[['series', 'game', 'round', 'map', 'attacker', 'site']].copy()
    forecasts[['p_A', 'p_B', 'p_C']] = prediction
    forecasts[['history_A', 'history_B', 'history_C']] = history
    forecasts[['p15_A', 'p15_B', 'p15_C']] = opening
    forecasts.to_csv(OUTPUT / 'site_forecasts.csv', index=False)
    summary = json.dumps(report, indent=2)
    (OUTPUT / 'site_metrics.json').write_text(summary + '\n')
    print(summary)


if __name__ == '__main__':
    main()
