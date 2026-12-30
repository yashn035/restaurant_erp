import React from 'react';

export const Tabs = ({ children, className = '' }) => {
    return <div className={`flex flex-col ${className}`}>{children}</div>;
};

export const TabsList = ({ children, className = '' }) => {
    return (
        <div className={`flex space-x-1 rounded-xl bg-slate-100 p-1 mb-6 ${className}`}>
            {children}
        </div>
    );
};

export const TabTrigger = ({ value, activeValue, onClick, children, className = '' }) => {
    const isActive = value === activeValue;
    return (
        <button
            onClick={() => onClick(value)}
            className={`
                w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2
                transition-all duration-200
                ${isActive
                    ? 'bg-white text-indigo-700 shadow'
                    : 'text-slate-600 hover:bg-white/[0.12] hover:text-indigo-600'
                }
                ${className}
            `}
        >
            {children}
        </button>
    );
};

export const TabContent = ({ value, activeValue, children, className = '' }) => {
    if (value !== activeValue) return null;
    return (
        <div className={`fade-in focus:outline-none ${className}`}>
            {children}
        </div>
    );
};
