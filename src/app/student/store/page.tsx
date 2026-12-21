'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingBag,
  ShoppingCart,
  Wallet,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Package,
  Clock,
  RefreshCw,
  XCircle,
  Sparkles,
  X,
  Search,
} from 'lucide-react';
import VideoLoader from '@/components/ui/VideoLoader';

interface StoreProductItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number | null;
  pendingQty: number;
  remainingAfterPending: number | null;
  buyProbabilityPct: number;
  imageUrl: string | null;
  canAffordOne: boolean;
}

interface StudentOrder {
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: 'PENDING' | 'PURCHASED' | 'OUT_OF_STOCK' | string;
  notes: string | null;
  createdAt: string;
  processedAt: string | null;
  items: {
    id: string;
    productId: string | null;
    productName: string;
    productImageUrl: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
}

export default function StudentStorePage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [products, setProducts] = useState<StoreProductItem[]>([]);
  const [myOrders, setMyOrders] = useState<StudentOrder[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeView, setActiveView] = useState<'SHOP' | 'ORDERS'>('SHOP');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [orderDateTo, setOrderDateTo] = useState('');
  const [orderSort, setOrderSort] = useState<'NEWEST' | 'OLDEST' | 'AMOUNT_DESC' | 'AMOUNT_ASC'>('NEWEST');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredMyOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const fromTime = orderDateFrom ? new Date(`${orderDateFrom}T00:00:00`).getTime() : null;
    const toTime = orderDateTo ? new Date(`${orderDateTo}T23:59:59.999`).getTime() : null;
    const list = myOrders.filter((o) => {
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      const ts = new Date(o.createdAt).getTime();
      if (fromTime !== null && ts < fromTime) return false;
      if (toTime !== null && ts > toTime) return false;
      if (q) {
        const itemsText = o.items.map((i) => i.productName).join(' ');
        const hay = `${o.orderNumber} ${itemsText} ${o.notes || ''}`.toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (orderSort === 'AMOUNT_DESC') return b.totalAmount - a.totalAmount;
      if (orderSort === 'AMOUNT_ASC') return a.totalAmount - b.totalAmount;
      const at = new Date(a.createdAt).getTime();
      const bt = new Date(b.createdAt).getTime();
      return orderSort === 'OLDEST' ? at - bt : bt - at;
    });
  }, [myOrders, orderSearch, orderStatusFilter, orderDateFrom, orderDateTo, orderSort]);

  const fetchStore = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const res = await fetch('/api/student/store', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load store.');

      setWalletBalance(Number(data.walletBalance || 0));
      setProducts(data.products || []);
      setMyOrders(data.myOrders || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to load store.' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStore();
  }, []);

  const cartEntries = useMemo(() => {
    const list: { product: StoreProductItem; quantity: number; lineTotal: number }[] = [];
    for (const [pid, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const prod = products.find((p) => p.id === pid);
      if (prod) {
        list.push({
          product: prod,
          quantity: qty,
          lineTotal: Number((prod.price * qty).toFixed(2)),
        });
      }
    }
    return list;
  }, [cart, products]);

  const cartItemCount = useMemo(
    () => cartEntries.reduce((sum, item) => sum + item.quantity, 0),
    [cartEntries]
  );

  const cartTotal = useMemo(
    () => Number(cartEntries.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)),
    [cartEntries]
  );

  const balanceAfterCart = Number((walletBalance - cartTotal).toFixed(2));
  const hasInsufficientBalance = cartTotal > walletBalance;

  const updateCartQty = (product: StoreProductItem, delta: number) => {
    setFeedback(null);
    setCart((prev) => {
      const current = prev[product.id] || 0;
      const next = current + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      }
      if (product.stock !== null && next > product.stock) {
        setFeedback({
          type: 'error',
          text: `Only ${product.stock} unit(s) of "${product.name}" are currently in stock.`,
        });
        return prev;
      }
      const newTotal = cartTotal - current * product.price + next * product.price;
      if (delta > 0 && newTotal > walletBalance) {
        setFeedback({
          type: 'error',
          text: `Wallet balance (₹${walletBalance.toFixed(2)}) is not enough for ₹${newTotal.toFixed(2)}.`,
        });
      }
      return { ...prev, [product.id]: next };
    });
  };

  const handlePlaceOrder = async () => {
    if (cartEntries.length === 0 || hasInsufficientBalance) return;
    setSubmittingOrder(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/student/store/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartEntries.map((e) => ({
            productId: e.product.id,
            quantity: e.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to place order.');

      setCart({});
      setCartOpen(false);
      setFeedback({
        type: 'success',
        text: `Order ${data.order.orderNumber} placed! Store admin will review and process it shortly.`,
      });
      await fetchStore(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Order failed.' });
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh]">
        <VideoLoader
          size="md"
          text="Loading Campus Store..."
          subtext="Checking live product stock and your wallet balance"
          showProgress={false}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5 pb-28">
      {/* Header & Wallet Balance Summary */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-600 text-white flex items-center justify-center shadow-md shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Campus Store
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Order products using your SPR Wallet balance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Wallet & Projected Balance */}
          <div className="px-4 py-2.5 rounded-2xl bg-slate-900 text-white flex items-center space-x-4">
            <div>
              <div className="text-[10px] font-bold uppercase text-sky-300 flex items-center space-x-1">
                <Wallet className="w-3 h-3" />
                <span>Your Balance</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-emerald-300">
                ₹{walletBalance.toFixed(2)}
              </div>
            </div>

            {cartTotal > 0 && (
              <div className="pl-4 border-l border-slate-700">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  If Ordered
                </div>
                <div
                  className={`text-sm sm:text-base font-black font-mono ${
                    hasInsufficientBalance ? 'text-rose-400' : 'text-sky-300'
                  }`}
                >
                  ₹{balanceAfterCart.toFixed(2)}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-md flex items-center space-x-2 transition cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Cart ({cartItemCount})</span>
            {cartTotal > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-white/20 font-mono">
                ₹{cartTotal.toFixed(2)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => fetchStore(true)}
            disabled={refreshing}
            className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
            title="Refresh Store"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex items-center space-x-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveView('SHOP')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
            activeView === 'SHOP'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Products ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('ORDERS')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
            activeView === 'ORDERS'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>My Orders ({myOrders.length})</span>
        </button>
      </div>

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

      {activeView === 'SHOP' ? (
        products.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-2">
            <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No products are currently available in the store.
            </p>
          </div>
        ) : (
          /* 5 products per row on Windows/Desktop (lg:grid-cols-5), 2 per row on Mobile (grid-cols-2) */
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {products.map((product) => {
              const qtyInCart = cart[product.id] || 0;
              const isOutOfStock = product.stock !== null && product.stock <= 0;
              const projectedAfterThis = Number(
                (walletBalance - (cartTotal + product.price)).toFixed(2)
              );
              const canAffordNext = projectedAfterThis >= 0;

              return (
                <div
                  key={product.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs flex flex-col justify-between transition hover:shadow-md"
                >
                  <div>
                    {/* 1:1 Square Product Box */}
                    <div className="relative aspect-square w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer-when-downgrade"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <ShoppingBag className="w-10 h-10" />
                        </div>
                      )}

                      {/* Stock / Out-of-Stock Badge */}
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                        {isOutOfStock ? (
                          <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-black shadow">
                            Out of Stock
                          </span>
                        ) : product.stock !== null ? (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900/85 text-white text-[10px] font-bold backdrop-blur-xs">
                            Stock: {product.stock}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-600/90 text-white text-[10px] font-bold">
                            In Stock
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 space-y-1.5">
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {product.name}
                      </h3>

                      {product.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-tight">
                          {product.description}
                        </p>
                      )}

                      <div className="flex items-baseline justify-between pt-0.5">
                        <span className="text-sm sm:text-base font-black font-mono text-blue-600 dark:text-blue-400">
                          ₹{product.price.toFixed(2)}
                        </span>
                      </div>

                      {/* Stock & Pending Demand Probability */}
                      {product.stock !== null && product.stock > 0 && product.pendingQty > 0 && (
                        <div className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
                          {product.pendingQty} ordered • {product.buyProbabilityPct}% chance to buy
                        </div>
                      )}

                      {/* Balance Preview if student selects this product */}
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        {canAffordNext ? (
                          <span>
                            Bal after +1:{' '}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              ₹{projectedAfterThis.toFixed(2)}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400 font-bold">
                            Need ₹{Math.abs(projectedAfterThis).toFixed(2)} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Add / Quantity Controls */}
                  <div className="px-3 pb-3 pt-1">
                    {qtyInCart > 0 ? (
                      <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product, -1)}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-2xs cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-black font-mono text-blue-700 dark:text-blue-300">
                          {qtyInCart}
                        </span>
                        <button
                          type="button"
                          disabled={
                            !canAffordNext ||
                            (product.stock !== null && qtyInCart >= product.stock)
                          }
                          onClick={() => updateCartQty(product, 1)}
                          className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-2xs disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isOutOfStock || !canAffordNext}
                        onClick={() => updateCartQty(product, 1)}
                        className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold transition flex items-center justify-center space-x-1.5 disabled:opacity-40 disabled:hover:bg-slate-900 cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>
                          {isOutOfStock
                            ? 'Out of Stock'
                            : !canAffordNext
                            ? 'Low Balance'
                            : 'Add to Cart'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* My Orders View */
        <div className="space-y-3">
          {/* Student Order Filtered Search */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order # or product name..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="PURCHASED">Purchased</option>
                <option value="OUT_OF_STOCK">Not in Stock</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                />
                <input
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => setOrderDateTo(e.target.value)}
                  className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                />
              </div>

              <select
                value={orderSort}
                onChange={(e) => setOrderSort(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="NEWEST">Newest First</option>
                <option value="OLDEST">Oldest First</option>
                <option value="AMOUNT_DESC">Amount High → Low</option>
                <option value="AMOUNT_ASC">Amount Low → High</option>
              </select>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Showing {filteredMyOrders.length} of {myOrders.length} order(s)</span>
              {(orderSearch || orderStatusFilter !== 'ALL' || orderDateFrom || orderDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderSearch('');
                    setOrderStatusFilter('ALL');
                    setOrderDateFrom('');
                    setOrderDateTo('');
                    setOrderSort('NEWEST');
                  }}
                  className="font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {filteredMyOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500">
              {myOrders.length === 0
                ? 'You have not placed any store orders yet.'
                : 'No orders match your current search or filters.'}
            </div>
          ) : (
            filteredMyOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      {order.orderNumber}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-400">
                      {new Date(order.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                      ₹{order.totalAmount.toFixed(2)}
                    </span>
                    {order.status === 'PENDING' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>Pending</span>
                      </span>
                    )}
                    {order.status === 'PURCHASED' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 flex items-center space-x-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Purchased</span>
                      </span>
                    )}
                    {order.status === 'OUT_OF_STOCK' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 flex items-center space-x-1">
                        <XCircle className="w-3 h-3" />
                        <span>Not in Stock</span>
                      </span>
                    )}
                    {order.status === 'CANCELLED' && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-800 flex items-center space-x-1">
                        <XCircle className="w-3 h-3" />
                        <span>Cancelled</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center space-x-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      {item.productImageUrl && (
                        <img
                          src={item.productImageUrl}
                          alt={item.productName}
                          referrerPolicy="no-referrer-when-downgrade"
                          className="w-7 h-7 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <div>
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          {item.productName} × {item.quantity}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          ₹{item.lineTotal.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Floating Mobile Cart Bar */}
      {cartItemCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-4 right-4 z-30 md:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 text-white shadow-2xl flex items-center justify-between text-xs font-black"
          >
            <span className="flex items-center space-x-2">
              <ShoppingCart className="w-4 h-4 text-sky-400" />
              <span>{cartItemCount} item(s) in Cart</span>
            </span>
            <span className="font-mono text-emerald-300">
              Total ₹{cartTotal.toFixed(2)} • Bal After: ₹{balanceAfterCart.toFixed(2)}
            </span>
          </button>
        </div>
      )}

      {/* Cart Checkout Modal */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center space-x-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Your Store Cart ({cartItemCount})
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cartEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Your cart is empty. Add products from the store to place an order.
              </div>
            ) : (
              <>
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {cartEntries.map(({ product, quantity, lineTotal }) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-700 overflow-hidden shrink-0">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              referrerPolicy="no-referrer-when-downgrade"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 m-3 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {product.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            ₹{product.price.toFixed(2)} × {quantity} ={' '}
                            <strong className="text-slate-900 dark:text-white">
                              ₹{lineTotal.toFixed(2)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product, -1)}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-mono font-bold w-5 text-center">{quantity}</span>
                        <button
                          type="button"
                          disabled={product.stock !== null && quantity >= product.stock}
                          onClick={() => updateCartQty(product, 1)}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) => {
                              const copy = { ...prev };
                              delete copy[product.id];
                              return copy;
                            })
                          }
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Wallet Calculation Box */}
                <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Current Wallet Balance</span>
                    <span className="font-mono font-bold text-emerald-300">
                      ₹{walletBalance.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Order Total</span>
                    <span className="font-mono font-bold text-white">₹{cartTotal.toFixed(2)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-700 flex justify-between text-sm font-black">
                    <span>Balance After Order</span>
                    <span
                      className={`font-mono ${
                        hasInsufficientBalance ? 'text-rose-400' : 'text-sky-300'
                      }`}
                    >
                      ₹{balanceAfterCart.toFixed(2)}
                    </span>
                  </div>
                </div>

                {hasInsufficientBalance && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      Your cart total exceeds your wallet balance. Remove some items to place this order.
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submittingOrder || hasInsufficientBalance}
                  onClick={handlePlaceOrder}
                  className="w-full py-3 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-lg flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{submittingOrder ? 'Placing Order...' : 'Place Store Order'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
