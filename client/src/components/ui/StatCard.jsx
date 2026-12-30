import React from 'react';
import Card from './Card';
import { ArrowUpRight } from 'lucide-react';

const StatCard = ({ title, value, icon: Icon, color, change }) => {
    // Map existing color props to gradients if possible, or keep simple
    const gradientMap = {
        "bg-green-500": "from-emerald-400 to-emerald-600",
        "bg-blue-500": "from-blue-400 to-indigo-600",
        "bg-sky-500": "from-sky-400 to-blue-500",
        "bg-yellow-500": "from-amber-400 to-orange-500",
        "bg-red-500": "from-red-400 to-rose-600",
    };

    const gradientClass = gradientMap[color] || "from-indigo-400 to-indigo-600";

    return (
        <Card className="hover:-translate-y-1 transition-transform duration-300">
            <div className="flex justify-between items-start">
                <div>
                    <p className="text-base font-medium text-slate-500">{title}</p>
                    <p className="text-3xl font-bold text-slate-800 mt-2 tracking-tight">{value}</p>
                </div>
                <div className={`p-3 rounded-2xl bg-gradient-to-br ${gradientClass} shadow-lg shadow-indigo-100`}>
                    {Icon && <Icon className="w-6 h-6 text-white" />}
                </div>
            </div>
            {change && (
                <div className="flex items-center mt-4 text-sm">
                    <span className="flex items-center text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">
                        <ArrowUpRight size={14} className="mr-1" /> {change}
                    </span>
                    <span className="text-slate-400 ml-2">vs last month</span>
                </div>
            )}
        </Card>
    );
};

export default StatCard;