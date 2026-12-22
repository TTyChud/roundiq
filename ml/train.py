"""Train the pre-buy defensive Operator forecast and score the next season."""

import json

from catboost import CatBoostClassifier
import numpy as np
import pandas as pd

from .extract import OUTPUT

CATEGORIES = ['team', 'map']
FEATURES = CATEGORIES + [
    'round', 'score', 'opponent_score', 'credits', 'opponent_credits',
    'max_credits', 'can_afford', 'jett', 'chamber', 'previous_operator', 'previous_win',
]


def split(rows):
    year = pd.to_datetime(rows.started_at, utc=True, format='ISO8601').dt.year
    train, test = rows[year == 2025], rows[year == 2026]
    if train.empty or test.empty or len(train) + len(test) != len(rows):
        raise ValueError('Expected 2025 and 2026 games only, with both seasons present')
    if train.series.isin(test.series).any():
        raise ValueError('A series crosses the holdout boundary')
    return train, test


def baseline(train, test):
    # Estimate a historical frequency for similar economy and carry-over scenarios.
    keys = ['can_afford', 'previous_operator', 'previous_win']
    counts = train.groupby(keys).operator.agg(['sum', 'count'])
    prior = train.operator.mean()
    rates = (counts['sum'] + 10 * prior) / (counts['count'] + 10)
    return rates.reindex(pd.MultiIndex.from_frame(test[keys]), fill_value=prior).to_numpy()


def metrics(actual, probability):
    p = np.clip(probability, 1e-15, 1 - 1e-15)
    return {
        'log_loss': float(-np.mean(actual * np.log(p) + (1 - actual) * np.log1p(-p))),
        'brier': float(np.mean((actual - probability) ** 2)),
    }


def coverage(rows):
    return {'series': rows.series.nunique(), 'maps': rows.game.nunique(),
            'rounds': len(rows), 'operator_rounds': int(rows.operator.sum())}


def main():
    rows = pd.read_csv(OUTPUT / 'rounds.csv', dtype={'team': str})
    train, test = split(rows)
    model = CatBoostClassifier(iterations=180, depth=5, learning_rate=0.05, random_seed=42,
                               cat_features=CATEGORIES, allow_writing_files=False, verbose=False)
    model.fit(train[FEATURES], train.operator)
    predicted = model.predict_proba(test[FEATURES])[:, 1]
    historical = baseline(train, test)
    report = {
        'train': coverage(train), 'holdout': coverage(test),
        'baseline': metrics(test.operator, historical),
        'catboost': metrics(test.operator, predicted),
    }
    model.save_model(str(OUTPUT / 'operator.cbm'))
    forecasts = test[['series', 'game', 'round', 'operator']].assign(baseline=historical, probability=predicted)
    forecasts.to_csv(OUTPUT / 'forecasts.csv', index=False)
    summary = json.dumps(report, indent=2)
    (OUTPUT / 'metrics.json').write_text(summary + '\n')
    print(summary)


if __name__ == '__main__':
    main()
