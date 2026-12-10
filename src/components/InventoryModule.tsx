import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Edit3,
  Minus,
  Plus,
  Search,
  Trash2,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { INDIA_HUB_PRESETS } from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { INVENTORY_CATEGORIES, InventoryCategory, InventoryItem } from '../types';
import { ConfirmModal } from './ConfirmModal';

export function InventoryModule() {
  const {
    warehouses,
    inventory,
    createWarehouse,
    createInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
  } = useOperations();
  const { canManageInventory } = useAuth();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [warehouseFilter, setWarehouseFilter] = useState('All');

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Food and Drinking Water');
  const [availableQty, setAvailableQty] = useState('100');
  const [unit, setUnit] = useState('units');
  const [warehouseId, setWarehouseId] = useState('');
  const [minThreshold, setMinThreshold] = useState('50');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [whModalOpen, setWhModalOpen] = useState(false);
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whLocation, setWhLocation] = useState('');
  const [whLat, setWhLat] = useState('13.0827');
  const [whLng, setWhLng] = useState('80.2707');
  const [whCapacity, setWhCapacity] = useState('25000');

  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    return inventory.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.warehouseName.toLowerCase().includes(q);
      const matchCat = categoryFilter === 'All' || item.category === categoryFilter;
      const matchWh = warehouseFilter === 'All' || item.warehouseId === warehouseFilter;
      return matchSearch && matchCat && matchWh;
    });
  }, [inventory, search, categoryFilter, warehouseFilter]);

  const alerts = useMemo(() => {
    const lowStock = inventory.filter((i) => i.availableQty <= i.minThreshold);
    const now = new Date('2026-12-10T00:00:00Z').getTime();
    const soonMs = 45 * 24 * 60 * 60 * 1000;
    const expiring = inventory.filter((i) => {
      if (!i.expiryDate) return false;
      const t = new Date(i.expiryDate).getTime();
      return Number.isFinite(t) && t - now <= soonMs;
    });
    return { lowStock, expiring };
  }, [inventory]);

  const openCreateModal = () => {
    setEditingItem(null);
    setName('');
    setCategory('Food and Drinking Water');
    setAvailableQty('200');
    setUnit('units');
    setWarehouseId(warehouses[0]?.id || '');
    setMinThreshold('50');
    setExpiryDate('');
    setFormError(null);
    setItemModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setAvailableQty(String(item.availableQty));
    setUnit(item.unit);
    setWarehouseId(item.warehouseId);
    setMinThreshold(String(item.minThreshold));
    setExpiryDate(item.expiryDate || '');
    setFormError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const qty = Math.round(Number(availableQty));
    const thresh = Math.round(Number(minThreshold));
    if (qty < 0 || thresh < 0) {
      setFormError('Stock quantities and thresholds cannot be negative.');
      return;
    }
    const wh = warehouses.find((w) => w.id === warehouseId) || warehouses[0];
    if (!wh) {
      setFormError('Register a warehouse first before adding inventory.');
      return;
    }
    if (name.trim().length < 2) {
      setFormError('Item name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await updateInventoryItem(editingItem.id, {
          name: name.trim(),
          category,
          availableQty: qty,
          unit: unit.trim() || 'units',
          minThreshold: thresh,
          ...(expiryDate ? { expiryDate } : {}),
        });
      } else {
        await createInventoryItem({
          name: name.trim(),
          category,
          availableQty: qty,
          reservedQty: 0,
          unit: unit.trim() || 'units',
          warehouseId: wh.id,
          warehouseName: wh.name,
          minThreshold: thresh,
          ...(expiryDate ? { expiryDate } : {}),
          isDemo: false,
        });
      }
      setItemModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save inventory item.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (item: InventoryItem, delta: number) => {
    setStockError(null);
    const nextQty = item.availableQty + delta;
    if (nextQty < 0) {
      setStockError(`Blocked negative stock on "${item.name}". Available stock cannot drop below 0.`);
      return;
    }
    await updateInventoryItem(item.id, { availableQty: nextQty });
  };

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (whName.trim().length < 2 || whCode.trim().length < 2) return;
    await createWarehouse({
      name: whName.trim(),
      code: whCode.trim().toUpperCase(),
      locationName: whLocation.trim() || whName.trim(),
      lat: Number(whLat) || 13.0827,
      lng: Number(whLng) || 80.2707,
      capacityUnits: Math.max(100, Math.round(Number(whCapacity) || 20000)),
      status: 'Operational',
      isDemo: false,
    });
    setWhModalOpen(false);
    setWhName('');
    setWhCode('');
    setWhLocation('');
    setWhLat('13.0827');
    setWhLng('80.2707');
  };

  return (
    <div className="space-y-4">
      {/* Warehouse Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {warehouses.map((wh) => {
          const whItems = inventory.filter((i) => i.warehouseId === wh.id);
          const totalAvail = whItems.reduce((s, i) => s + i.availableQty, 0);
          const totalResv = whItems.reduce((s, i) => s + i.reservedQty, 0);
          return (
            <div key={wh.id} className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <WarehouseIcon className="w-4 h-4 text-green-400" />
                  <span>{wh.name}</span>
                </div>
                <span className="font-mono text-xs text-slate-400">{wh.code}</span>
              </div>
              <div className="text-xs text-slate-400">{wh.locationName} · {wh.status}</div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div>
                  <span className="text-slate-400">Available: </span>
                  <span className="font-mono tabular-nums text-green-400 font-semibold">{totalAvail.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-400">Reserved: </span>
                  <span className="font-mono tabular-nums text-yellow-300 font-semibold">{totalResv.toLocaleString()}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Low Stock & Expiry Alerts */}
      {(alerts.lowStock.length > 0 || alerts.expiring.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts.lowStock.length > 0 && (
            <div className="bg-orange-500/10 border border-orange-500/40 rounded-lg p-3 text-xs text-orange-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Low Stock Threshold Alerts ({alerts.lowStock.length})</div>
                <div className="text-orange-300/90 mt-0.5">
                  {alerts.lowStock.map((i) => `${i.name} (${i.availableQty}/${i.minThreshold})`).join(' · ')}
                </div>
              </div>
            </div>
          )}
          {alerts.expiring.length > 0 && (
            <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-3 text-xs text-red-200 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Near-Expiry Inventory ({alerts.expiring.length})</div>
                <div className="text-red-300/90 mt-0.5">
                  {alerts.expiring.map((i) => `${i.name} (Exp ${i.expiryDate})`).join(' · ')}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {stockError && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-lg px-4 py-2.5 text-xs text-red-300">
          {stockError}
        </div>
      )}

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search supplies or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-100"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="All">All Categories</option>
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            aria-label="Filter by warehouse"
            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="All">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        {canManageInventory && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWhModalOpen(true)}
              className="px-3 py-2 rounded-md border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              Add Warehouse
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Inventory
            </button>
          </div>
        )}
      </div>

      {/* Inventory Table */}
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-slate-900/50">
                <th className="py-3 px-4">Item ID / Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Warehouse</th>
                <th className="py-3 px-4 text-right">Available</th>
                <th className="py-3 px-4 text-right">Reserved</th>
                <th className="py-3 px-4 text-right">Min Threshold</th>
                <th className="py-3 px-4">Expiry</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredItems.map((item) => {
                const isLow = item.availableQty <= item.minThreshold;
                return (
                  <tr key={item.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono text-cyan-400">{item.id}</div>
                      <div className="font-medium text-slate-100">{item.name}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{item.category}</td>
                    <td className="py-3 px-4 text-slate-300">{item.warehouseName}</td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${isLow ? 'text-orange-400' : 'text-green-400'}`}>
                      {item.availableQty.toLocaleString()} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-yellow-300">
                      {item.reservedQty.toLocaleString()} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                      {item.minThreshold.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">{item.expiryDate || 'N/A'}</td>
                    <td className="py-3 px-4 text-right">
                      {canManageInventory && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(item, 50)}
                            className="p-1.5 rounded text-green-400 hover:bg-green-500/15"
                            title="Restock +50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(item, -50)}
                            className="p-1.5 rounded text-orange-400 hover:bg-orange-500/15"
                            title="Deduct -50"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded text-slate-300 hover:bg-slate-800"
                            title="Edit Item"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                            title="Remove Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No inventory records match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Inventory Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveItem(e)}
            className="w-full max-w-lg bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                {editingItem ? 'Edit Inventory Record' : 'Add Relief Inventory'}
              </h3>
              <button type="button" onClick={() => setItemModalOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-400">{formError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                >
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Warehouse</label>
                <select
                  value={warehouseId}
                  disabled={Boolean(editingItem)}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100 disabled:opacity-60"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Available Quantity</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={availableQty}
                  onChange={(e) => setAvailableQty(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Min Stock Threshold</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={minThreshold}
                  onChange={(e) => setMinThreshold(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Warehouse Modal */}
      {whModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleCreateWarehouse(e)}
            className="w-full max-w-md bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-100">Register Relief Warehouse</h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Quick-Fill India Hub Startpoint (Optional)</label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const hub = INDIA_HUB_PRESETS.find((h) => h.id === e.target.value);
                  if (!hub) return;
                  setWhName(hub.name);
                  setWhCode(hub.code);
                  setWhLocation(hub.locationName);
                  setWhLat(String(hub.lat));
                  setWhLng(String(hub.lng));
                }}
                className="w-full bg-slate-900 border border-cyan-500/30 rounded px-3 py-2 text-xs text-cyan-200"
              >
                <option value="">Custom warehouse or pick an India hub...</option>
                {INDIA_HUB_PRESETS.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.city}, {hub.state} — {hub.code}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              placeholder="Warehouse Name"
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
            />
            <input
              type="text"
              required
              placeholder="Code (e.g. WH-IN-04)"
              value={whCode}
              onChange={(e) => setWhCode(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
            />
            <input
              type="text"
              required
              placeholder="Location Name (e.g. Chennai, India)"
              value={whLocation}
              onChange={(e) => setWhLocation(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={whLat}
                  onChange={(e) => setWhLat(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={whLng}
                  onChange={(e) => setWhLng(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>
            <input
              type="number"
              min={100}
              required
              placeholder="Capacity Units"
              value={whCapacity}
              onChange={(e) => setWhCapacity(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWhModalOpen(false)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold"
              >
                Save Warehouse
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Inventory Record"
        description={`Remove "${deleteTarget?.name}" from ${deleteTarget?.warehouseName}?`}
        confirmLabel="Remove Item"
        busy={deleting}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteInventoryItem(deleteTarget.id);
            setDeleteTarget(null);
          } finally {
            setDeleting(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
