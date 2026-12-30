const fs = require('fs');
const path = require('path');

const normalize = (str) => str ? str.toLowerCase().trim().replace(/[^a-z0-9]/g, '') : '';

const dataPath = path.join(__dirname, '../data/regional_menu_data.json');
let menuData = [];
// Maps for quick lookup
let cityToState = {};
let stateToCities = {};
// Tracks how many cities in a state have a particular dish
// key: "state|lowercase_dish_name", value: count
let dishStateFrequency = {};

try {
    const rawData = fs.readFileSync(dataPath);
    const menuData1 = JSON.parse(rawData);

    // Load additional data if exists
    let menuData2 = [];
    try {
        const additionalPath = path.join(__dirname, '../data/additional_menu_data.json');
        if (fs.existsSync(additionalPath)) {
            const rawData2 = fs.readFileSync(additionalPath);
            menuData2 = JSON.parse(rawData2);
        }
    } catch (e) {
        console.warn("Could not load additional menu data:", e.message);
    }

    menuData = [...menuData1, ...menuData2];
    const uniqueCities = [...new Set(menuData.map(i => i.city))];

    // Data Patching: Fix missing states using City Map
    const cityFixMap = require('../data/city_fix');

    // Build maps

    // Build maps
    menuData.forEach(item => {
        // PATCH STATE IF MANUAL OR MISSING
        if (item.city && (!item.state || item.state === 'Manual')) {
            const fixedState = cityFixMap[item.city.trim()] || cityFixMap[item.city];
            if (fixedState) {
                item.state = fixedState;
            }
        }

        if (item.city && item.state) {
            cityToState[item.city.toLowerCase().trim()] = item.state;
            const stateKey = item.state;
            if (!stateToCities[stateKey]) stateToCities[stateKey] = new Set();
            stateToCities[stateKey].add(item.city.trim());

            // Count dish prevalence in state
            const freqKey = `${item.state}|${normalize(item.name)}`;
            dishStateFrequency[freqKey] = (dishStateFrequency[freqKey] || 0) + 1;
        }
    });

    console.log(`[ML Service] Successfully loaded dataset from: ${path.resolve(dataPath)}`);
    console.log(`[ML Service] Stats: ${menuData.length} dishes, ${Object.keys(cityToState).length} unique cities.`);
} catch (error) {
    console.error("[ML Service] CRITICAL ERROR loading dataset:", error.message);
    try {
        fs.writeFileSync(path.join(__dirname, '../server_error.log'), `Error: ${error.message}\nStack: ${error.stack}`);
    } catch (fsErr) {
        console.error("Failed to write error log:", fsErr);
    }
}



// Levenshtein Distance for Fuzzy Matching
const levenshtein = (a, b) => {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) == a.charAt(j - 1)) matrix[i][j] = matrix[i - 1][j - 1];
            else matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
        }
    }
    return matrix[b.length][a.length];
};

// Region Groups for "Surrounding States" Fallback
const regions = {
    "South": ["Telangana", "Andhra Pradesh", "Karnataka", "Tamil Nadu", "Kerala", "Puducherry"],
    "North": ["Punjab", "Haryana", "NCT of Delhi", "Uttar Pradesh", "Himachal Pradesh", "Jammu and Kashmir", "Ladakh", "Uttarakhand", "Chandigarh"],
    "West": ["Maharashtra", "Gujarat", "Goa", "Rajasthan", "Dadra and Nagar Haveli and Daman and Diu"],
    "East": ["West Bengal", "Odisha", "Bihar", "Jharkhand"],
    "Central": ["Madhya Pradesh", "Chhattisgarh"],
    "North East": ["Assam", "Meghalaya", "Manipur", "Mizoram", "Tripura", "Nagaland", "Arunachal Pradesh", "Sikkim"]
};

const getMenuSuggestions = (location) => {
    if (!menuData.length) return { message: "Dataset not loaded", suggestions: [] };

    const input = normalize(location);
    let targetCity = null;
    let targetState = null;
    let isFuzzy = false;
    let fallbackType = null; // 'state', 'region', 'national'

    // 0. CHECK IF INPUT IS A STATE DIRECTLY
    const allStates = Object.keys(stateToCities);
    let matchedState = allStates.find(s => normalize(s) === input);

    // Fuzzy match State
    if (!matchedState) {
        let bestDist = Infinity;
        let bestSt = null;
        for (const st of allStates) {
            const dist = levenshtein(input, normalize(st));
            if (dist <= 2 && dist < bestDist) { // Allow 2 typos
                bestDist = dist;
                bestSt = st;
            }
        }
        if (bestSt) {
            matchedState = bestSt;
            isFuzzy = true;
        }
    }

    if (matchedState) {
        targetState = matchedState;
        fallbackType = 'state';
    } else {
        // 1. TRY CITY MATCH (Exact & Fuzzy)
        const allCities = [...new Set(menuData.map(i => i.city))];

        // Exact
        targetCity = allCities.find(c => normalize(c) === input);

        // Fuzzy
        if (!targetCity) {
            let bestDist = Infinity;
            let bestCity = null;
            for (const c of allCities) {
                const dist = levenshtein(input, normalize(c));
                // Allow error proportional to length (e.g., "Darjeling" len 9 -> 2 errors ok)
                const allowed = c.length > 5 ? 2 : 1;
                if (dist <= allowed && dist < bestDist) {
                    bestDist = dist;
                    bestCity = c;
                }
            }
            if (bestCity) {
                targetCity = bestCity;
                isFuzzy = true;
            }
        }
    }

    let results = [];
    let detectedInfo = "";

    // STRATEGY A: CITY FOUND - STRICT AUTHENTICITY PRIORITY
    if (targetCity) {
        // GET ITEMS FOR THIS SPECIFIC CITY
        // Strictly filter by city to ensure authenticity
        results = menuData.filter(i => i.city && i.city.toLowerCase().trim() === targetCity.toLowerCase().trim());

        // Sort city items by popularity (most popular LOCAL items first)
        results.sort((a, b) => (b.popularity_score || 0) - (a.popularity_score || 0));

        if (results.length > 0) {
            detectedInfo = targetCity;
        }

        // Determine state for fallback context if needed
        targetState = cityToState[targetCity.toLowerCase().trim()];
    }

    // STRATEGY B: STATE FOUND (OR FALLBACK FOR CITY)
    if (results.length < 3 && targetState) {
        // If we have a city match but low results, we want to append state dishes.
        // If we have NO city match (pure state search), this block effectively fills 'results'.

        let stateDishes = menuData.filter(i => i.state === targetState && i.city !== targetCity);

        // Sort state dishes by PREVALENCE + POPULARITY (Most widespread & popular items first)
        stateDishes.sort((a, b) => {
            const freqA = dishStateFrequency[`${targetState}|${normalize(a.name)}`] || 0;
            const freqB = dishStateFrequency[`${targetState}|${normalize(b.name)}`] || 0;

            // Boost score: Popularity + (Frequency * 5)
            // Example: Score 90, Freq 10 => 140. Score 100, Freq 1 => 105.
            const scoreA = (a.popularity_score || 0) + (freqA * 5);
            const scoreB = (b.popularity_score || 0) + (freqB * 5);

            return scoreB - scoreA;
        });

        // If this was a direct state search (no city found initially), 
        // we basically just want the top popular items from the state.
        if (results.length === 0) {
            results = stateDishes;
            detectedInfo = targetState;
        } else if (results.length < 5) {
            // Fill up to 5 with state items, but append them AFTER local items
            results = [...results, ...stateDishes];
        }
    }


    // STRATEGY C: SURROUNDING STATES (REGION FALLBACK)
    if (results.length === 0 && targetState) {
        // If state found but no data (unlikely now), or if we need to fill valid data
        // Find region for this state
        let regionName = null;
        for (const [rName, states] of Object.entries(regions)) {
            if (states.includes(targetState)) {
                regionName = rName;
                break;
            }
        }

        if (regionName) {
            const neighborStates = regions[regionName].filter(s => s !== targetState);
            const neighborDishes = menuData.filter(i => neighborStates.includes(i.state));

            // Add neighbor dishes
            results = [...results, ...neighborDishes];
            fallbackType = 'region';
            detectedInfo = `${targetState} (showing nearby ${regionName} dishes)`;
        }
    }

    // STRATEGY D: ABSOLUTE FALLBACK (Pan-India Popular) OR EXPLICIT 'INDIA' SEARCH
    if (results.length === 0 || input === "india" || input === "national") {
        const majorCities = ["Delhi", "Mumbai", "Bangalore", "Hyderabad", "Kolkata", "Lucknow", "Chennai", "Amritsar"];
        // Get top 2 items from each major city to show variety
        results = [];
        for (const c of majorCities) {
            const cityItems = menuData.filter(i => i.city === c && i.popularity_score > 90).slice(0, 2);
            results.push(...cityItems);
        }

        fallbackType = (input === "india" || input === "national") ? 'explicit' : 'national';
        detectedInfo = "India (National Favorites)";
    }

    // Final Deduplication and Slicing
    const seen = new Set();
    const finalSelection = [];
    for (const item of results) {
        const k = item.name.toLowerCase().trim();
        if (!seen.has(k)) {
            seen.add(k);
            finalSelection.push(item);
        }
        if (finalSelection.length >= 15) break;
    }

    // DEBUG LOG
    console.log(`[ML Service] Suggestions for ${location}: ${finalSelection.length} items. Resolved City: ${targetCity}, Resolved State: ${targetState}`);


    return {
        location,
        detectedRegion: detectedInfo,
        isFallback: !!fallbackType && fallbackType !== 'explicit',
        confidence: isFuzzy ? 85 : (fallbackType === 'region' ? 70 : (fallbackType === 'national' ? 40 : (fallbackType === 'explicit' ? 100 : 98))),
        message: isFuzzy ? `Did you mean ${targetCity || targetState}?` : null,
        suggestions: finalSelection
    };
};

const stateSlugs = {
    "Andhra Pradesh": "andhra-pradesh",
    "Arunachal Pradesh": "arunachal-pradesh",
    "Assam": "assam",
    "Bihar": "bihar",
    "Chhattisgarh": "chhattisgarh",
    "Goa": "goa",
    "Gujarat": "gujarat",
    "Haryana": "haryana",
    "Himachal Pradesh": "himachal-pradesh",
    "Jharkhand": "jharkhand",
    "Karnataka": "karnataka",
    "Kerala": "kerala",
    "Madhya Pradesh": "madhya-pradesh",
    "Maharashtra": "maharashtra",
    "Manipur": "manipur",
    "Meghalaya": "meghalaya",
    "Mizoram": "mizoram",
    "Nagaland": "nagaland",
    "Odisha": "odisha",
    "Punjab": "punjab",
    "Rajasthan": "rajasthan",
    "Sikkim": "sikkim",
    "Tamil Nadu": "tamil-nadu",
    "Telangana": "telangana",
    "Tripura": "tripura",
    "Uttarakhand": "uttarakhand",
    "Uttar Pradesh": "uttar-pradesh",
    "West Bengal": "west-bengal",
    "Andaman and Nicobar Islands": "andaman-and-nicobar-islands",
    "Andaman & Nicobar Island": "andaman-and-nicobar-islands",
    "Chandigarh": "chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu": "dnh-and-dd",
    "Delhi": "delhi",
    "NCT of Delhi": "delhi",
    "Jammu and Kashmir": "jammu-and-kashmir",
    "Ladakh": "ladakh",
    "Lakshadweep": "lakshadweep",
    "Puducherry": "puducherry"
};

const getLocations = () => {
    const enrichedStates = {};

    for (const [state, cities] of Object.entries(stateToCities)) {
        // Get top 3 dishes for this state
        const stateItems = menuData.filter(i => i.state === state);
        stateItems.sort((a, b) => b.popularity_score - a.popularity_score);

        const topDishes = [];
        const seen = new Set();
        for (const item of stateItems) {
            if (!seen.has(item.name)) {
                seen.add(item.name);
                topDishes.push(item.name);
            }
            if (topDishes.length >= 3) break;
        }

        enrichedStates[state] = {
            cities: Array.from(cities),
            slug: stateSlugs[state] || state.toLowerCase().replace(/ /g, '-'),
            top_dishes: topDishes
        };
    }

    return {
        states: enrichedStates,
        cities: cityToState
    };
};

module.exports = { getMenuSuggestions, getLocations };
