"""Rebuild web/insurance.json, web/titanic.json and tests/fixtures.json from data/.

Every figure the site shows for the two tabular models comes from this script.
Run from the repository root:  python scripts/build_data.py
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import accuracy_score, confusion_matrix, mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ["Pclass", "Sex", "Age", "SibSp", "Parch", "Fare", "Embarked"]
SEED, BOOT = 42, 4000


def interval(values):
    return [round(float(v), 4) for v in np.percentile(values, [2.5, 97.5])]


def design(df, kind):
    X = pd.DataFrame(index=df.index)
    X["age"] = df["age"]
    if kind == "age":
        return X
    X["bmi"] = df["bmi"]
    X["children"] = df["children"]
    X["male"] = (df["sex"] == "male").astype(int)
    smoker = (df["smoker"] == "yes").astype(int)
    X["smoker"] = smoker
    for region in ["northwest", "southeast", "southwest"]:
        X[region] = (df["region"] == region).astype(int)
    if kind == "interaction":
        X["smoker_obese"] = smoker * (df["bmi"] >= 30).astype(int)
    return X


def insurance():
    data = pd.read_csv(ROOT / "data/insurance.csv")
    train, test = train_test_split(data, test_size=0.2, random_state=SEED)
    y = test["charges"].to_numpy()
    rng = np.random.default_rng(SEED)
    draws = rng.integers(0, len(y), (BOOT, len(y)))
    results, preds, best = {}, {}, None
    for kind, label in [("age", "Age only"), ("all", "All columns"), ("interaction", "All columns + smoker x BMI 30+")]:
        model = LinearRegression().fit(design(train, kind), train["charges"])
        p = model.predict(design(test, kind))
        cv = cross_val_score(LinearRegression(), design(train, kind), train["charges"], cv=KFold(5, shuffle=True, random_state=SEED), scoring="r2")
        results[kind] = {
            "label": label,
            "r2": float(r2_score(y, p)),
            "rmse": float(np.sqrt(mean_squared_error(y, p))),
            "mae": float(mean_absolute_error(y, p)),
            "cv_r2": float(cv.mean()), "cv_r2_std": float(cv.std()),
            "r2_ci": interval([r2_score(y[i], p[i]) for i in draws]),
            "mae_ci": interval(np.abs(y - p)[draws].mean(axis=1)),
        }
        preds[kind], best = p, model
    mean = np.full_like(y, train["charges"].mean())
    out = {
        "n": len(data), "n_train": len(train), "n_test": len(test), "results": results,
        "mean_baseline": {"r2": float(r2_score(y, mean)), "mae": float(mean_absolute_error(y, mean))},
        "intercept": float(best.intercept_), "coef": dict(zip(design(train, "interaction").columns, map(float, best.coef_))),
        "points": [[int(r.age), float(r.bmi), round(float(r.charges), 2), int(r.smoker == "yes"), r.sex, int(r.children), r.region] for r in data.itertuples()],
        "test_index": sorted(int(i) for i in test.index),
    }
    fixtures = [{"row": data.loc[i, ["age", "sex", "bmi", "children", "smoker", "region"]].to_dict(), "pred": float(p)}
                for i, p in zip(test.index, preds["interaction"])]
    return out, fixtures


def encode(df):
    out = df[FEATURES].copy()
    out["Sex"] = out["Sex"].map({"male": 0, "female": 1})
    out["Embarked"] = out["Embarked"].map({"S": 0, "C": 1, "Q": 2})
    return out


def titanic():
    raw = pd.read_csv(ROOT / "data/titanic.csv")
    X, y = encode(raw), raw["Survived"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=SEED, stratify=y)
    model = make_pipeline(SimpleImputer(strategy="median"),
                          RandomForestClassifier(n_estimators=100, max_depth=6, min_samples_leaf=3, random_state=SEED))
    cv = cross_val_score(model, X_train, y_train, cv=StratifiedKFold(5, shuffle=True, random_state=SEED))
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    rf = model[-1]
    # Thresholds are kept at full precision so the browser walks exactly the same branches.
    trees = [[t.tree_.feature.tolist(), t.tree_.threshold.tolist(), t.tree_.children_left.tolist(),
              t.tree_.children_right.tolist(), [round(float(v[0][1] / v[0].sum()), 5) for v in t.tree_.value]]
             for t in rf.estimators_]
    truth = y_test.to_numpy()
    # A one-line rule that needs no model: women survive, men do not.
    rule = X_test["Sex"].to_numpy()
    rng = np.random.default_rng(SEED)
    draws = rng.integers(0, len(truth), (BOOT, len(truth)))
    right, rule_right = (pred == truth).astype(float), (rule == truth).astype(float)
    rates = lambda col: [{"group": str(k), "rate": round(float(v), 4), "n": int((raw[col] == k).sum())}
                         for k, v in raw.groupby(col)["Survived"].mean().items()]
    out = {
        "n": len(raw), "n_train": len(X_train), "n_test": len(X_test),
        "features": FEATURES, "medians": model[0].statistics_.tolist(),
        "baseline": float(max(truth.mean(), 1 - truth.mean())),
        "rule_accuracy": float(accuracy_score(truth, rule)),
        "cv_mean": float(cv.mean()), "cv_std": float(cv.std()),
        "test_accuracy": float(accuracy_score(truth, pred)),
        "accuracy_ci": interval(right[draws].mean(axis=1)),
        "gain_over_rule_ci": interval((right - rule_right)[draws].mean(axis=1)),
        "confusion": confusion_matrix(truth, pred).tolist(),
        "importance": dict(zip(FEATURES, [round(float(v), 4) for v in rf.feature_importances_])),
        "by_sex": rates("Sex"), "by_class": rates("Pclass"),
        "test_index": sorted(int(i) for i in X_test.index),
        "trees": trees,
    }
    fixtures = [float(v) for v in model.predict_proba(X)[:, 1]]
    return out, fixtures


if __name__ == "__main__":
    ins, ins_fix = insurance()
    tit, tit_fix = titanic()
    write = lambda path, obj: (ROOT / path).write_text(json.dumps(obj, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    write("web/insurance.json", ins)
    write("web/titanic.json", tit)
    (ROOT / "tests").mkdir(exist_ok=True)
    write("tests/fixtures.json", {"insurance": ins_fix, "titanic": tit_fix})
    for kind, r in ins["results"].items():
        print(f"insurance {kind:12s} R2={r['r2']:.3f} CI={r['r2_ci']} MAE={r['mae']:.0f} CV={r['cv_r2']:.3f}+/-{r['cv_r2_std']:.3f}")
    print(f"titanic test={tit['test_accuracy']:.4f} CI={tit['accuracy_ci']} baseline={tit['baseline']:.4f} "
          f"women-rule={tit['rule_accuracy']:.4f} gain CI={tit['gain_over_rule_ci']} cv={tit['cv_mean']:.4f}+/-{tit['cv_std']:.4f}")
    print(tit["confusion"])
