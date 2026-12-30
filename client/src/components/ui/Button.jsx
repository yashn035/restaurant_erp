import React from 'react';

const Button = ({
    children,
    onClick,
    type = 'button',
    variant = 'primary',
    icon: Icon,
    disabled = false,
    className = ''
}) => {
    // Base styles for all buttons
    const baseStyles = 'inline-flex items-center justify-center font-bold py-2.5 px-5 rounded-lg shadow-md transition-all duration-300 focus:outline-none focus:ring-4 disabled:opacity-50 disabled:cursor-not-allowed';

    // Variant-specific styles
    const variantStyles = {
        primary: 'bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-300',
        secondary: 'bg-gray-200 text-gray-800 hover:bg-gray-300 focus:ring-gray-300',
        danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-300',
        ghost: 'bg-transparent text-indigo-600 hover:bg-indigo-50',
    };

    const combinedClassName = `${baseStyles} ${variantStyles[variant]} ${className}`;

    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={combinedClassName}
        >
            {Icon && <Icon className="w-5 h-5 mr-2 -ml-1" />}
            {children}
        </button>
    );
};

export default Button;