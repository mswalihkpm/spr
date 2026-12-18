'use client';

import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  X,
  BarChart3,
  Package,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';

export type AdminStoreSubTab = 'ORDERS_PENDING' | 'ORDERS_PROCESSED' | 'PRODUCTS' | 'TOTALS';

interface AdminStoreCatalogOrdersProps {
  activeSubTab: AdminStoreSubTab;
  onPendingCountChange?: (count: number) => void;
}

export default function AdminStoreCatalogOrders({
  activeSubTab,
  onPendingCountChange,
}: AdminStoreCatalogOrdersProps) {
  const [products, setProducts] = useState<any[]>([]);
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [processedOrders, setProcessedOrders] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    description: '',
    price: '',
    stock: '',
    imageUrl: '',
    isVisible: true,
  });
  const [savingProduct, setSavingProduct] = useState(false);

  // Process Order Modal
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [processingOrder, setProcessingOrder] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prodRes, ordRes] = await Promise.all([
        fetch('/api/store/products', { cache: 'no-store' }),
        fetch('/api/store/orders', { cache: 'no-store' }),
      ]);
      const prodJson = await prodRes.json();
      const ordJson = await ordRes.json();

      if (prodRes.ok && prodJson.products) {
        setProducts(prodJson.products);
      }
      if (ordRes.ok) {
        const pending = ordJson.pendingOrders || [];
        setPendingOrders(pending);
        setProcessedOrders(ordJson.processedOrders || []);
        setSummary(ordJson.summary || null);
        onPendingCountChange?.(pending.length);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load store data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openAddProduct = () => {
    setEditingProduct(null);
    setProdForm({
      name: '',
      description: '',
      price: '',
      stock: '',
      imageUrl: '',
      isVisible: true,
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: any) => {
    setEditingProduct(p);
    setProdForm({
      name: p.name || '',
      description: p.description || '',
      price: String(p.price ?? ''),
      stock: p.stock !== null && p.stock !== undefined ? String(p.stock) : '',
      imageUrl: p.imageUrl || '',
      isVisible: p.isVisible !== false,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setFeedback(null);
    try {
      const method = editingProduct ? 'PATCH' : 'POST';
      const payload: any = {
        ...(editingProduct ? { id: editingProduct.id } : {}),
        name: prodForm.name,
        description: prodForm.description || null,
        price: Number(prodForm.price),
        stock: prodForm.stock.trim() === '' ? null : parseInt(prodForm.stock, 10),
        imageUrl: prodForm.imageUrl.trim() || null,
        isVisible: prodForm.isVisible,
      };
      const res = await fetch('/api/store/products', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save product.');

      setProductModalOpen(false);
      setFeedback({
        type: 'success',
        text: editingProduct ? 'Product updated successfully.' : 'New product added to store!',
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Error saving product.' });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleVisibility = async (p: any) => {
    setFeedback(null);
    try {
      const res = await fetch('/api/store/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: p.id, isVisible: !p.isVisible }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update visibility.');
      setFeedback({
        type: 'success',
        text: `"${p.name}" is now ${!p.isVisible ? 'visible' : 'hidden'} in Student Portal.`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to toggle visibility.' });
    }
  };

  const handleDeleteProduct = async (p: any) => {
    if (!confirm(`Delete "${p.name}" from store? Existing order history will remain intact.`)) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/store/products?id=${encodeURIComponent(p.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to delete product.');
      setFeedback({ type: 'success', text: `"${p.name}" deleted.` });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete product.' });
    }
  };

  const handleProcessOrder = async (order: any, action: 'PURCHASED' | 'OUT_OF_STOCK') => {
    setProcessingOrder(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/store/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          action,
          notes: orderNotes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to process order.');

      setSelectedOrder(null);
      setOrderNotes('');
      setFeedback({
        type: 'success',
        text:
          action === 'PURCHASED'
            ? `Order ${order.orderNumber} marked as Purchased! Wallet deducted & stock reduced.`
            : `Order ${order.orderNumber} marked as Not in Stock.`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Order processing failed.' });
    } finally {
      setProcessingOrder(false);
    }
  };

  const previewUrl = prodForm.imageUrl.trim()
    ? formatGoogleDriveDirectUrl(prodForm.imageUrl.trim(), 400) || prodForm.imageUrl.trim()
    : null;

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-semibold">{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. PENDING ORDER REQUESTS (FIFO: First Orders First) */}
      {activeSubTab === 'ORDERS_PENDING' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Incoming Student Order Requests (First Come, First Served)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any order to mark as Purchased (deducts wallet &amp; reduces stock) or Not in Stock.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No pending student order requests right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingOrders.map((order, idx) => (
                <div
                  key={order.id}
                  onClick={() => {
                    setSelectedOrder(order);
                    setOrderNotes('');
                  }}
                  className="p-4 hover:bg-blue-50/50 transition cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-slate-900">
                          {order.student?.fullName || 'Student'}
                        </span>
                        {order.student?.sprStudentId && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                            {order.student.sprStudentId}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500">
                          {order.student?.className}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                        {order.orderNumber} • {new Date(order.createdAt).toLocaleString()}
                      </div>

                      {/* Small Item Images & Quantities */}
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {order.items.map((item: any) => (
                          <div
                            key={item.id}
                            className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs"
                          >
                            {item.productImageUrl ? (
                              <img
                                src={item.productImageUrl}
                                alt={item.productName}
                                referrerPolicy="no-referrer-when-downgrade"
                                className="w-6 h-6 rounded object-cover shrink-0"
                              />
                            ) : (
                              <ShoppingBag className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-800 text-[11px]">
                              {item.productName} ×{item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <div className="text-left md:text-right">
                      <div className="text-sm font-black font-mono text-slate-900">
                        ₹{order.totalAmount.toFixed(2)}
                      </div>
                      <div className="text-[10.5px] font-mono text-emerald-700">
                        Bal: ₹{(order.student?.walletBalance || 0).toFixed(2)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOrder(order);
                        setOrderNotes('');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Proceed
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. PROCEEDED ORDERS TAB */}
      {activeSubTab === 'ORDERS_PROCESSED' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Proceeded Orders History</h3>
              <p className="text-xs text-slate-500">
                Completed purchases and out-of-stock responses.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {processedOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No processed orders yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {processedOrders.map((order) => (
                <div
                  key={order.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {order.student?.fullName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {order.orderNumber}
                      </span>
                      {order.status === 'PURCHASED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                          Purchased
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                          Not in Stock
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {order.items.map((item: any) => (
                        <div
                          key={item.id}
                          className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                        >
                          {item.productImageUrl && (
                            <img
                              src={item.productImageUrl}
                              alt={item.productName}
                              referrerPolicy="no-referrer-when-downgrade"
                              className="w-5 h-5 rounded object-cover"
                            />
                          )}
                          <span className="font-semibold text-slate-700">
                            {item.productName} ×{item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="text-[10.5px] text-slate-400">
                      Processed {order.processedAt ? new Date(order.processedAt).toLocaleString() : ''}{' '}
                      {order.processedByEmail ? `by ${order.processedByEmail}` : ''}
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-sm font-black font-mono text-slate-900">
                      ₹{order.totalAmount.toFixed(2)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. PRODUCTS MANAGEMENT TAB */}
      {activeSubTab === 'PRODUCTS' && (
        <div className="space-y-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-subtle flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Store Product Catalog</h3>
              <p className="text-xs text-slate-500">
                Add 1:1 square image products, manage stock, edit, delete, or hide/show from students.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddProduct}
              className="px-4 py-2.5 rounded-xl bg-madin-900 hover:bg-madin-950 text-white text-xs font-bold shadow flex items-center space-x-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>

          {products.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No products added yet. Click &ldquo;Add Product&rdquo; to publish items to the Student Store.
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {products.map((p) => (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border overflow-hidden shadow-subtle flex flex-col justify-between ${
                    p.isVisible ? 'border-slate-200' : 'border-amber-300 bg-amber-50/30 opacity-80'
                  }`}
                >
                  <div>
                    <div className="relative aspect-square w-full bg-slate-100 overflow-hidden">
                      {p.displayImageUrl ? (
                        <img
                          src={p.displayImageUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer-when-downgrade"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <ImageIcon className="w-10 h-10" />
                        </div>
                      )}
                      {!p.isVisible && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black">
                          Hidden
                        </span>
                      )}
                    </div>

                    <div className="p-3 space-y-1">
                      <h4 className="text-xs font-extrabold text-slate-900 line-clamp-2">{p.name}</h4>
                      {p.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">{p.description}</p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-sm font-black font-mono text-blue-700">
                          ₹{p.price.toFixed(2)}
                        </span>
                        <span className="text-[10.5px] font-mono font-bold text-slate-600">
                          {p.stock === null ? 'Unlimited' : `Stock: ${p.stock}`}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Sold: {p.purchasedQty} • Pending: {p.pendingQty}
                      </div>
                    </div>
                  </div>

                  <div className="px-3 pb-3 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(p)}
                      className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center space-x-1 cursor-pointer"
                      title={p.isVisible ? 'Hide from students' : 'Show to students'}
                    >
                      {p.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{p.isVisible ? 'Hide' : 'Show'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditProduct(p)}
                      className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                      title="Edit Product"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                      title="Delete Product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. DETAILED TOTALS & CALCULATIONS TAB */}
      {activeSubTab === 'TOTALS' && summary && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-subtle">
              <div className="text-xs font-semibold text-slate-500">Purchased Total</div>
              <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
                ₹{summary.purchasedTotalAmount.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {summary.purchasedCount} completed order(s)
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-subtle">
              <div className="text-xs font-semibold text-slate-500">Pending Orders Total</div>
              <div className="text-2xl font-black font-mono text-amber-600 mt-1">
                ₹{summary.pendingTotalAmount.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {summary.pendingCount} awaiting action
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-subtle">
              <div className="text-xs font-semibold text-slate-500">Out of Stock Orders</div>
              <div className="text-2xl font-black font-mono text-rose-600 mt-1">
                ₹{summary.outOfStockTotalAmount.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {summary.outOfStockCount} unavailable order(s)
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-subtle">
              <div className="text-xs font-semibold text-slate-500">Total Order Volume</div>
              <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                {summary.totalOrdersCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">All store order requests</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center space-x-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Detailed Product-Wise Sales &amp; Stock Breakdown
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200 text-[11px]">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Stock Left</th>
                    <th className="py-3 px-4 text-right">Pending Units</th>
                    <th className="py-3 px-4 text-right">Pending Value</th>
                    <th className="py-3 px-4 text-right">Purchased Units</th>
                    <th className="py-3 px-4 text-right">Purchased Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(summary.productBreakdown || []).map((row: any) => (
                    <tr key={row.productId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">{row.productName}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {row.remainingStock === null ? 'Unlimited' : row.remainingStock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-amber-700">
                        {row.pendingUnits}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-amber-700">
                        ₹{row.pendingValue.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700 font-bold">
                        {row.purchasedUnits}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700 font-black">
                        ₹{row.purchasedRevenue.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT PRODUCT */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProductModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {editingProduct ? 'Edit Store Product' : 'Add New Store Product'}
              </h3>
              <button
                onClick={() => setProductModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  placeholder="e.g. Premium Fountain Pen"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={prodForm.description}
                  onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                  placeholder="Short details about the item..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={prodForm.price}
                    onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                    placeholder="50"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Stock (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={prodForm.stock}
                    onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })}
                    placeholder="Leave blank = unlimited"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  1:1 Square Image Google Drive URL
                </label>
                <input
                  type="text"
                  value={prodForm.imageUrl}
                  onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
                />
                {previewUrl && (
                  <div className="mt-2 w-24 h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={previewUrl}
                      alt="Preview"
                      referrerPolicy="no-referrer-when-downgrade"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center space-x-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.isVisible}
                  onChange={(e) => setProdForm({ ...prodForm, isVisible: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="font-semibold text-slate-700">Visible in Student Portal</span>
              </label>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 rounded-xl bg-madin-900 hover:bg-madin-950 text-white font-bold shadow flex items-center space-x-1.5 disabled:opacity-50"
                >
                  {savingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingProduct ? 'Save Changes' : 'Add Product'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PROCESS ORDER */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Process Order {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedOrder.student?.fullName} ({selectedOrder.student?.sprStudentId})
                </p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-400">Order Total</div>
                <div className="text-lg font-black font-mono text-white">
                  ₹{selectedOrder.totalAmount.toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-400">Student Wallet Balance</div>
                <div className="text-lg font-black font-mono text-emerald-300">
                  ₹{(selectedOrder.student?.walletBalance || 0).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {selectedOrder.items.map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {item.productImageUrl ? (
                      <img
                        src={item.productImageUrl}
                        alt={item.productName}
                        referrerPolicy="no-referrer-when-downgrade"
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <Package className="w-8 h-8 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{item.productName}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Qty: {item.quantity} × ₹{item.unitPrice.toFixed(2)}
                        {item.currentStock !== null && ` • Stock: ${item.currentStock}`}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono font-black text-slate-900">
                    ₹{item.lineTotal.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Admin Note (Optional)
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Optional note for this order..."
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={processingOrder}
                onClick={() => handleProcessOrder(selectedOrder, 'OUT_OF_STOCK')}
                className="py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-black flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>It is Not in Stock</span>
              </button>

              <button
                type="button"
                disabled={processingOrder}
                onClick={() => handleProcessOrder(selectedOrder, 'PURCHASED')}
                className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer"
              >
                {processingOrder ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Proceed as Purchased</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
