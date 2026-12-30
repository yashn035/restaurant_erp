
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import IndiaMap from '../components/map/IndiaMap';
import { createMenuItem, getLocations, getMenuRecommendations } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Maximize, Minimize } from 'lucide-react';
import MenuModal from '../components/menu/MenuModal';

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@ef25ebc/geojson/states';

const MenuRecommendations = () => {
    // --- Utils ---
    const { showToast } = useToast();

    // --- View State ---
    const [viewMode, setViewMode] = useState('map'); // 'map' | 'state' | 'city'

    // --- Location Data ---
    const [availableLocations, setAvailableLocations] = useState({ states: {}, cities: {} });
    const [selectedState, setSelectedState] = useState(null);
    const [selectedCity, setSelectedCity] = useState(null);

    // --- Map State ---
    const [currentGeoUrl, setCurrentGeoUrl] = useState('/india_states.json');
    const [mapCenter, setMapCenter] = useState([80, 22]);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // --- Hover Card ---
    const [hoveredState, setHoveredState] = useState(null);
    const hoverTimerRef = useRef(null);
    const [hoveredDistrict, setHoveredDistrict] = useState(null);

    // --- Menu Data ---
    const [popularStateItems, setPopularStateItems] = useState([]);
    const [menuItems, setMenuItems] = useState([]);
    const [loading, setLoading] = useState(false);

    // --- Add to Menu State ---
    const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
    const [itemToAdd, setItemToAdd] = useState(null);

    /* ── Fetch locations on mount ── */
    useEffect(() => {
        getLocations()
            .then(res => setAvailableLocations(res.data))
            .catch(err => {
                console.error('Failed to load locations', err);
                showToast('Failed to load map regions', 'error');
            });
    }, []);

    /* ── Hover handler with debounce so the card doesn't flicker ── */
    const handleMapHover = (stateName) => {
        clearTimeout(hoverTimerRef.current);
        if (viewMode !== 'map') return;

        if (stateName && availableLocations.states[stateName]) {
            setHoveredState(stateName);
        } else {
            // small delay before hiding so card stays if pointer moves slightly off border
            hoverTimerRef.current = setTimeout(() => setHoveredState(null), 120);
        }
    };

    /* ── State click → go to state view ── */
    const handleStateClick = (stateName, centroid) => {
        if (!availableLocations.states[stateName]) {
            console.warn('No data for state:', stateName);
            return;
        }
        const stateData = availableLocations.states[stateName];
        setSelectedState(stateName);
        setHoveredState(null);
        if (centroid) setMapCenter(centroid);

        const slug = stateData.slug;
        if (slug) {
            setCurrentGeoUrl(`${CDN_BASE}/${slug}.geojson`);
        }

        // Fetch popular items for this state
        fetchStateItems(stateName);

        // Switch view AFTER setting everything
        setViewMode('state');
    };

    /* ── District/city click → go to city view ── */
    const handleCityClick = async (city) => {
        setSelectedCity(city);
        setViewMode('city');
        setLoading(true);
        try {
            const res = await getMenuRecommendations(city);
            setMenuItems(res.data.suggestions || []);
        } catch (e) {
            console.error(e);
            showToast('Failed to load recommendations', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchStateItems = async (state) => {
        setLoading(true);
        try {
            const res = await getMenuRecommendations(state);
            setPopularStateItems(res.data.suggestions || []);
        } catch (e) {
            console.error(e);
            showToast('Failed to load popular items', 'error');
        } finally {
            setLoading(false);
        }
    };

    /* ── Add to Menu Logic ── */
    const handleAddToMenu = (item) => {
        setItemToAdd(item);
        setIsMenuModalOpen(true);
    };

    const handleSaveMenuItem = async (itemData) => {
        try {
            await createMenuItem(itemData);
            showToast('Added to menu successfully! 🎉', 'success');
            setIsMenuModalOpen(false);
            setItemToAdd(null);
        } catch (err) {
            console.error(err);
            showToast('Failed to add item', 'error');
        }
    };

    /* ── Back button ── */
    const handleBack = () => {
        if (viewMode === 'city') {
            setViewMode('state');
            setSelectedCity(null);
        } else if (viewMode === 'state') {
            setViewMode('map');
            setSelectedState(null);
            setCurrentGeoUrl('/india_states.json');
            setMapCenter([80, 22]);
        }
    };

    /* ── Helpers ── */
    const stateData = selectedState ? availableLocations.states[selectedState] : null;
    const hoverData = hoveredState ? availableLocations.states[hoveredState] : null;

    /* ───────────── RENDER ───────────── */
    return (
        <div className="min-h-screen bg-slate-950 text-slate-200">

            {/* HEADER */}
            <header className="px-8 py-6 flex items-center justify-between border-b border-slate-800">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">
                        🗺️ Explore Regional Flavors
                    </h1>
                    <p className="text-slate-400 mt-1">
                        {viewMode === 'map' && 'Hover over a state to preview, click to explore'}
                        {viewMode === 'state' && `Showing cuisines of ${selectedState}`}
                        {viewMode === 'city' && `Menu in ${selectedCity}`}
                    </p>
                </div>
                {viewMode !== 'map' && (
                    <button
                        onClick={handleBack}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-200 font-medium transition-colors"
                    >
                        ← Back to {viewMode === 'city' ? selectedState : 'Map'}
                    </button>
                )}
            </header>

            {/* MAIN CONTENT */}
            <main className="px-8 py-6">
                <AnimatePresence mode="wait">

                    {/* ── MAP VIEW ── */}
                    {viewMode === 'map' && (
                        <motion.div
                            key="map-view"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            className={`flex flex-col lg:flex-row gap-6 items-start ${isFullscreen ? 'fixed inset-0 z-50 bg-slate-950 p-4 md:p-8' : ''}`}
                        >
                            {/* Map */}
                            <div className={`relative w-full ${isFullscreen ? 'flex-1 h-full flex flex-col items-center justify-center' : 'flex-1 h-[400px] lg:h-[680px]'}`}>
                                <button
                                    onClick={() => setIsFullscreen(!isFullscreen)}
                                    className="absolute top-0 right-0 z-10 p-2 bg-slate-800 text-slate-300 rounded-lg shadow-lg border border-slate-700 hover:bg-slate-700 hover:text-white transition-colors"
                                    title="Toggle Fullscreen"
                                >
                                    {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
                                </button>
                                <div className="w-full h-full">
                                    <IndiaMap
                                        onStateClick={handleStateClick}
                                        availableStates={Object.keys(availableLocations.states)}
                                        onHover={handleMapHover}
                                        geoUrl={currentGeoUrl}
                                        viewMode="india"
                                        mapCenter={mapCenter}
                                    />
                                </div>
                            </div>

                            {/* Hover Info Panel */}
                            <div className="w-full lg:w-72 shrink-0">
                                <AnimatePresence mode="wait">
                                    {hoverData ? (
                                        <motion.div
                                            key={hoveredState}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            transition={{ duration: 0.2 }}
                                            className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl"
                                        >
                                            <h3 className="text-xl font-bold text-white mb-1">{hoveredState}</h3>
                                            <p className="text-slate-400 text-xs mb-4 uppercase tracking-wider">Famous for</p>
                                            <div className="space-y-2 mb-5">
                                                {hoverData.top_dishes.map((dish, i) => (
                                                    <div key={`dish-${i}-${dish}`} className="flex items-center gap-3 bg-slate-800 rounded-lg px-3 py-2.5">
                                                        <span className="text-xl">{['🥇', '🥈', '🥉'][i]}</span>
                                                        <span className="text-slate-200 font-medium text-sm">{dish}</span>
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="text-center text-xs text-orange-400 font-semibold uppercase tracking-widest border-t border-slate-800 pt-3">
                                                Click to explore districts →
                                            </div>
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key="placeholder"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 text-center"
                                        >
                                            <div className="text-5xl mb-3 opacity-40">🍽️</div>
                                            <p className="text-slate-500 text-sm">Hover over any state to preview its iconic dishes</p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </motion.div>
                    )}

                    {/* ── STATE VIEW ── */}
                    {viewMode === 'state' && selectedState && (
                        <motion.div
                            key="state-view"
                            initial={{ opacity: 0, x: 30 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -30 }}
                            transition={{ duration: 0.25 }}
                            className="grid grid-cols-1 lg:grid-cols-2 gap-8"
                        >
                            {/* State map */}
                            <div className="h-[600px] relative">
                                <IndiaMap
                                    onStateClick={handleCityClick}
                                    availableStates={stateData?.cities || []}
                                    onHover={(name) => setHoveredDistrict(name || null)}
                                    geoUrl={currentGeoUrl}
                                    viewMode="state"
                                    mapCenter={mapCenter}
                                />
                                {/* State + District label overlay */}
                                <div className="absolute top-3 left-3 bg-slate-900/90 backdrop-blur px-3 py-2 rounded-lg border border-slate-700 pointer-events-none shadow-lg">
                                    <p className="text-white font-bold">{selectedState}</p>
                                    <AnimatePresence mode="wait">
                                        {hoveredDistrict ? (
                                            <motion.p key={hoveredDistrict} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-orange-400 text-sm font-semibold mt-0.5">{hoveredDistrict}</motion.p>
                                        ) : (
                                            <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-slate-400 text-xs mt-0.5">Click a district to see menu</motion.p>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </div>

                            {/* Popular items */}
                            <div>
                                <h2 className="text-2xl font-bold text-white mb-5 flex items-center gap-2">
                                    🔥 Popular in {selectedState}
                                </h2>
                                {loading ? (
                                    <div className="grid grid-cols-1 gap-4">
                                        {[1, 2, 3, 4].map(i => (
                                            <div key={i} className="h-24 bg-slate-800 rounded-xl animate-pulse" />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-4 max-h-[520px] overflow-y-auto pr-1">
                                        {popularStateItems.map((item, idx) => (
                                            <div key={item.id || `popular-${idx}-${item.name}`} className="bg-slate-900 border border-slate-800 rounded-xl p-4 hover:border-orange-800 transition-colors">
                                                <div className="flex justify-between items-start mb-1">
                                                    <h3 className="font-bold text-slate-100">{item.name}</h3>
                                                    <span className={`text-xs px-2 py-0.5 rounded font-bold ${item.type === 'Veg' ? 'bg-green-900/40 text-green-400' : 'bg-red-900/40 text-red-400'}`}>
                                                        {item.type}
                                                    </span>
                                                </div>
                                                <p className="text-slate-400 text-xs mb-2 line-clamp-1">{item.description}</p>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-white font-semibold">₹{item.estimated_price}</span>
                                                    <span className="text-xs text-slate-500">{item.city}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* ── CITY VIEW ── */}
                    {viewMode === 'city' && selectedCity && (
                        <motion.div
                            key="city-view"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                        >
                            <div className="mb-8 pb-5 border-b border-slate-800">
                                <h2 className="text-4xl font-bold text-white">{selectedCity}</h2>
                                <p className="text-slate-400 mt-1">Authentic dishes from {selectedState}</p>
                            </div>

                            {loading ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {[1, 2, 3, 4, 5, 6].map(i => (
                                        <div key={i} className="h-64 bg-slate-800 rounded-xl animate-pulse" />
                                    ))}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {menuItems.map((item, idx) => (
                                        <div key={item.id || `menu-${idx}-${item.name}`} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden hover:-translate-y-1 transition-transform duration-300 hover:border-slate-700">
                                            {/* Image Placeholder */}
                                            <div className="h-44 bg-slate-800 relative flex items-center justify-center">
                                                <span className="text-5xl opacity-25">
                                                    {item.category === 'Main Course' ? '🍛' :
                                                        item.category === 'Street Food' ? '🥘' :
                                                            item.category === 'Dessert' ? '🍨' :
                                                                item.category === 'Beverage' ? '🥤' : '🍽️'}
                                                </span>
                                                <span className={`absolute top-3 right-3 text-xs px-2 py-1 rounded-full font-bold ${item.type === 'Veg' ? 'bg-slate-900 text-green-400 border border-green-800' : 'bg-slate-900 text-red-400 border border-red-800'}`}>
                                                    {item.type}
                                                </span>
                                            </div>
                                            <div className="p-5">
                                                <div className="flex items-start justify-between mb-1">
                                                    <h3 className="font-bold text-lg text-slate-100 flex-1">{item.name}</h3>
                                                    <div className="flex items-center gap-1 bg-yellow-900/20 px-2 py-0.5 rounded border border-yellow-900/30 ml-2 shrink-0">
                                                        <span className="text-yellow-500 text-xs">★</span>
                                                        <span className="text-xs font-bold text-yellow-500">{item.popularity_score}</span>
                                                    </div>
                                                </div>
                                                <p className="text-slate-400 text-sm mb-4 min-h-[36px] line-clamp-2">{item.description}</p>
                                                <div className="flex items-center justify-between border-t border-slate-800 pt-4">
                                                    <span className="text-2xl font-bold text-white">₹{item.estimated_price}</span>
                                                    <button
                                                        onClick={() => handleAddToMenu(item)}
                                                        className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-orange-900/20"
                                                    >
                                                        Add to Menu
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </motion.div>
                    )}

                </AnimatePresence>

                <MenuModal
                    isOpen={isMenuModalOpen}
                    onClose={() => setIsMenuModalOpen(false)}
                    onSave={handleSaveMenuItem}
                    item={itemToAdd}
                />
            </main>
        </div>
    );
};

export default MenuRecommendations;
