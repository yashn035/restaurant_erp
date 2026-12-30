const { getMenuSuggestions } = require('../services/ml.service');
const mlService = require('../services/ml.service'); // Added this line to import mlService for getLocations

const recommendMenu = async (req, res) => {
    try {
        const { location } = req.body;
        console.log(`[ML Controller] Received recommendation request for: ${location}`);

        if (!location) {
            return res.status(400).json({ message: "Location is required" });
        }

        const result = getMenuSuggestions(location);

        if (!result || !result.suggestions) {
            return res.status(404).json({ message: "No data found for this location" });
        }

        res.json(result);

    } catch (error) {
        console.error("Recommendation Error:", error);
        res.status(500).json({ message: "Server Error", error: error.message });
    }
};

const getLocationsController = async (req, res) => {
    try {
        const locations = mlService.getLocations();
        res.json(locations);
    } catch (error) {
        res.status(500).json({ message: "Server Error", error: error.message });
    }
};

module.exports = { recommendMenu, getLocations: getLocationsController };
