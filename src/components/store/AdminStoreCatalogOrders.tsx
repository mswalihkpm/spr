'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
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
  QrCode,
  Check,
  Download,
  Upload,
  CheckSquare,
  Square,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';
import FastQrScanner from '@/components/ui/FastQrScanner';

export type AdminStoreSubTab = 'ORDERS_PENDING' | 'ORDERS_PROCESSED' | 'PRODUCTS' | 'TOTALS';

interface AdminStoreCatalogOrdersProps {
  activeSubTab: AdminStoreSubTab;
  onPendingCountChange?: (count: number) => void;
}

interface VerifiedOrderRecord {
  verificationToken: string;
  verifiedAt: string;
}

interface BulkImportPreviewRow {
  name: string;
  description: string | null;
  price: number;
  stock: number | null;
  imageUrl: string | null;
  isVisible: boolean;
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

  // Bulk Product Selection & Deletion
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Bulk Excel Template & Upload
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkImportPreviewRow[]>([]);
  const [bulkParseErrors, setBulkParseErrors] = useState<string[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);

  // Order Processing & Per-Order QR Identity Verification
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [processingOrder, setProcessingOrder] = useState(false);
  const [verifiedOrders, setVerifiedOrders] = useState<Record<string, VerifiedOrderRecord>>({});
  const [qrScanOrderOpen, setQrScanOrderOpen] = useState(false);
  const [qrVerifying, setQrVerifying] = useState(false);
  const [qrVerifyError, setQrVerifyError] = useState<string | null>(null);
  const [qrRetryKey, setQrRetryKey] = useState(0);

  // Advanced Filtered Search State for Order Pages
  const [orderSearch, setOrderSearch] = useState('');
  const [showAdvFilters, setShowAdvFilters] = useState(false);
  const [orderClassFilter, setOrderClassFilter] = useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderQrFilter, setOrderQrFilter] = useState<'ALL' | 'VERIFIED' | 'NOT_VERIFIED'>('ALL');
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [orderDateTo, setOrderDateTo] = useState('');
  const [orderMinAmount, setOrderMinAmount] = useState('');
  const [orderMaxAmount, setOrderMaxAmount] = useState('');
  const [orderSort, setOrderSort] = useState<'FIFO' | 'NEWEST' | 'AMOUNT_DESC' | 'AMOUNT_ASC'>('FIFO');

  const clearOrderFilters = () => {
    setOrderSearch('');
    setOrderClassFilter('ALL');
    setOrderStatusFilter('ALL');
    setOrderQrFilter('ALL');
    setOrderDateFrom('');
    setOrderDateTo('');
    setOrderMinAmount('');
    setOrderMaxAmount('');
    setOrderSort('FIFO');
  };

  const hasActiveOrderFilters = Boolean(
    orderSearch.trim() ||
      orderClassFilter !== 'ALL' ||
      orderStatusFilter !== 'ALL' ||
      orderQrFilter !== 'ALL' ||
      orderDateFrom ||
      orderDateTo ||
      orderMinAmount ||
      orderMaxAmount
  );

  const availableOrderClasses = useMemo(() => {
    const set = new Set<string>();
    [...pendingOrders, ...processedOrders].forEach((o) => {
      if (o.student?.className) set.add(o.student.className);
    });
    return Array.from(set).sort();
  }, [pendingOrders, processedOrders]);

  const applyOrderFilters = (list: any[], isPendingList: boolean) => {
    const q = orderSearch.trim().toLowerCase();
    const minVal = orderMinAmount !== '' ? Number(orderMinAmount) : null;
    const maxVal = orderMaxAmount !== '' ? Number(orderMaxAmount) : null;
    const fromTime = orderDateFrom ? new Date(`${orderDateFrom}T00:00:00`).getTime() : null;
    const toTime = orderDateTo ? new Date(`${orderDateTo}T23:59:59.999`).getTime() : null;

    const filtered = list.filter((o) => {
      if (orderClassFilter !== 'ALL' && o.student?.className !== orderClassFilter) return false;
      if (!isPendingList && orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      if (isPendingList && orderQrFilter === 'VERIFIED' && !verifiedOrders[o.id]) return false;
      if (isPendingList && orderQrFilter === 'NOT_VERIFIED' && verifiedOrders[o.id]) return false;
      if (minVal !== null && !isNaN(minVal) && Number(o.totalAmount) < minVal) return false;
      if (maxVal !== null && !isNaN(maxVal) && Number(o.totalAmount) > maxVal) return false;

      const ts = new Date(isPendingList ? o.createdAt : o.processedAt || o.createdAt).getTime();
      if (fromTime !== null && ts < fromTime) return false;
      if (toTime !== null && ts > toTime) return false;

      if (q) {
        const itemsText = (o.items || []).map((i: any) => i.productName).join(' ');
        const hay = `${o.orderNumber || ''} ${o.student?.fullName || ''} ${o.student?.sprStudentId || ''} ${o.student?.className || ''} ${itemsText} ${o.notes || ''}`.toLowerCase();
        const tokens = q.split(/\s+/).filter(Boolean);
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (orderSort === 'AMOUNT_DESC') return Number(b.totalAmount) - Number(a.totalAmount);
      if (orderSort === 'AMOUNT_ASC') return Number(a.totalAmount) - Number(b.totalAmount);
      const aTs = new Date(isPendingList ? a.createdAt : a.processedAt || a.createdAt).getTime();
      const bTs = new Date(isPendingList ? b.createdAt : b.processedAt || b.createdAt).getTime();
      return orderSort === 'NEWEST' ? bTs - aTs : aTs - bTs;
    });
    return sorted;
  };

  const filteredPendingOrders = useMemo(
    () => applyOrderFilters(pendingOrders, true),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingOrders, orderSearch, orderClassFilter, orderQrFilter, orderDateFrom, orderDateTo, orderMinAmount, orderMaxAmount, orderSort, verifiedOrders]
  );

  const filteredProcessedOrders = useMemo(
    () => applyOrderFilters(processedOrders, false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processedOrders, orderSearch, orderClassFilter, orderStatusFilter, orderDateFrom, orderDateTo, orderMinAmount, orderMaxAmount, orderSort]
  );

  const loadAll = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [prodRes, ordRes] = await Promise.all([
        fetch('/api/store/products', { cache: 'no-store' }),
        fetch('/api/store/orders', { cache: 'no-store' }),
      ]);
      const prodJson = await prodRes.json();
      const ordJson = await ordRes.json();

      if (prodRes.ok && prodJson.products) {
        setProducts(prodJson.products);
        setSelectedProductIds((prev) =>
          prev.filter((id) => prodJson.products.some((p: any) => p.id === id))
        );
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

  const openOrderModal = (order: any) => {
    setSelectedOrder(order);
    setOrderNotes('');
    setQrScanOrderOpen(false);
    setQrVerifyError(null);
  };

  const closeOrderModal = () => {
    setSelectedOrder(null);
    setOrderNotes('');
    setQrScanOrderOpen(false);
    setQrVerifyError(null);
    setQrVerifying(false);
  };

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
    // Optimistic instant toggle
    setProducts((prev) =>
      prev.map((item) => (item.id === p.id ? { ...item, isVisible: !p.isVisible } : item))
    );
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
      void loadAll(true);
    } catch (err: any) {
      setProducts((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, isVisible: p.isVisible } : item))
      );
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
      setProducts((prev) => prev.filter((item) => item.id !== p.id));
      void loadAll(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete product.' });
    }
  };

  // --- Bulk Product Selection & Deletion ---
  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allProductsSelected =
    products.length > 0 && products.every((p) => selectedProductIds.includes(p.id));

  const toggleSelectAllProducts = () => {
    if (allProductsSelected) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(products.map((p) => p.id));
    }
  };

  const handleBulkDeleteProducts = async () => {
    if (selectedProductIds.length === 0) return;
    if (
      !confirm(
        `Delete ${selectedProductIds.length} selected product(s)? Existing order history will remain intact.`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/store/products/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedProductIds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Bulk delete failed.');

      const deletedSet = new Set(selectedProductIds);
      setProducts((prev) => prev.filter((item) => !deletedSet.has(item.id)));
      setSelectedProductIds([]);
      setFeedback({
        type: 'success',
        text: `Deleted ${json.deletedCount} product(s) from the store.`,
      });
      void loadAll(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Bulk delete failed.' });
    } finally {
      setBulkDeleting(false);
    }
  };

  // --- Bulk Excel Template Download & Upload ---
  const handleDownloadTemplate = async () => {
    setFeedback(null);
    try {
      const res = await fetch('/api/store/products/template', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to download Excel template.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SPR_Store_Products_Template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Template download failed.' });
    }
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) throw new Error('Excel file has no sheets.');
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[sheetName], {
        defval: '',
      });

      const parsed: BulkImportPreviewRow[] = [];
      const errs: string[] = [];

      const pick = (row: Record<string, any>, keys: string[]) => {
        for (const k of Object.keys(row)) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (keys.includes(norm)) return row[k];
        }
        return '';
      };

      rows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const name = String(pick(r, ['productname', 'name', 'itemname', 'product']) || '').trim();
        const descriptionRaw = String(pick(r, ['description', 'desc', 'details']) || '').trim();
        const priceRaw = pick(r, ['price', 'rate', 'mrp', 'amount', 'unitprice']);
        const stockRaw = pick(r, ['stock', 'qty', 'quantity', 'available']);
        const imageRaw = String(
          pick(r, ['imageurl', 'image', 'driveurl', 'photourl', 'url']) || ''
        ).trim();
        const visibleRaw = String(pick(r, ['visible', 'isvisible', 'show', 'status']) || '').trim();

        if (!name && String(priceRaw).trim() === '') return; // Skip completely blank rows
        if (!name) {
          errs.push(`Row ${rowNum}: Missing Product Name.`);
          return;
        }
        const priceNum = Number(priceRaw);
        if (String(priceRaw).trim() === '' || isNaN(priceNum) || priceNum < 0) {
          errs.push(`Row ${rowNum} ("${name}"): Invalid Price "${priceRaw}".`);
          return;
        }
        let stock: number | null = null;
        if (String(stockRaw).trim() !== '') {
          const sNum = parseInt(String(stockRaw).trim(), 10);
          if (isNaN(sNum) || sNum < 0) {
            errs.push(`Row ${rowNum} ("${name}"): Invalid Stock "${stockRaw}".`);
            return;
          }
          stock = sNum;
        }

        const isVisible = visibleRaw
          ? !['NO', 'FALSE', '0', 'HIDDEN', 'N'].includes(visibleRaw.toUpperCase())
          : true;

        parsed.push({
          name,
          description: descriptionRaw || null,
          price: Number(priceNum.toFixed(2)),
          stock,
          imageUrl: imageRaw || null,
          isVisible,
        });
      });

      setBulkFileName(file.name);
      setBulkRows(parsed);
      setBulkParseErrors(errs);
      setBulkModalOpen(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not parse Excel file.' });
    }
  };

  const handleConfirmBulkImport = async () => {
    if (bulkRows.length === 0) return;
    setBulkImporting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/store/products/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ products: bulkRows }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Bulk import failed.');

      setBulkModalOpen(false);
      setBulkRows([]);
      setBulkParseErrors([]);
      setBulkFileName('');
      setFeedback({
        type: 'success',
        text: `Imported ${json.createdCount} product(s) successfully${
          json.skippedCount ? ` (${json.skippedCount} skipped)` : ''
        }!`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Bulk import failed.' });
    } finally {
      setBulkImporting(false);
    }
  };

  // --- QR Identity Verification for PURCHASED Action ---
  const handleVerifyOrderQr = async (decodedText: string) => {
    if (!selectedOrder) return;
    setQrVerifying(true);
    setQrVerifyError(null);
    try {
      const res = await fetch('/api/store/orders/verify-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          qrToken: decodedText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'QR verification failed.');
      }

      setVerifiedOrders((prev) => ({
        ...prev,
        [selectedOrder.id]: {
          verificationToken: json.verificationToken,
          verifiedAt: json.verifiedAt,
        },
      }));
      setQrScanOrderOpen(false);
      setQrVerifyError(null);
      setFeedback({
        type: 'success',
        text: `Student identity verified for ${selectedOrder.student?.fullName} (${selectedOrder.orderNumber})! Click the green Verified button to confirm purchase.`,
      });
    } catch (err: any) {
      setQrVerifyError(err.message || 'QR verification failed. Please scan the exact student ID card.');
      setQrRetryKey((k) => k + 1);
    } finally {
      setQrVerifying(false);
    }
  };

  const handlePurchaseButtonClick = () => {
    if (!selectedOrder) return;
    const verified = verifiedOrders[selectedOrder.id];
    if (!verified) {
      // Automatically open QR scanner when clicking Proceed as Purchased without verification
      setQrVerifyError(null);
      setQrRetryKey((k) => k + 1);
      setQrScanOrderOpen(true);
      return;
    }
    handleProcessOrder(selectedOrder, 'PURCHASED', verified.verificationToken);
  };

  const handleProcessOrder = async (
    order: any,
    action: 'PURCHASED' | 'OUT_OF_STOCK' | 'CANCELLED',
    verificationToken?: string
  ) => {
    setProcessingOrder(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/store/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          action,
          verificationToken: action === 'PURCHASED' ? verificationToken : undefined,
          notes: orderNotes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to process order.');

      // Clear verification record for this processed order
      setVerifiedOrders((prev) => {
        const copy = { ...prev };
        delete copy[order.id];
        return copy;
      });
      closeOrderModal();

      if (action === 'PURCHASED') {
        setFeedback({
          type: 'success',
          text: `Order ${order.orderNumber} completed after QR verification! Wallet withdrawn & stock reduced.`,
        });
      } else if (action === 'CANCELLED') {
        setFeedback({
          type: 'success',
          text: json.refunded
            ? `Order ${order.orderNumber} cancelled! Refunded ₹${Number(json.refundedAmount).toFixed(2)} back to student wallet & restored stock.`
            : `Order ${order.orderNumber} cancelled (no wallet deduction had occurred).`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: json.refunded
            ? `Order ${order.orderNumber} marked Not in Stock & refunded ₹${Number(json.refundedAmount).toFixed(2)}.`
            : `Order ${order.orderNumber} marked as Not in Stock (no wallet deduction).`,
        });
      }
      if (order.status === 'PENDING') {
        setPendingOrders((prev) => {
          const next = prev.filter((o) => o.id !== order.id);
          onPendingCountChange?.(next.length);
          return next;
        });
      }
      void loadAll(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Order processing failed.' });
    } finally {
      setProcessingOrder(false);
    }
  };

  const handleCancelAndRefundProcessed = async (order: any) => {
    if (
      !confirm(
        `Cancel order ${order.orderNumber} and refund ₹${order.totalAmount.toFixed(2)} back to ${order.student?.fullName}'s wallet? Product stock will also be restored.`
      )
    ) {
      return;
    }
    await handleProcessOrder(order, 'CANCELLED');
  };

  const previewUrl = prodForm.imageUrl.trim()
    ? formatGoogleDriveDirectUrl(prodForm.imageUrl.trim(), 400) || prodForm.imageUrl.trim()
    : null;

  const isSelectedOrderVerified = selectedOrder
    ? Boolean(verifiedOrders[selectedOrder.id])
    : false;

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

      {/* SHARED ADVANCED FILTERED SEARCH BAR FOR ORDER PAGES */}
      {(activeSubTab === 'ORDERS_PENDING' || activeSubTab === 'ORDERS_PROCESSED') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by order #, student name, SPR ID, class, product, or note..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-600"
              />
              {orderSearch && (
                <button
                  type="button"
                  onClick={() => setOrderSearch('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAdvFilters((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition ${
                  showAdvFilters || hasActiveOrderFilters
                    ? 'bg-blue-50 border-blue-300 text-blue-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Advanced Filters</span>
              </button>

              {hasActiveOrderFilters && (
                <button
                  type="button"
                  onClick={clearOrderFilters}
                  className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {showAdvFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Class</label>
                <select
                  value={orderClassFilter}
                  onChange={(e) => setOrderClassFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                >
                  <option value="ALL">All Classes</option>
                  {availableOrderClasses.map((cls) => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              {activeSubTab === 'ORDERS_PENDING' ? (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">QR Status</label>
                  <select
                    value={orderQrFilter}
                    onChange={(e) => setOrderQrFilter(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                  >
                    <option value="ALL">All</option>
                    <option value="VERIFIED">QR Verified</option>
                    <option value="NOT_VERIFIED">Not Verified</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Status</label>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="PURCHASED">Purchased</option>
                    <option value="OUT_OF_STOCK">Not in Stock</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">From Date</label>
                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">To Date</label>
                <input
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => setOrderDateTo(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Min ₹</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={orderMinAmount}
                    onChange={(e) => setOrderMinAmount(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Max ₹</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={orderMaxAmount}
                    onChange={(e) => setOrderMaxAmount(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Sort By</label>
                <select
                  value={orderSort}
                  onChange={(e) => setOrderSort(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                >
                  <option value="FIFO">Oldest First (FIFO)</option>
                  <option value="NEWEST">Newest First</option>
                  <option value="AMOUNT_DESC">Amount: High → Low</option>
                  <option value="AMOUNT_ASC">Amount: Low → High</option>
                </select>
              </div>
            </div>
          )}

          <div className="text-[11px] font-semibold text-slate-500">
            {activeSubTab === 'ORDERS_PENDING'
              ? `Showing ${filteredPendingOrders.length} of ${pendingOrders.length} pending order request(s)`
              : `Showing ${filteredProcessedOrders.length} of ${processedOrders.length} proceeded order(s)`}
          </div>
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
                Purchases require scanning that student&apos;s ID card QR to verify identity &amp; withdraw funds. Out of Stock / Cancel require no QR scan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAll(false)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {filteredPendingOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {pendingOrders.length === 0
                ? 'No pending student order requests right now.'
                : 'No pending orders match your current search or filters.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredPendingOrders.map((order, idx) => {
                const isVerified = Boolean(verifiedOrders[order.id]);
                return (
                  <div
                    key={order.id}
                    onClick={() => openOrderModal(order)}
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
                          {isVerified && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black">
                              <Check className="w-3 h-3" />
                              <span>QR Verified</span>
                            </span>
                          )}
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
                          openOrderModal(order);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-white text-xs font-bold shadow-xs cursor-pointer flex items-center space-x-1.5 ${
                          isVerified
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        {isVerified && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{isVerified ? 'Verified • Confirm' : 'Proceed'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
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
                Completed purchases, out-of-stock responses, and cancelled/refunded orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAll(false)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {filteredProcessedOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {processedOrders.length === 0
                ? 'No processed orders yet.'
                : 'No proceeded orders match your current search or filters.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredProcessedOrders.map((order) => (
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
                      {order.status === 'PURCHASED' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 inline-flex items-center space-x-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Purchased</span>
                        </span>
                      )}
                      {order.status === 'OUT_OF_STOCK' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                          Not in Stock
                        </span>
                      )}
                      {order.status === 'CANCELLED' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-800">
                          Cancelled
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
                      {order.notes ? ` • ${order.notes}` : ''}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-sm font-black font-mono text-slate-900">
                      ₹{order.totalAmount.toFixed(2)}
                    </div>
                    {order.status === 'PURCHASED' && (
                      <button
                        type="button"
                        disabled={processingOrder}
                        onClick={() => handleCancelAndRefundProcessed(order)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Cancel &amp; Refund</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. PRODUCTS MANAGEMENT TAB (Single Add + Excel Bulk Add + Bulk Delete) */}
      {activeSubTab === 'PRODUCTS' && (
        <div className="space-y-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-subtle space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Store Product Catalog</h3>
                <p className="text-xs text-slate-500">
                  Add single products, bulk upload via Excel template, edit, hide/show, or bulk delete selected items.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel Template</span>
                </button>

                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk Upload Excel</span>
                </button>

                <button
                  type="button"
                  onClick={openAddProduct}
                  className="px-4 py-2 rounded-xl bg-madin-900 hover:bg-madin-950 text-white text-xs font-bold shadow flex items-center space-x-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Product</span>
                </button>
              </div>
            </div>

            {products.length > 0 && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={toggleSelectAllProducts}
                  className="inline-flex items-center space-x-1.5 font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  {allProductsSelected ? (
                    <CheckSquare className="w-4 h-4 text-blue-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>
                    {allProductsSelected
                      ? `Deselect All (${products.length})`
                      : `Select All (${products.length})`}
                  </span>
                </button>

                {selectedProductIds.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkDeleting}
                    onClick={handleBulkDeleteProducts}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center space-x-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {bulkDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Delete Selected ({selectedProductIds.length})</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {products.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No products added yet. Click &ldquo;Add Product&rdquo; or &ldquo;Bulk Upload Excel&rdquo; to publish items to the Student Store.
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {products.map((p) => {
                const isSelected = selectedProductIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`bg-white rounded-2xl border overflow-hidden shadow-subtle flex flex-col justify-between transition ${
                      isSelected
                        ? 'border-blue-600 ring-2 ring-blue-200'
                        : p.isVisible
                        ? 'border-slate-200'
                        : 'border-amber-300 bg-amber-50/30 opacity-80'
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

                        <button
                          type="button"
                          onClick={() => toggleSelectProduct(p.id)}
                          aria-label={`Select ${p.name}`}
                          className={`absolute top-2 right-2 w-7 h-7 rounded-lg flex items-center justify-center shadow cursor-pointer border transition ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white/90 text-slate-600 border-slate-300 hover:bg-white'
                          }`}
                        >
                          {isSelected ? <Check className="w-4 h-4" /> : null}
                        </button>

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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. DETAILED TOTALS & CALCULATIONS TAB */}
      {activeSubTab === 'TOTALS' && summary && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
              <div className="text-xs font-semibold text-slate-500">Cancelled / Refunded</div>
              <div className="text-2xl font-black font-mono text-slate-700 mt-1">
                ₹{Number(summary.refundedTotalAmount || 0).toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {summary.cancelledCount || 0} cancelled order(s)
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
                    <th className="py-3 px-4 text-right">Cancelled Units</th>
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
                      <td className="py-3 px-4 text-right font-mono text-slate-500">
                        {row.cancelledUnits || 0}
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
                  placeholder="Enter product name"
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
                    placeholder="0.00"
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
                    placeholder="Blank = unlimited"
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

      {/* MODAL: BULK EXCEL IMPORT PREVIEW */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBulkModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Bulk Product Upload Preview
                </h3>
                <p className="text-xs text-slate-500">
                  File: <span className="font-mono">{bulkFileName}</span> • {bulkRows.length} valid product(s) ready
                </p>
              </div>
              <button
                onClick={() => setBulkModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bulkParseErrors.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1 max-h-28 overflow-y-auto">
                <div className="font-bold">Skipped rows ({bulkParseErrors.length}):</div>
                {bulkParseErrors.map((err, i) => (
                  <div key={i} className="text-[11px]">• {err}</div>
                ))}
              </div>
            )}

            {bulkRows.length > 0 ? (
              <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                      <th className="py-2 px-3">Product Name</th>
                      <th className="py-2 px-3 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Stock</th>
                      <th className="py-2 px-3 text-center">Visible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-bold text-slate-800">{row.name}</td>
                        <td className="py-2 px-3 text-right font-mono">₹{row.price.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {row.stock === null ? 'Unlimited' : row.stock}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row.isVisible ? 'YES' : 'NO'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                No valid product rows found in the uploaded file.
              </div>
            )}

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkRows.length === 0 || bulkImporting}
                onClick={handleConfirmBulkImport}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
              >
                {bulkImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Import {bulkRows.length} Product(s)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PROCESS ORDER (WITH AUTO QR IDENTITY VERIFICATION FOR PURCHASE) */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeOrderModal}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {qrScanOrderOpen ? 'Verify Student Identity (ID Card QR)' : `Process Order ${selectedOrder.orderNumber}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedOrder.student?.fullName} ({selectedOrder.student?.sprStudentId})
                </p>
              </div>
              <button
                onClick={closeOrderModal}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {qrScanOrderOpen ? (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center space-x-2">
                  <QrCode className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>
                    Scan <strong>{selectedOrder.student?.fullName}</strong>&apos;s ID card QR code to verify identity before withdrawing <strong>₹{selectedOrder.totalAmount.toFixed(2)}</strong>.
                  </span>
                </div>

                {qrVerifyError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{qrVerifyError}</span>
                  </div>
                )}

                <FastQrScanner
                  key={qrRetryKey}
                  active={qrScanOrderOpen && !qrVerifying}
                  onScan={handleVerifyOrderQr}
                  verifying={qrVerifying}
                  verifyingLabel="Verifying student identity..."
                  allowImageUpload={true}
                  hintText="Scan the exact student's physical or digital ID card QR code."
                />

                <button
                  type="button"
                  onClick={() => {
                    setQrScanOrderOpen(false);
                    setQrVerifyError(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Back to Order Details
                </button>
              </div>
            ) : (
              <>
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

                <div className="space-y-2 max-h-52 overflow-y-auto">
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

                {/* Primary Purchase Action (Auto-opens QR scan; shows green checkmark once verified) */}
                <button
                  type="button"
                  disabled={processingOrder}
                  onClick={handlePurchaseButtonClick}
                  className={`w-full py-3 px-4 rounded-xl text-white text-xs font-black shadow flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer transition ${
                    isSelectedOrderVerified
                      ? 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-300'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {processingOrder ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isSelectedOrderVerified ? (
                    <span className="w-5 h-5 rounded-full bg-white text-emerald-700 flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  ) : (
                    <QrCode className="w-4 h-4" />
                  )}
                  <span>
                    {isSelectedOrderVerified
                      ? 'Verified — Confirm Purchase & Withdraw'
                      : 'Proceed as Purchased (Scan QR)'}
                  </span>
                </button>

                {/* Non-Purchase Actions (No QR verification required) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={processingOrder}
                    onClick={() => handleProcessOrder(selectedOrder, 'OUT_OF_STOCK')}
                    className="py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-black flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>It is Not in Stock</span>
                  </button>

                  <button
                    type="button"
                    disabled={processingOrder}
                    onClick={() => handleProcessOrder(selectedOrder, 'CANCELLED')}
                    className="py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-black flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Cancel Order</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
