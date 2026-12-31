"""Download the AAPL closes used by CODEALPHA_TASK_2.ipynb into data/stock_prices.csv.

This is new data, not the file behind the first version of the task (that file is lost).
Source: Kaggle dataset "isaaclopgu/apple-stock-data-daily-updated", version 67, uploaded as CC0
and described by its uploader as collected from Yahoo Finance with yfinance. No account or key
is needed. Because the prices come from Yahoo, the file is not committed to this repository.

Run from the repository root:  python scripts/get_prices.py
"""
import csv
import hashlib
import io
import urllib.request
import zipfile
from pathlib import Path

DATASET, VERSION = "isaaclopgu/apple-stock-data-daily-updated", 67
URL = f"https://www.kaggle.com/api/v1/datasets/download/{DATASET}?datasetVersionNumber={VERSION}"
# The version was saved during 31 December 2025, so that day's row is unfinished and is left out.
FIRST, LAST = "2021-01-01", "2025-12-30"
SHA256 = "b9b1a90e58d69d9f1481bca886f4882ff98fd606e7ff0c86e63f3bff6ca6884d"


def main():
    with urllib.request.urlopen(URL, timeout=60) as response:
        archive = zipfile.ZipFile(io.BytesIO(response.read()))
    text = archive.read("Apple_historical_data.csv").decode("utf-8")
    rows = [(r["Date"][:10], f'{float(r["Close"]):.4f}') for r in csv.DictReader(io.StringIO(text))]
    rows = [r for r in rows if FIRST <= r[0] <= LAST]
    body = "Date,AAPL\n" + "".join(f"{d},{c}\n" for d, c in rows)
    path = Path(__file__).resolve().parents[1] / "data/stock_prices.csv"
    path.write_bytes(body.encode("ascii"))
    digest = hashlib.sha256(body.encode("ascii")).hexdigest()
    print(f"{len(rows)} closes, {rows[0][0]} to {rows[-1][0]}, sha256 {digest}")
    if digest != SHA256:
        print("Warning: this differs from the file the published figures were made with.")


if __name__ == "__main__":
    main()
