import React, { useState, useEffect } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { ImageIcon, Wand2 } from 'lucide-react';
import { CATEGORIES } from '../../constants/menuConstants';

const MenuModal = ({ isOpen, onClose, onSave, item }) => {
    const [formData, setFormData] = useState({
        name: '',
        category: 'main-course',
        price: '',
        available: true,
        imageUrl: ''
    });
    const [imagePreview, setImagePreview] = useState('');

    useEffect(() => {
        if (item) {
            setFormData({
                name: item.name || '',
                // If item has a category string that matches one of our IDs, use it.
                // If not, default to main-course. Also handle 'Manual' or other strings if necessary.
                category: CATEGORIES.some(c => c.id === item.category) ? item.category : 'main-course',
                price: item.price || item.estimated_price || '',
                available: item.available !== undefined ? item.available : true,
                imageUrl: item.imageUrl || ''
            });
            setImagePreview(item.imageUrl || '');
        } else {
            setFormData({
                name: '',
                category: 'main-course',
                price: '',
                available: true,
                imageUrl: ''
            });
            setImagePreview('');
        }
    }, [item, isOpen]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));

        if (name === 'imageUrl') {
            setImagePreview(value);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave({
            ...formData,
            price: parseFloat(formData.price)
        });
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={item && item._id ? 'Edit Menu Item' : 'Add to Menu'}>
            <form onSubmit={handleSubmit} className="space-y-6">
                {/* Image Preview */}
                <div className="relative w-full h-48 rounded-xl overflow-hidden bg-slate-800 border-2 border-dashed border-slate-700 flex items-center justify-center">
                    {imagePreview ? (
                        <img
                            src={imagePreview}
                            alt="Preview"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = 'https://placehold.co/400x300/1e293b/94a3b8?text=Invalid+URL';
                            }}
                        />
                    ) : (
                        <div className="text-center text-slate-500">
                            <ImageIcon size={32} className="mx-auto mb-2 opacity-50" />
                            <span className="text-sm">Image Preview</span>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Name */}
                    <div className="md:col-span-2">
                        <label className="block text-sm font-bold text-slate-400 mb-2">Item Name *</label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all"
                            placeholder="e.g., Paneer Tikka"
                        />
                    </div>

                    {/* Category */}
                    <div>
                        <label className="block text-sm font-bold text-slate-400 mb-2">Category *</label>
                        <select
                            name="category"
                            value={formData.category}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all appearance-none"
                        >
                            {CATEGORIES.filter(c => c.id !== 'all').map(cat => (
                                <option key={cat.id} value={cat.id} className="bg-slate-900 text-white">{cat.label}</option>
                            ))}
                        </select>
                    </div>

                    {/* Price */}
                    <div>
                        <label className="block text-sm font-bold text-slate-400 mb-2">Price (₹) *</label>
                        <input
                            type="number"
                            name="price"
                            value={formData.price}
                            onChange={handleChange}
                            required
                            min="0"
                            step="0.01"
                            className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all"
                            placeholder="250"
                        />
                    </div>

                    {/* Image URL */}
                    <div className="md:col-span-2">
                        <label className="block text-sm font-bold text-slate-400 mb-2">
                            <ImageIcon size={16} className="inline mr-1" />
                            Image URL
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="url"
                                name="imageUrl"
                                value={formData.imageUrl}
                                onChange={handleChange}
                                className="w-full sm:flex-1 px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all"
                                placeholder="https://example.com/image.jpg"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    if (!formData.name) return;
                                    const formattedName = encodeURIComponent(formData.name + " food photography, delicious, 4k");
                                    const url = `https://image.pollinations.ai/prompt/${formattedName}?width=800&height=600&seed=${Math.floor(Math.random() * 1000)}`;
                                    setFormData(prev => ({ ...prev, imageUrl: url }));
                                    setImagePreview(url);
                                }}
                                disabled={!formData.name}
                                className="w-full sm:w-auto px-4 py-3 bg-amber-500 text-slate-900 rounded-xl font-bold shadow-lg hover:shadow-amber-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                                title="Auto-generate image using AI"
                            >
                                <Wand2 size={18} /> Auto-Generate
                            </button>
                        </div>
                    </div>

                    {/* Availability Toggle */}
                    <div className="md:col-span-2">
                        <label className="flex items-center gap-3 cursor-pointer group">
                            <input
                                type="checkbox"
                                name="available"
                                checked={formData.available}
                                onChange={handleChange}
                                className="w-5 h-5 text-amber-500 border-slate-600 rounded focus:ring-amber-500 bg-slate-800"
                            />
                            <span className="text-sm font-bold text-slate-300 group-hover:text-white transition-colors">Available for order</span>
                        </label>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-white/10">
                    <Button type="button" onClick={onClose} className="flex-1 bg-slate-800 text-slate-300 border border-white/10 hover:bg-slate-700">
                        Cancel
                    </Button>
                    <Button type="submit" className="flex-1 bg-amber-500 text-slate-900 hover:bg-amber-400 font-bold shadow-lg shadow-amber-900/20">
                        {item && item._id ? 'Update Item' : 'Add to Menu'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

export default MenuModal;
