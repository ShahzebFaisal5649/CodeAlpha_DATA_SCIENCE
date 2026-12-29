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
| AAPL next close, RMSE on 15 days (recorded run) | 5.19 | 1.57, yesterday's price | Loses |

Notes on these figures:

* The forest's lead over the one-line rule is 3.9 points with a 95% range of -0.6 to +8.9, so this data does not show it is better. An earlier version compared it only with "everyone died" (61.5%), which flattered it.
* Ranges are from 4,000 bootstrap resamples of the held-out rows.
* The price figures are the recorded outputs of the original training run. That run fitted its scaler on the test prices too, and `data/stock_prices.csv` is not in the repository, so they cannot be re-run here.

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

`npm test` needs Node 20 or later and no packages. It checks the browser premium formula on all 268 held-out rows and the browser forest on all 891 passengers against scikit-learn's own predictions. Task 2 also needs TensorFlow and `data/stock_prices.csv` (daily closes, one column per ticker).

## Deployment

Static site: `vercel.json` serves `web/`. No environment variables.

## Limits

Estimates are illustrations, not quotes or advice. The insurance data is a small US sample with no dates or plan details. The survival model describes one event in 1912. Sixteen test days are too few to rank forecasters.

## Credits

Studio lighting, walnut veneer, desk lamp, magnifying glass and clipboard from [Poly Haven](https://polyhaven.com) (CC0). Schibsted Grotesk and Spline Sans Mono (SIL Open Font License). Datasets: the public Titanic passenger list and the "Medical Cost Personal" data.

Author: [Shahzeb Faisal](https://github.com/ShahzebFaisal5649)
