# Baseline: predictions held to account

Three CodeAlpha data science tasks (Titanic survival, a stock price forecast and insurance charge regression) and a web app that lets you use the models and check them against the simplest thing each has to beat.

Live: https://baseline-models.vercel.app
Full documentation: [docs/Baseline-Documentation.pdf](docs/Baseline-Documentation.pdf)

![Home page](docs/screenshots/home.jpg)

## Results

| Task | Model | Simple rival | Verdict |
|---|---|---|---|
| Insurance charges, held-out R2 (268 rows) | 0.872 (95% range 0.810 to 0.919) | 0.124, age only | Clear win |
| Titanic, held-out accuracy (179 rows) | 81.6% (95% range 76.0% to 87.2%) | 77.7%, "women survive, men do not" | Narrow win, may be chance |
| AAPL next close, RMSE in dollars on 377 test days (new data) | 4.60 | 3.91, yesterday's price | Loses |

Notes on these figures:

* The forest's lead over the one-line rule is 3.9 points with a 95% range of -0.6 to +8.9, so this data does not show it is better. An earlier version compared it only with "everyone died" (61.5%), which flattered it.
* Ranges are from 4,000 bootstrap resamples of the held-out rows.
* **The price figures come from new data.** The price file behind the first version is lost, so the task was re-run on other data and the old figures were replaced. The two runs are not comparable.
* The LSTM's average miss is $3.56 against $2.64 for yesterday's price, and it was closer on 123 of the 377 days. It does beat the 3-day average, the 5-day average and "yesterday plus yesterday's move". This is one share, one training run and one set of settings.

## Price data

| | |
|---|---|
| Ticker | AAPL, daily close adjusted for splits and dividends |
| Range | 4 January 2021 to 30 December 2025 (1,254 trading days); test period 1 July 2024 to 30 December 2025 |
| Source | Kaggle dataset [isaaclopgu/apple-stock-data-daily-updated](https://www.kaggle.com/datasets/isaaclopgu/apple-stock-data-daily-updated), version 67, no account or key needed to download |
| Downloaded | 31 December 2026 |
| Terms | The uploader labels it CC0 (public domain) and states it was collected from Yahoo Finance with yfinance. Yahoo's own terms limit redistribution, so the raw file is not committed; `scripts/get_prices.py` downloads it |

`web/stock.json` and the saved notebook outputs hold the closes needed to show the forecast. The daily returns agree closely with two other public AAPL datasets for the days they share.

## What the app does

* **Premium estimator**: live estimate, what drives it, what would change it, saved scenarios, shareable link, printable report, and a 3D pin model of all 1,338 records.
* **Insurance records**: every row with the model's estimate and miss, filtered and exported.
* **Passengers**: all 891, each estimate split feature by feature, what-if form, most similar passengers.
* **The forest**: all 100 trees built from their real splits, with one passenger's route lit.
* **Evaluation lab**: decision threshold, confusion matrix, ROC, calibration, error by group, largest misses.
* **Batch scoring**: score a CSV in the browser, with rejected rows named by line number.
* **Forecast review**: the LSTM against four rules that need no neural network.

Everything runs in the browser. Saved scenarios and settings stay on the device; uploaded files are not sent anywhere. There are no accounts and no server.

## Layout

```
CODEALPHA_TASK_1.ipynb   Titanic survival (random forest)
CODEALPHA_TASK_2.ipynb   AAPL next-day forecast (LSTM)
CODEALPHA_TASK_3.ipynb   Insurance charges (linear regression)
data/                    titanic.csv and insurance.csv (public datasets)
scripts/build_data.py    rebuilds the model files and test fixtures
scripts/get_prices.py    downloads the AAPL closes for Task 2
web/                     the app (static, no build step)
tests/                   checks that the browser models match scikit-learn
```

## Run it

```
python -m http.server -d web 8000
```

Open http://localhost:8000. The page loads three.js 0.170.0 from jsDelivr.

## Reproduce and test

```
pip install -r requirements.txt
python scripts/build_data.py
npm test
```

`npm test` needs Node 20 or later and no packages. It checks the browser premium formula on all 268 held-out rows and the browser forest on all 891 passengers against scikit-learn's own predictions. To re-run Task 2, which also writes `web/stock.json` (TensorFlow needed):

```
python scripts/get_prices.py
jupyter nbconvert --to notebook --execute --inplace CODEALPHA_TASK_2.ipynb
```

The published run used Python 3.12, TensorFlow 2.22.1, Keras 3.16 and NumPy 2.4 (NumPy 2.6 does not work with that TensorFlow) with seed 42. Another machine or version can give slightly different figures.

## Deployment

Static site: `vercel.json` serves `web/`. No environment variables.

## Limits

Estimates are illustrations, not quotes or advice. The insurance data is a small US sample with no dates or plan details. The survival model describes one event in 1912. The forecast was tested on one share and one period, which is not enough to rank forecasters.

## Credits

Studio lighting, walnut veneer, desk lamp, magnifying glass and clipboard from [Poly Haven](https://polyhaven.com) (CC0). Schibsted Grotesk and Spline Sans Mono (SIL Open Font License). Datasets: the public Titanic passenger list, the "Medical Cost Personal" data and the AAPL price dataset above.

Author: [Shahzeb Faisal](https://github.com/ShahzebFaisal5649)
