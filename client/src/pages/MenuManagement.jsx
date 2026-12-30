import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getMenuItems, createMenuItem, updateMenuItem, deleteMenuItem, uploadMenuPdf, batchGenerateImages } from '../services/api';
import { useToast } from '../context/ToastContext';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ConfirmModal from '../components/ui/ConfirmModal';
import MenuModal from '../components/menu/MenuModal';
import { PlusCircle, Edit, Trash2, Upload, FileText, Loader2, Search, UtensilsCrossed, X, Image as ImageIcon, Wand2, Star } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CATEGORIES } from '../constants/menuConstants';

// Menu Item Card Component
const MenuItemCard = ({ item, onEdit, onDelete }) => (
    <motion.div
        layout
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.3 }}
        className="group h-full"
    >
        <div className="relative h-full bg-slate-900/50 backdrop-blur-md rounded-2xl border border-white/5 overflow-hidden hover:border-amber-500/30 hover:shadow-2xl hover:shadow-amber-900/20 transition-all duration-500 flex flex-col">
            {/* Image Section */}
            <div className="relative h-52 overflow-hidden">
                <img
                    src={item.imageUrl || 'https://placehold.co/400x300/1e293b/94a3b8?text=No+Image'}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-110 group-hover:rotate-1 transition-all duration-700"
                    onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = 'https://placehold.co/400x300/1e293b/94a3b8?text=No+Image';
                    }}
                />

                {/* Gradient Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent opacity-80" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                {/* Action Buttons */}
                <div className="absolute inset-0 flex items-center justify-center gap-4 opacity-0 group-hover:opacity-100 transition-all duration-300 backdrop-blur-sm bg-black/20">
                    <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => onEdit(item)}
                        className="bg-slate-800/80 text-amber-500 p-3 rounded-xl border border-white/10 hover:bg-amber-500 hover:text-slate-900 transition-colors shadow-lg"
                    >
                        <Edit size={20} />
                    </motion.button>
                    <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => onDelete(item)}
                        className="bg-slate-800/80 text-red-500 p-3 rounded-xl border border-white/10 hover:bg-red-500 hover:text-white transition-colors shadow-lg"
                    >
                        <Trash2 size={20} />
                    </motion.button>
                </div>

            </div>

            {/* Rating Badge */}
            {item.rating?.average > 0 && (
                <div className="absolute top-3 left-3">
                    <span className="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold backdrop-blur-md shadow-lg border border-white/10 bg-black/40 text-amber-400">
                        <Star size={10} fill="#fbbf24" />
                        {item.rating.average}
                        <span className="text-slate-400">({item.rating.count})</span>
                    </span>
                </div>
            )}

            {/* Availability Badge */}
            <div className="absolute top-3 right-3">
                <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md shadow-lg border border-white/10 ${item.available
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/20 text-rose-400 border-rose-500/20'
                    }`}>
                    {item.available ? 'Available' : 'Unavailable'}
                </span>
            </div>


            {/* Content Section */}
            <div className="p-5 flex flex-col flex-grow">
                <div className="flex items-start justify-between mb-3">
                    <h3 className="text-lg font-bold text-white group-hover:text-amber-500 transition-colors line-clamp-2">
                        {item.name}
                    </h3>
                </div>

                <div className="mt-auto flex items-center justify-between">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 text-slate-400 border border-white/5`}>
                        {CATEGORIES.find(c => c.id === item.category)?.label || item.category}
                    </span>
                    <span className="text-xl font-bold text-amber-500">
                        ₹{item.price.toFixed(0)}
                    </span>
                </div>
            </div>
        </div>
    </motion.div >
);

// Main Menu Management Component
const MenuManagement = () => {
    const { showToast } = useToast();
    const [menuItems, setItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState(null);
    const [itemToDelete, setItemToDelete] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const fileInputRef = useRef(null);

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            const response = await getMenuItems();
            setItems(response.data);
        } catch (err) {
            showToast('Failed to fetch menu items', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleOpenModal = (item = null) => {
        setCurrentItem(item);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setCurrentItem(null);
        setIsModalOpen(false);
    };

    const handlePdfUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        if (file.type !== 'application/pdf') {
            showToast('Please upload a PDF file', 'warning');
            return;
        }

        const formData = new FormData();
        formData.append('pdf', file);

        try {
            setIsUploading(true);
            const response = await uploadMenuPdf(formData);
            showToast(response.data.message, 'success');
            fetchData();
        } catch (err) {
            showToast('Failed to upload PDF: ' + (err.response?.data?.message || 'Unknown error'), 'error');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const triggerFileUpload = () => {
        if (fileInputRef.current) fileInputRef.current.click();
    };

    const handleSave = async (itemData) => {
        try {
            if (currentItem) {
                await updateMenuItem(currentItem._id, itemData);
                showToast('Item updated successfully', 'success');
            } else {
                await createMenuItem(itemData);
                showToast('Item created successfully', 'success');
            }
            fetchData();
            handleCloseModal();
        } catch (err) {
            showToast(`Failed to save item: ${err.response?.data?.message || err.message}`, 'error');
        }
    };

    const confirmDelete = (item) => {
        setItemToDelete(item);
    };

    const handleDelete = async () => {
        if (!itemToDelete) return;
        try {
            await deleteMenuItem(itemToDelete._id);
            fetchData();
            showToast('Item deleted successfully', 'success');
        } catch (err) {
            showToast('Failed to delete item', 'error');
        } finally {
            setItemToDelete(null);
        }
    };

    // Filter items
    const filteredItems = menuItems.filter(item => {
        const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
        const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCategory && matchesSearch;
    });

    // Count items per category
    const getCategoryCount = (categoryId) => {
        if (categoryId === 'all') return menuItems.length;
        return menuItems.filter(item => item.category === categoryId).length;
    };

    return (
        <section className="p-4 md:p-8 max-w-[1600px] mx-auto space-y-8 bg-slate-950 min-h-screen">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div>
                    <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <UtensilsCrossed className="text-amber-500" size={32} />
                        Menu Management
                    </h2>
                    <p className="text-slate-400 mt-2 text-lg">Manage your restaurant's delicious offerings</p>
                </div>

                <div className="flex flex-wrap gap-3">
                    <input
                        type="file"
                        ref={fileInputRef}
                        accept="application/pdf"
                        className="hidden"
                        onChange={handlePdfUpload}
                    />

                    <Button
                        onClick={async () => {
                            let forceRegenerate = false;
                            const missingImages = menuItems.filter(i => !i.imageUrl || i.imageUrl.trim() === "" || i.imageUrl.includes('placehold'));

                            if (missingImages.length === 0) {
                                if (window.confirm('All items already have images. Do you want to RE-GENERATE images for ALL items?')) {
                                    forceRegenerate = true;
                                } else {
                                    return;
                                }
                            } else {
                                if (!window.confirm(`Found ${missingImages.length} items without images. Auto-generate them?`)) return;
                            }

                            setIsLoading(true);
                            try {
                                const response = await batchGenerateImages(forceRegenerate);
                                showToast(response.data.message, 'success');
                                await fetchData();
                            } catch (error) {
                                console.error("Batch generation failed", error);
                                showToast(`Batch generation failed: ${error.response?.data?.message || error.message}`, 'error');
                            } finally {
                                setIsLoading(false);
                            }
                        }}
                        className="bg-slate-800 text-amber-500 border border-amber-500/20 hover:bg-amber-500/10 hover:border-amber-500/50"
                        icon={Wand2}
                        disabled={isLoading}
                    >
                        {isLoading ? '🎨 Creating...' : '✨ Auto Images'}
                    </Button>

                    <Button
                        onClick={triggerFileUpload}
                        icon={isUploading ? Loader2 : Upload}
                        disabled={isUploading}
                        className="bg-slate-800 text-slate-300 border border-white/10 hover:bg-white/5"
                    >
                        {isUploading ? '📤 Uploading...' : '📄 Upload PDF'}
                    </Button>

                    <Button
                        onClick={() => handleOpenModal()}
                        icon={PlusCircle}
                        className="bg-amber-500 text-slate-900 hover:bg-amber-400 font-bold shadow-lg shadow-amber-900/20"
                    >
                        Add Item
                    </Button>
                </div>
            </div>

            {/* Search Bar */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="relative"
            >
                <div className="absolute inset-0 bg-gradient-to-r from-amber-500/20 to-orange-500/20 blur-xl opacity-50 rounded-2xl" />
                <div className="relative bg-slate-900/80 backdrop-blur-md rounded-2xl border border-white/10 shadow-xl overflow-hidden">
                    <Search className="absolute left-5 top-1/2 transform -translate-y-1/2 text-slate-500" size={20} />
                    <input
                        type="text"
                        placeholder="Search menu items..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-14 pr-14 py-4 bg-transparent text-lg font-medium text-white placeholder-slate-500 focus:outline-none"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-5 top-1/2 transform -translate-y-1/2 text-slate-500 hover:text-white transition-colors"
                        >
                            <X size={20} />
                        </button>
                    )}
                </div>
            </motion.div>

            {/* Category Tabs */}
            <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                {CATEGORIES.map(category => (
                    <button
                        key={category.id}
                        onClick={() => setSelectedCategory(category.id)}
                        className={`px-5 py-2.5 rounded-xl font-bold whitespace-nowrap transition-all duration-300 border flex items-center gap-2 ${selectedCategory === category.id
                            ? `bg-gradient-to-r ${category.color} text-white border-transparent shadow-lg shadow-black/20`
                            : 'bg-slate-900/50 text-slate-400 border-white/5 hover:bg-slate-800 hover:text-white'
                            }`}
                    >
                        {category.label}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] ${selectedCategory === category.id
                            ? 'bg-black/20 text-white'
                            : 'bg-slate-800 text-slate-500'
                            }`}>
                            {getCategoryCount(category.id)}
                        </span>
                    </button>
                ))}
            </div>

            {/* Menu Items Grid */}
            {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                    <Loader2 className="h-10 w-10 animate-spin text-amber-500 mb-4" />
                    <p className="font-medium">Loading menu items...</p>
                </div>
            ) : filteredItems.length === 0 ? (
                <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl border border-white/5 p-20 text-center">
                    <UtensilsCrossed size={64} className="mx-auto text-slate-700 mb-6" />
                    <h3 className="text-2xl font-bold text-white mb-2">No items found</h3>
                    <p className="text-slate-400 mb-8 max-w-md mx-auto">
                        {searchQuery ? `No matches found for "${searchQuery}". Try a different search term.` : 'Start by adding your first menu item to engage your customers.'}
                    </p>
                    {!searchQuery && (
                        <Button onClick={() => handleOpenModal()} icon={PlusCircle} className="bg-amber-500 text-slate-900 hover:bg-amber-400">
                            Add First Item
                        </Button>
                    )}
                </div>
            ) : (
                <motion.div
                    layout
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
                >
                    <AnimatePresence>
                        {filteredItems.map(item => (
                            <MenuItemCard
                                key={item._id}
                                item={item}
                                onEdit={handleOpenModal}
                                onDelete={confirmDelete}
                            />
                        ))}
                    </AnimatePresence>
                </motion.div>
            )}

            {/* Modals */}
            <MenuModal
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                onSave={handleSave}
                item={currentItem}
            />

            <ConfirmModal
                isOpen={!!itemToDelete}
                onClose={() => setItemToDelete(null)}
                onConfirm={handleDelete}
                title="Delete Menu Item"
                message={`Are you sure you want to delete "${itemToDelete?.name}"? This action cannot be undone.`}
            />
        </section>
    );
};

export default MenuManagement;