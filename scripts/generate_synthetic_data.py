import pandas as pd
import numpy as np
import json
from faker import Faker
from datetime import datetime, timedelta
import random

fake = Faker('en_IN')

np.random.seed(42)
random.seed(42)

def generate_synthetic_erp_data():
    print("Step 1: Generating Entities (Raw Ingredients & Menu)...")
    
    ingredient_names = [
        "Paneer", "Chicken (Boneless)", "Chicken (Bone-in)", "Mutton", "Fish (Basa)", 
        "Prawns", "Tomato Puree", "Onion", "Garlic", "Ginger", 
        "Basmati Rice", "Wheat Flour (Atta)", "Maida (Refined Flour)", "Butter", 
        "Heavy Cream", "Yogurt (Dahi)", "Cumin Seeds (Jeera)", "Coriander Powder", 
        "Turmeric Powder (Haldi)", "Garam Masala", "Red Chili Powder", "Salt", 
        "Refined Cooking Oil", "Mustard Oil", "Green Chilies", "Fresh Cilantro (Dhania)", 
        "Lentils (Black Urad)", "Lentils (Yellow Moong)", "Chickpeas (Chole)", 
        "Potato", "Cauliflower", "Spinach (Palak)", "Bell Peppers (Capsicum)", 
        "Button Mushrooms", "Mint Leaves (Pudina)", "Green Cardamom", 
        "Cloves", "Cinnamon Sticks", "Cashew Nuts", "Full Fat Milk"
    ]
    
    raw_ingredients = [
        {"ingredient_id": f"ING_{i:03d}", "ingredient_name": name}
        for i, name in enumerate(ingredient_names, 1)
    ]

    dish_names = [
        "Spicy Paneer Tikka", "Butter Chicken", "Chicken Tikka Masala", 
        "Palak Paneer", "Dal Makhani", "Chole Bhature", "Chicken Dum Biryani", 
        "Mutton Rogan Josh", "Garlic Naan", "Tandoori Roti", "Fish Curry", 
        "Prawn Ghee Roast", "Aloo Gobi", "Mushroom Matar", "Kadai Paneer", 
        "Mixed Raita", "Gulab Jamun", "Rasmalai"
    ]

    menu = []
    for i, dish in enumerate(dish_names, 1):
        num_ingredients = random.randint(6, 14)
        selected_ingredients = random.sample(raw_ingredients, num_ingredients)
        
        recipe = []
        for ing in selected_ingredients:
            recipe.append({
                "ingredient_id": ing["ingredient_id"],
                "quantity_required": round(random.uniform(0.005, 0.250), 3)
            })
            
        menu.append({
            "dish_id": f"DISH_{i:03d}",
            "dish_name": dish,
            "baseline_popularity": random.randint(15, 60),
            "recipe": recipe
        })

    with open('menu_data.json', 'w') as f:
        json.dump(menu, f, indent=4)
    print("-> Successfully saved 'menu_data.json'.")

    print("Step 2: Generating Time-Series Environment Data (200 Days)...")
    DAYS = 200
    end_date = datetime.today().date()
    start_date = end_date - timedelta(days=DAYS-1)
    
    date_range = [start_date + timedelta(days=i) for i in range(DAYS)]
    daily_environment = []

    for d in date_range:
        is_weekend = d.weekday() >= 4
        weather_impact_score = np.clip(np.random.normal(0.85, 0.2), 0.3, 1.0)
        day_of_year = d.timetuple().tm_yday
        seasonal_factor = 1.0 + 0.25 * np.sin(2 * np.pi * day_of_year / 365.0)
        
        daily_environment.append({
            "Date": d,
            "is_weekend": is_weekend,
            "weather_impact_score": round(weather_impact_score, 3),
            "Seasonal_Factor": round(seasonal_factor, 3)
        })

    print("Step 3: Simulating Order Volumes & Ingredient Depletion...")
    daily_ingredient_usage = []

    for day_env in daily_environment:
        d = day_env["Date"]
        is_wknd = day_env["is_weekend"]
        weather = day_env["weather_impact_score"]
        season = day_env["Seasonal_Factor"]
        
        usage_tracker = {ing["ingredient_id"]: 0.0 for ing in raw_ingredients}
        
        for dish in menu:
            baseline = dish["baseline_popularity"]
            wknd_mult = 1.6 if is_wknd else 1.0
            noise = np.random.normal(1.0, 0.1)
            
            daily_orders_float = baseline * wknd_mult * weather * season * noise
            daily_orders = max(0, int(round(daily_orders_float)))
            
            for item in dish["recipe"]:
                usage_tracker[item["ingredient_id"]] += item["quantity_required"] * daily_orders
                
        for ing_id, amount in usage_tracker.items():
            daily_ingredient_usage.append({
                "Date": d,
                "Ingredient_ID": ing_id,
                "Is_Weekend": is_wknd,
                "Weather_Impact": weather,
                "Seasonal_Factor": season,
                "Current_Day_Usage": round(amount, 3)
            })

    print("Step 4: Formatting Dataset for XGBoost Regression...")
    df = pd.DataFrame(daily_ingredient_usage)

    ing_map = {ing['ingredient_id']: ing['ingredient_name'] for ing in raw_ingredients}
    df['Ingredient_Name'] = df['Ingredient_ID'].map(ing_map)

    df.sort_values(by=['Ingredient_ID', 'Date'], inplace=True)
    df['Target_Next_Day_Usage'] = df.groupby('Ingredient_ID')['Current_Day_Usage'].shift(-1)

    df.dropna(subset=['Target_Next_Day_Usage'], inplace=True)

    df = df[[
        'Date', 'Ingredient_ID', 'Ingredient_Name', 
        'Is_Weekend', 'Weather_Impact', 'Seasonal_Factor', 
        'Current_Day_Usage', 'Target_Next_Day_Usage'
    ]]

    df['Target_Next_Day_Usage'] = df['Target_Next_Day_Usage'].round(3)

    # Note: modified output file name to match the ML script prompt
    df.to_csv('epicurean_inventory_data.csv', index=False)
    print("-> Successfully saved 'epicurean_inventory_data.csv'.")
    print("\nDataset ready for XGBoost pipeline! 🚀")

if __name__ == "__main__":
    generate_synthetic_erp_data()
