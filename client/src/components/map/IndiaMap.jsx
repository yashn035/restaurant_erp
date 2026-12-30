
import React, { useState, useEffect } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import { geoCentroid } from 'd3-geo';

const INDIA_GEO_URL = "/india_states.json";

const INDIA_PROJECTION = {
  scale: 1000,
  center: [80, 22]
};

const IndiaMap = ({
  onStateClick,
  availableStates = [],
  onHover,
  geoUrl = INDIA_GEO_URL,
  viewMode = 'india',
  mapCenter = [80, 22],
  extraInfo = null, // { stateName, topDishes } for hover card
}) => {
  const [tooltip, setTooltip] = useState(null); // { name, x, y }

  const handleEnter = (geo, evt) => {
    // In state view the property key is "district"; in India view it's "st_nm" or "NAME_1"
    const name = viewMode === 'state'
      ? (geo.properties.district || geo.properties.dt_name || geo.properties.dtname || geo.properties.NAME_2 || geo.properties.name || geo.properties.NAME_1)
      : (geo.properties.st_nm || geo.properties.NAME_1 || geo.properties.name);
    if (name) {
      setTooltip(name);
      if (onHover) onHover(name);
    }
  };

  const handleLeave = () => {
    setTooltip(null);
    // Don't clear parent hover immediately — let parent debounce
  };

  const projectionConfig = viewMode === 'state'
    ? { scale: 3500 }
    : INDIA_PROJECTION;

  return (
    <div className="relative w-full h-full min-h-[500px] bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-2xl border border-slate-700/50 shadow-2xl overflow-hidden backdrop-blur-sm">

      {/* SVG Definitions for Gradients/Filters */}
      <svg style={{ position: 'absolute', width: 0, height: 0 }}>
        <defs>
          <linearGradient id="geo-hover" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f59e0b" /> {/* Amber-500 */}
            <stop offset="100%" stopColor="#ea580c" /> {/* Orange-600 */}
          </linearGradient>
        </defs>
      </svg>

      <ComposableMap
        projection="geoMercator"
        projectionConfig={projectionConfig}
        width={800}
        height={700}
        style={{ width: '100%', height: '100%' }}
      >
        <ZoomableGroup
          zoom={1}
          center={viewMode === 'state' ? mapCenter : [80, 22]}
        >
          <Geographies geography={geoUrl} key={geoUrl}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const name = viewMode === 'state'
                  ? (geo.properties.district || geo.properties.dt_name || geo.properties.dtname || geo.properties.NAME_2 || geo.properties.name || geo.properties.NAME_1)
                  : (geo.properties.st_nm || geo.properties.NAME_1 || geo.properties.name);

                const centroid = geoCentroid(geo);
                const isAvailable = viewMode === 'india'
                  ? availableStates.includes(name)
                  : true;

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onMouseEnter={(evt) => handleEnter(geo, evt)}
                    onMouseLeave={handleLeave}
                    onClick={() => onStateClick(name, centroid)}
                    style={{
                      default: {
                        fill: isAvailable ? '#1e293b' : '#0f172a', // Slate-800 : Slate-900
                        stroke: isAvailable ? '#7dd3fc' : '#475569', // Sky-300 : Slate-600 (Brighter)
                        strokeWidth: isAvailable ? 1.2 : 0.8,
                        strokeOpacity: isAvailable ? 0.9 : 0.6,
                        outline: 'none',
                        transition: 'all 0.3s ease',
                      },
                      hover: {
                        fill: 'url(#geo-hover)', // Use gradient
                        stroke: '#fbbf24', // Amber-300
                        strokeWidth: 1.5,
                        strokeOpacity: 1,
                        outline: 'none',
                        cursor: 'pointer',
                      },
                      pressed: {
                        fill: '#c2410c',
                        stroke: '#fff',
                        strokeWidth: 2,
                        outline: 'none',
                      },
                    }}
                  />
                );
              })
            }
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>

      {/* Floating Glass Tooltip */}
      {tooltip && (
        <div className="absolute top-4 left-4 z-20 pointer-events-none">
          <div className="bg-slate-900/80 backdrop-blur-md border border-slate-600/50 text-white px-4 py-2 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.5)] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            <span className="font-bold tracking-wide">{tooltip}</span>
          </div>
        </div>
      )}

      {/* Bottom hint */}
      <div className="absolute bottom-4 right-4 bg-black/40 backdrop-blur px-3 py-1 rounded-full border border-white/10 text-xs text-slate-300 pointer-events-none shadow-lg">
        {viewMode === 'india' ? '✨ Click a region to explore' : '✨ Select a district'}
      </div>
    </div>
  );
};

export default IndiaMap;
