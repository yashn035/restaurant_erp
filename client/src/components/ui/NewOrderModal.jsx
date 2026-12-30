import React, { useState, useEffect } from 'react';
import Modal from './Modal';
import Button from './Button';
import { createOrder } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { X, ShoppingCart, Plus } from 'lucide-react';

const NewOrderModal = ({ isOpen, onClose, onSuccess, menuItems }) => {
    const { showToast } = useToast();
    const [tableNumber, setTableNumber] = useState('');
    const [orderItems, setOrderItems] = useState([]);

    const handleAddItem = (menuItem) => {
        const existingItem = orderItems.find(item => item.menuItemId === menuItem._id);
        if (existingItem) {
            // If item already in order, increase quantity
            setOrderItems(orderItems.map(item =>
                item.menuItemId === menuItem._id ? { ...item, quantity: item.quantity + 1 } : item
            ));
        } else {
            // Otherwise, add new item to order
            setOrderItems([...orderItems, {
                menuItemId: menuItem._id,
                name: menuItem.name,
                price: menuItem.price,
                quantity: 1
            }]);
        }
    };

    const handleRemoveItem = (menuItemId) => {
        const existingItem = orderItems.find(item => item.menuItemId === menuItemId);
        if (existingItem.quantity > 1) {
            // If quantity is more than 1, decrease it
            setOrderItems(orderItems.map(item =>
                item.menuItemId === menuItemId ? { ...item, quantity: item.quantity - 1 } : item
            ));
        } else {
            // If quantity is 1, remove the item completely
            setOrderItems(orderItems.filter(item => item.menuItemId !== menuItemId));
        }
    };

    const calculateTotal = () => {
        return orderItems.reduce((total, item) => total + item.price * item.quantity, 0);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!tableNumber || orderItems.length === 0) {
            showToast('Please enter a table number and add at least one item', 'warning');
            return;
        }
        onSuccess({
            tableNumber,
            items: orderItems,
            total: calculateTotal(),
        });
        // Reset form after submission
        setTableNumber('');
        setOrderItems([]);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Create New Order">
            <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Menu Selection Panel */}
                    <div className="bg-slate-800/50 border border-slate-700 p-4 rounded-lg h-96 overflow-y-auto">
                        <h3 className="font-semibold mb-3 text-slate-100">Menu Items</h3>
                        <div className="flex flex-col gap-2">
                            {(menuItems || []).length === 0 ? (
                                <div className="text-slate-500 text-sm italic py-4 text-center">No menu items available.</div>
                            ) : (
                                (menuItems || []).map(item => (
                                    <button
                                        type="button"
                                        key={item._id}
                                        onClick={() => handleAddItem(item)}
                                        className="flex justify-between items-center w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg shadow-sm hover:bg-slate-700 hover:border-slate-600 hover:shadow-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-amber-500 text-left">
                                        <span className="font-semibold text-sm text-slate-200">{item.name}</span>
                                        <span className="text-sm font-medium text-amber-400">₹{item.price.toFixed(2)}</span>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                    {/* Current Order Panel */}
                    <div className="bg-slate-800/50 border border-slate-700 p-4 rounded-lg flex flex-col h-96">
                        <h3 className="font-semibold mb-3 text-slate-100">Current Order</h3>
                        <input
                            type="text"
                            placeholder="Enter Table Number"
                            value={tableNumber}
                            onChange={(e) => setTableNumber(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-900 text-slate-100 border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 mb-4"
                            required
                        />
                        <div className="flex-grow overflow-y-auto pr-2">
                            {orderItems.length === 0 ? (
                                <div className="flex-center flex-col h-full text-slate-400">
                                    <ShoppingCart size={40} className="mb-2" />
                                    <p>Your order is empty</p>
                                </div>
                            ) : (
                                <ul className="space-y-2">
                                    {orderItems.map(item => (
                                        <li key={item.menuItemId} className="flex justify-between items-center bg-slate-800 border border-slate-700 p-2 rounded-md shadow-sm">
                                            <div>
                                                <p className="font-semibold text-sm text-slate-200">{item.name}</p>
                                                <p className="text-xs text-slate-400">Qty: {item.quantity}</p>
                                            </div>
                                            <div className="flex items-center">
                                                <p className="font-bold text-sm mr-4 text-slate-200">₹{(item.price * item.quantity).toFixed(2)}</p>
                                                <button type="button" onClick={() => handleRemoveItem(item.menuItemId)} className="text-red-400 hover:bg-red-900/30 p-1 rounded-full transition-colors"><X size={14} /></button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <div className="mt-4 border-t border-slate-700 border-dashed pt-4">
                            <div className="flex justify-between font-bold text-xl text-slate-100">
                                <span>Total:</span>
                                <span>₹{calculateTotal().toFixed(2)}</span>
                            </div>
                            <Button type="submit" className="w-full mt-4">
                                Submit Order
                            </Button>
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default NewOrderModal;
