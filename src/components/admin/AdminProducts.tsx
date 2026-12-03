'use client';
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { uploadImage } from '@/lib/supabase/storage';
import type { Category, Product } from '@/lib/types';

interface AdminProductsProps {
  products: Product[];
  categories: Category[];
  token: string | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const emptyForm = {
  name: '',
  price: '',
  compare_at_price: '',
  category: 'Necklaces',
  sku: '',
  stock: '25',
  low_stock_threshold: '5',
  image: '',
  galleryText: '',
  material: '18k Gold Plated Brass',
  weight: '12g',
  dimensions: 'Standard Fit',
  description: '',
  is_featured: false,
  is_bestseller: false,
  is_active: true,
};

export default function AdminProducts({
  products,
  categories,
  token,
  onRefresh,
  onToast,
}: AdminProductsProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Category quick create
  const [newCatName, setNewCatName] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (catFilter !== 'All' && p.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [products, catFilter, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      compare_at_price: p.compare_at_price ? String(p.compare_at_price) : '',
      category: p.category || 'Uncategorized',
      sku: p.sku || '',
      stock: String(p.stock ?? 25),
      low_stock_threshold: String(p.low_stock_threshold ?? 5),
      image: p.image || '',
      galleryText: (p.images || []).join('\n'),
      material: p.material || '',
      weight: p.weight || '',
      dimensions: p.dimensions || '',
      description: p.description || '',
      is_featured: Boolean(p.is_featured),
      is_bestseller: Boolean(p.is_bestseller),
      is_active: p.is_active !== false,
    });
    setImageFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      let imageUrl = form.image.trim();
      if (imageFile) {
        const up = await uploadImage(imageFile, 'product-asset', token);
        if (up.error) {
          onToast(up.error, 'error');
          return;
        }
        if (up.url) imageUrl = up.url;
      }

      const gallery = form.galleryText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        ...(editingId ? { id: editingId } : {}),
        name: form.name.trim(),
        price: Number(form.price),
        compare_at_price: form.compare_at_price ? Number(form.compare_at_price) : null,
        category: form.category.trim() || 'Uncategorized',
        sku: form.sku.trim() || null,
        stock: Number(form.stock || 0),
        low_stock_threshold: Number(form.low_stock_threshold || 5),
        image: imageUrl,
        images: gallery,
        material: form.material.trim(),
        weight: form.weight.trim(),
        dimensions: form.dimensions.trim(),
        description: form.description.trim(),
        is_featured: form.is_featured,
        is_bestseller: form.is_bestseller,
        is_active: form.is_active,
      };

      const res = await fetch('/api/products', {
        method: editingId ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || 'Failed to save product', 'error');
      } else {
        onToast(editingId ? 'Product updated' : 'New product published');
        setModalOpen(false);
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const quickAdjustStock = async (p: Product, delta: number) => {
    if (!token) return;
    const nextStock = Math.max(0, p.stock + delta);
    const res = await fetch('/api/products', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: p.id, stock: nextStock }),
    });
    if (res.ok) {
      onToast(`${p.name} stock updated to ${nextStock}`, 'info');
      await onRefresh();
    }
  };

  const handleDelete = async (p: Product) => {
    if (!token) return;
    if (!window.confirm(`Delete "${p.name}" from catalog?`)) return;
    const res = await fetch(`/api/products?id=${encodeURIComponent(p.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Product deleted');
      await onRefresh();
    } else {
      const json = await res.json();
      onToast(json.error || 'Could not delete product', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newCatName.trim()) return;
    setAddingCat(true);
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || 'Failed to add category', 'error');
      } else {
        onToast(`Category "${json.name}" created`);
        setNewCatName('');
        await onRefresh();
      }
    } finally {
      setAddingCat(false);
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!token) return;
    if (!window.confirm(`Delete category "${name}"?`)) return;
    const res = await fetch(`/api/admin/categories?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast('Category removed');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-3xl text-primary">Catalog &amp; Inventory</h2>
          <p className="text-sm text-secondary">Create pieces, manage stock thresholds, gallery photos, and categories.</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4" /> Add Product
        </Button>
      </div>

      {/* Category Strip */}
      <div className="bg-white p-5 rounded-2xl border border-blush/30 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="font-heading text-lg text-primary">Categories</h3>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              placeholder="New category name..."
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="bg-ivory border border-blush/40 rounded-xl px-3.5 py-1.5 text-sm focus:outline-none focus:border-gold"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={addingCat}>
              Add
            </Button>
          </form>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCatFilter('All')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              catFilter === 'All' ? 'bg-gold text-white' : 'bg-ivory text-secondary hover:text-primary'
            }`}
          >
            All ({products.length})
          </button>
          {categories.map((c) => (
            <span
              key={c.id}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
                catFilter === c.name ? 'bg-gold text-white' : 'bg-ivory text-secondary'
              }`}
            >
              <button type="button" onClick={() => setCatFilter(c.name)} className="cursor-pointer">
                {c.name}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCategory(c.id, c.name)}
                aria-label={`Delete ${c.name}`}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-secondary absolute left-3.5 top-3.5" />
        <input
          type="text"
          placeholder="Search product name or SKU..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-gold"
        />
      </div>

      {/* Product Rows */}
      <div className="space-y-3">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="bg-white border border-blush/30 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl overflow-hidden relative bg-blush/20 flex-shrink-0">
                {p.image && <Image src={p.image} alt={p.name} fill className="object-cover" sizes="64px" />}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-heading text-lg font-semibold text-primary">{p.name}</p>
                  {!p.is_active && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Hidden</span>
                  )}
                  {p.is_featured && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/15 text-gold font-semibold">Featured</span>
                  )}
                  {p.is_bestseller && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-lavender/50 text-primary font-semibold">Bestseller</span>
                  )}
                </div>
                <p className="text-sm text-secondary">
                  ₹{p.price.toLocaleString()} • {p.category} {p.sku ? `• ${p.sku}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 bg-ivory px-3 py-1.5 rounded-xl border border-blush/30 text-xs">
                <span className="text-secondary mr-1">Stock:</span>
                <button
                  type="button"
                  onClick={() => quickAdjustStock(p, -1)}
                  className="w-6 h-6 rounded bg-white border border-gray-200 hover:border-gold cursor-pointer"
                >
                  -
                </button>
                <span
                  className={`font-semibold w-8 text-center ${
                    p.stock <= (p.low_stock_threshold ?? 5) ? 'text-red-600' : 'text-primary'
                  }`}
                >
                  {p.stock}
                </span>
                <button
                  type="button"
                  onClick={() => quickAdjustStock(p, 1)}
                  className="w-6 h-6 rounded bg-white border border-gray-200 hover:border-gold cursor-pointer"
                >
                  +
                </button>
              </div>

              <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </Button>
              <Button size="sm" variant="danger" onClick={() => handleDelete(p)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-blush/30 space-y-4"
          >
            <div className="flex justify-between items-center border-b border-blush/20 pb-3">
              <h3 id="product-modal-title" className="font-heading text-2xl text-primary">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close product modal"
                className="p-2 rounded-xl border border-gray-200 text-secondary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Product Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <div>
                <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5 font-medium">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full bg-white border border-gray-200 rounded-[12px] px-4 py-3 text-sm focus:outline-none focus:border-gold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                  <option value="Uncategorized">Uncategorized</option>
                </select>
              </div>
              <Input
                label="Price (₹)"
                type="number"
                required
                min={1}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
              <Input
                label="Compare-At Price (₹ optional)"
                type="number"
                min={0}
                value={form.compare_at_price}
                onChange={(e) => setForm({ ...form, compare_at_price: e.target.value })}
              />
              <Input
                label="SKU"
                placeholder="VLR-NCK-010"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Stock"
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
                <Input
                  label="Low Alert"
                  type="number"
                  min={0}
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Material"
                value={form.material}
                onChange={(e) => setForm({ ...form, material: e.target.value })}
              />
              <Input
                label="Weight"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
              />
              <Input
                label="Dimensions"
                value={form.dimensions}
                onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Input
                label="Primary Image URL (or upload file below)"
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                placeholder="https://... or /brand/product-one.png"
              />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="text-xs text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-gold/15 file:text-primary"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5 font-medium">
                Gallery Image URLs (one per line)
              </label>
              <textarea
                value={form.galleryText}
                onChange={(e) => setForm({ ...form, galleryText: e.target.value })}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm h-20 resize-none focus:outline-none focus:border-gold"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-secondary mb-1.5 font-medium">
                Description
              </label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm h-24 resize-none focus:outline-none focus:border-gold"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="accent-gold w-4 h-4"
                />
                Visible in Store
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                  className="accent-gold w-4 h-4"
                />
                Featured Collection
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_bestseller}
                  onChange={(e) => setForm({ ...form, is_bestseller: e.target.checked })}
                  className="accent-gold w-4 h-4"
                />
                Best Seller Badge
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-blush/20">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Product'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
