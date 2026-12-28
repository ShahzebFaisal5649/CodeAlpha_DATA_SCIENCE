# CodeAlpha_DATA_SCIENCE

# Data Science Project: Predictive Modeling and Analysis

This project involves analyzing multiple datasets using various machine learning techniques to achieve predictive modeling and analysis goals.

## Table of Contents

1. [Introduction](#introduction)
2. [Datasets Used](#datasets-used)
3. [Tasks and Techniques](#tasks-and-techniques)
4. [Project Structure](#project-structure)
5. [Setup and Dependencies](#setup-and-dependencies)
6. [Usage](#usage)
7. [Results and Visualizations](#results-and-visualizations)
8. [Conclusion](#conclusion)
9. [Future Improvements](#future-improvements)
10. [Author](#author)

## Introduction

In this project, we explore several machine learning tasks using Python and relevant libraries. We leverage datasets ranging from Titanic passenger data to stock prices and insurance charges. Each task involves preprocessing, modeling, and evaluating predictions using appropriate metrics.

## Datasets Used

- **Titanic Dataset**: Analyzed survival probabilities based on passenger features.
- **Stock Prices Dataset**: Predicted stock prices using LSTM neural networks.
- **Insurance Charges Dataset**: Estimated medical charges based on demographic data using linear regression.

## Tasks and Techniques

### Task 1: Titanic Dataset Analysis

- **Objective**: Predict survival on the Titanic based on passenger characteristics.
- **Techniques**:
  - Data preprocessing including missing value imputation and categorical variable encoding.
  - Exploratory Data Analysis (EDA) with visualizations using Altair and Matplotlib.
  - Implementation of Random Forest Classifier for survival prediction.
  - Evaluation of model performance using accuracy score and cross-tabulation.

### Task 2: Stock Prices Prediction with LSTM

- **Objective**: Forecast future stock prices using historical data.
- **Techniques**:
  - Time series data preprocessing and normalization.
  - LSTM model architecture setup using Keras.
  - Training and validation of the LSTM model.
  - Performance evaluation using Mean Squared Error (MSE) and visualization of predicted vs. actual stock prices.

### Task 3: Insurance Charges Prediction with Linear Regression

- **Objective**: Predict medical charges based on demographic factors.
- **Techniques**:
  - Linear regression modeling and interpretation.
  - Visualization of relationships using Altair and Matplotlib.
  - Model evaluation using R-squared score, coefficients, and MSE.
  - Predictions on new data and visualization of predicted charges.

## Project Structure

```
CODEALPHA_TASK_1.ipynb   Titanic survival (random forest)
CODEALPHA_TASK_2.ipynb   AAPL next-day forecast (LSTM)
CODEALPHA_TASK_3.ipynb   Insurance charges (linear regression)
data/                    titanic.csv and insurance.csv (public datasets)
web/                     web app: premium estimator, passenger explorer, 3D forest, forecast review (static, no build)
requirements.txt
```

`data/stock_prices.csv` (daily closes, one column per ticker) is not included; add it to run Task 2.

## Usage

```
pip install -r requirements.txt
jupyter notebook
python -m http.server -d web 8000
```

## Results

| Task | Model | Baseline |
|---|---|---|
| Titanic, held-out accuracy | 81.6% | 61.5% (predict that everyone died) |
| Insurance, held-out R2 | 0.872 | 0.124 (age only) |
| AAPL, RMSE on 15 test days (original run) | 5.19 | 1.57 (yesterday's price) |

The LSTM does not beat the naive forecast.

## Conclusion

This project demonstrated effective use of machine learning techniques across different domains, including classification, time series forecasting, and regression analysis. Each task provided insights into data preprocessing, model training, evaluation, and interpretation.

## Future Improvements

- Enhance model performance through hyperparameter tuning.
- Incorporate additional feature engineering techniques.
- Explore ensemble methods for improved predictive accuracy.

## Author

- [SHAHZEB FAISAL](https://github.com/ShahzebFaisal5649)

---
