import os
import pandas as pd
import numpy as np
import joblib
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.metrics import mean_squared_error, r2_score
from xgboost import XGBRegressor

def train_demand_model():
    print("🚀 Initializing Epicurean XGBoost Training Pipeline...\n")
    
    # ---------------------------------------------------------
    # 1. Data Loading & Preprocessing
    # ---------------------------------------------------------
    data_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'epicurean_inventory_data.csv')
    
    try:
        print(f"Loading historic inventory data from '{data_path}'...")
        df = pd.read_csv(data_path)
    except FileNotFoundError:
        print(f"❌ Error: '{data_path}' not found. Please ensure the synthetic data generation script has been run.")
        return
    except Exception as e:
        print(f"❌ Error loading data: {e}")
        return

    if 'Date' in df.columns:
        df = df.drop(columns=['Date'])

    target_col = 'Target_Next_Day_Usage'
    if target_col not in df.columns:
        print(f"❌ Error: Target column '{target_col}' is missing from the dataset.")
        return

    X = df.drop(columns=[target_col])
    y = df[target_col]

    categorical_features = ['Ingredient_Name', 'Ingredient_ID'] # Also processing ID if it exists
    
    features_to_encode = [col for col in categorical_features if col in X.columns]

    preprocessor = ColumnTransformer(
        transformers=[
            ('cat', OneHotEncoder(handle_unknown='ignore', sparse_output=False), features_to_encode)
        ], 
        remainder='passthrough'
    )

    print("Data loaded and preprocessor configured successfully.\n")

    # ---------------------------------------------------------
    # 2. Train-Test Split (80/20)
    # ---------------------------------------------------------
    print("Splitting dataset into 80% Training and 20% Testing sets...")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42
    )
    print(f"Training samples: {len(X_train)} | Testing samples: {len(X_test)}\n")

    # ---------------------------------------------------------
    # 3. Model Pipeline Definition & Training
    # ---------------------------------------------------------
    pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('model', XGBRegressor(
            n_estimators=100,
            learning_rate=0.1,
            random_state=42,
            objective='reg:squarederror'
        ))
    ])

    print("Training XGBoost Regressor against historical target distributions. Please wait...")
    try:
        pipeline.fit(X_train, y_train)
    except Exception as e:
        print(f"❌ Error during model training: {e}")
        return
        
    print("✅ Model training complete.\n")

    # ---------------------------------------------------------
    # 4. Evaluation Module
    # ---------------------------------------------------------
    print("Evaluating Model Performance on unseen testing vectors...")
    predictions = pipeline.predict(X_test)
    
    mse = mean_squared_error(y_test, predictions)
    rmse = np.sqrt(mse)
    r2 = r2_score(y_test, predictions)
    accuracy_pct = max(0, r2 * 100) # Convert R2 to a readable accuracy percentage
    
    print("-" * 45)
    print("📊 MODEL EVALUATION METRICS")
    print("-" * 45)
    print(f"Accuracy (R² Score):            {r2:.4f} ({accuracy_pct:.2f}%)")
    print(f"Mean Squared Error (MSE):       {mse:.4f}")
    print(f"Root Mean Squared Error (RMSE): {rmse:.4f}")
    print("-" * 45 + "\n")

    # ---------------------------------------------------------
    # 5. Serialization Integration
    # ---------------------------------------------------------
    model_dir = "models"
    os.makedirs(model_dir, exist_ok=True)
    
    model_filepath = os.path.join(model_dir, "demand_model.joblib")
    
    try:
        print(f"Serializing complete inference pipeline to '{model_filepath}'...")
        joblib.dump(pipeline, model_filepath) 
        print(f"✅ Pipeline successfully locked and saved to '{model_filepath}'!")
    except Exception as e:
        print(f"❌ Error serializing model: {e}")

if __name__ == "__main__":
    train_demand_model()
