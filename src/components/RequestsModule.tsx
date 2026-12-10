import React, { useMemo, useState } from 'react';
import {
  Check,
  Cpu,
  Edit3,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { INDIA_HUB_PRESETS } from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import {
  EmergencyRequest,
  INVENTORY_CATEGORIES,
  InventoryCategory,
  RequestStatus,
  SeverityLevel,
} from '../types';
import { ConfirmModal } from './ConfirmModal';

function estimateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export function RequestsModule() {
  const {
    disasters,
    requests,
    warehouses,
    inventory,
    vehicles,
    createRequest,
    updateRequest,
    deleteRequest,
    createMission,
    approveAndReserveMission,
  } = useOperations();
  const { canManageDisasters } = useAuth();

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [disasterId, setDisasterId] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [organization, setOrganization] = useState('');
  const [locationName, setLocationName] = useState('');
  const [lat, setLat] = useState('13.0827');
  const [lng, setLng] = useState('80.2707');
  const [emergencyType, setEmergencyType] = useState('');
  const [affectedPeople, setAffectedPeople] = useState('150');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [supplyName, setSupplyName] = useState('Potable Drinking Water (20L Jerrycans)');
  const [supplyCat, setSupplyCat] = useState<InventoryCategory>('Food and Drinking Water');
  const [supplyQty, setSupplyQty] = useState('80');
  const [scoringAi, setScoringAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<EmergencyRequest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [assignTarget, setAssignTarget] = useState<EmergencyRequest | null>(null);
  const [assignWhId, setAssignWhId] = useState('');
  const [assignVehId, setAssignVehId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const filteredRequests = useMemo(() => {
    return requests
      .filter((r) => {
        const q = search.trim().toLowerCase();
        const matchesSearch =
          !q ||
          r.id.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q) ||
          r.organization.toLowerCase().includes(q) ||
          r.locationName.toLowerCase().includes(q) ||
          r.emergencyType.toLowerCase().includes(q);
        const matchesSev = severityFilter === 'All' || r.severity === severityFilter;
        const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
        return matchesSearch && matchesSev && matchesStatus;
      })
      .sort((a, b) =>
        sortOrder === 'desc' ? b.priorityScore - a.priorityScore : a.priorityScore - b.priorityScore
      );
  }, [requests, search, severityFilter, statusFilter, sortOrder]);

  const openCreateForm = () => {
    setEditingId(null);
    setDisasterId(disasters[0]?.id || '');
    setRequesterName('');
    setOrganization('');
    setLocationName('');
    setLat('13.0827');
    setLng('80.2707');
    setEmergencyType('Emergency Supply Delivery');
    setAffectedPeople('150');
    setSeverity('High');
    setSupplyName('Potable Drinking Water (20L Jerrycans)');
    setSupplyCat('Food and Drinking Water');
    setSupplyQty('80');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (r: EmergencyRequest) => {
    setEditingId(r.id);
    setDisasterId(r.disasterId);
    setRequesterName(r.requesterName);
    setOrganization(r.organization);
    setLocationName(r.locationName);
    setLat(String(r.lat));
    setLng(String(r.lng));
    setEmergencyType(r.emergencyType);
    setAffectedPeople(String(r.affectedPeople));
    setSeverity(r.severity);
    const first = r.requiredSupplies[0];
    setSupplyName(first?.itemName || 'Potable Drinking Water');
    setSupplyCat(first?.category || 'Food and Drinking Water');
    setSupplyQty(String(first?.quantity || 50));
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosenDisasterId = disasterId || disasters[0]?.id;
    if (!chosenDisasterId) {
      setFormError('Create or load a disaster event before logging emergency requests.');
      return;
    }
    if (requesterName.trim().length < 2 || organization.trim().length < 2 || locationName.trim().length < 2) {
      setFormError('Requester, organization, and location name are required.');
      return;
    }
    const people = Math.max(1, Math.round(Number(affectedPeople) || 1));
    const qty = Math.max(1, Math.round(Number(supplyQty) || 1));
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      setFormError('Valid latitude and longitude coordinates are required.');
      return;
    }

    setSaving(true);
    try {
      // Request Gemini AI priority scoring on creation
      let score = severity === 'Critical' ? 92 : severity === 'High' ? 78 : severity === 'Medium' ? 56 : 34;
      let reason = 'Baseline priority computed from severity and affected population.';
      try {
        setScoringAi(true);
        const aiResp = await fetch('/api/ai/priority-score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            emergencyType,
            affectedPeople: people,
            severity,
            requiredSupplies: [{ itemName: supplyName, category: supplyCat, quantity: qty }],
            availableInventoryCount: inventory.reduce((s, i) => s + i.availableQty, 0),
          }),
        });
        if (aiResp.ok) {
          const scored = (await aiResp.json()) as { priorityScore: number; reason: string };
          if (typeof scored.priorityScore === 'number') score = Math.round(scored.priorityScore);
          if (scored.reason) reason = scored.reason;
        }
      } catch {
        // fallback baseline score
      } finally {
        setScoringAi(false);
      }

      if (editingId) {
        await updateRequest(editingId, {
          requesterName: requesterName.trim(),
          organization: organization.trim(),
          locationName: locationName.trim(),
          lat: parsedLat,
          lng: parsedLng,
          emergencyType: emergencyType.trim(),
          affectedPeople: people,
          severity,
          priorityScore: score,
          aiPriorityReason: reason,
          requiredSupplies: [{ itemName: supplyName.trim(), category: supplyCat, quantity: qty }],
        });
      } else {
        await createRequest({
          disasterId: chosenDisasterId,
          requesterName: requesterName.trim(),
          organization: organization.trim(),
          locationName: locationName.trim(),
          lat: parsedLat,
          lng: parsedLng,
          emergencyType: emergencyType.trim(),
          affectedPeople: people,
          requiredSupplies: [{ itemName: supplyName.trim(), category: supplyCat, quantity: qty }],
          severity,
          priorityScore: score,
          aiPriorityReason: reason,
          overriddenPriority: 'None',
          status: 'Pending',
          isDemo: false,
        });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save request.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecalculateAiScore = async (reqItem: EmergencyRequest) => {
    try {
      const resp = await fetch('/api/ai/priority-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: reqItem.id,
          emergencyType: reqItem.emergencyType,
          affectedPeople: reqItem.affectedPeople,
          severity: reqItem.severity,
          requiredSupplies: reqItem.requiredSupplies,
        }),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { priorityScore: number; reason: string };
      await updateRequest(reqItem.id, {
        priorityScore: Math.max(0, Math.min(100, Math.round(data.priorityScore))),
        aiPriorityReason: data.reason,
      });
    } catch {
      // silent
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRequest(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleAssignMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    const matchedWh = warehouses.find((w) => w.id === assignWhId);
    const matchedIndiaHub = INDIA_HUB_PRESETS.find((h) => h.id === assignWhId);
    const origin = matchedWh || matchedIndiaHub || warehouses[0] || INDIA_HUB_PRESETS[0];
    if (!origin) return;
    const veh = vehicles.find((v) => v.id === assignVehId);

    setAssigning(true);
    try {
      // Match required supply categories to available items in selected warehouse
      const allocated = assignTarget.requiredSupplies
        .map((reqSup) => {
          const match =
            inventory.find(
              (inv) => inv.warehouseId === origin.id && inv.category === reqSup.category && inv.availableQty > 0
            ) ||
            inventory.find((inv) => inv.category === reqSup.category && inv.availableQty > 0);
          if (!match) return null;
          const qty = Math.min(match.availableQty, reqSup.quantity);
          if (qty <= 0) return null;
          return {
            inventoryItemId: match.id,
            itemName: match.name,
            category: match.category,
            quantity: qty,
            unit: match.unit,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const distKm = Math.max(1.2, estimateDistanceKm(origin.lat, origin.lng, assignTarget.lat, assignTarget.lng));
      const etaMin = Math.max(8, Math.round((distKm / 45) * 60));

      const missionId = await createMission({
        requestId: assignTarget.id,
        disasterId: assignTarget.disasterId,
        vehicleId: veh?.id || '',
        vehicleCallsign: veh?.callsign || 'Pending Fleet Assignment',
        driverName: veh?.driverName || 'Pending Assignment',
        originWarehouseId: origin.id,
        originWarehouseName: origin.name,
        originLat: origin.lat,
        originLng: origin.lng,
        destinationName: assignTarget.locationName,
        destinationLat: assignTarget.lat,
        destinationLng: assignTarget.lng,
        allocatedSupplies: allocated,
        routeSummary: `${origin.name} -> ${assignTarget.locationName}`,
        routeDistanceKm: distKm,
        estimatedMinutes: etaMin,
        routeVerifiedNote: 'Assigned manually by coordinator; verify corridor hazards before departure.',
        priority:
          assignTarget.overriddenPriority && assignTarget.overriddenPriority !== 'None'
            ? assignTarget.overriddenPriority
            : assignTarget.severity,
        status: 'Awaiting Approval',
        aiPlanSummary: 'Coordinator-assigned relief mission awaiting explicit dispatch approval.',
        isDemo: false,
      });

      await updateRequest(assignTarget.id, {
        status: 'Approved',
        assignedMissionId: missionId,
      });
      await approveAndReserveMission(missionId);
      setAssignTarget(null);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search ID, requester, sector..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter by severity"
            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Assigned">Assigned</option>
            <option value="In Transit">In Transit</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Rejected">Rejected</option>
          </select>
          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
            className="px-3 py-1.5 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            Priority: {sortOrder === 'desc' ? 'Highest First' : 'Lowest First'}
          </button>
        </div>

        {canManageDisasters && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Emergency Request
          </button>
        )}
      </div>

      {/* Request Form Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveRequest(e)}
            className="w-full max-w-xl bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                {editingId ? `Edit Request ${editingId}` : 'Create Emergency Request'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-400">{formError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Linked Disaster</label>
                <select
                  value={disasterId}
                  onChange={(e) => setDisasterId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                >
                  {disasters.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Severity Level</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Requester Name</label>
                <input
                  type="text"
                  required
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Organization</label>
                <input
                  type="text"
                  required
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Quick-Fill India Location (Optional)</label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const hub = INDIA_HUB_PRESETS.find((h) => h.id === e.target.value);
                    if (!hub) return;
                    setLocationName(`${hub.city}, ${hub.state}, India`);
                    setLat(String(hub.lat));
                    setLng(String(hub.lng));
                  }}
                  className="w-full bg-slate-900 border border-cyan-500/30 rounded px-3 py-2 text-xs text-cyan-200"
                >
                  <option value="">Custom coordinates or choose an Indian city...</option>
                  {INDIA_HUB_PRESETS.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.city}, {hub.state} ({hub.lat.toFixed(2)}, {hub.lng.toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Geographic Location Name</label>
                <input
                  type="text"
                  required
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Emergency Type</label>
                <input
                  type="text"
                  required
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Affected People</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={affectedPeople}
                  onChange={(e) => setAffectedPeople(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Supply Category</label>
                <select
                  value={supplyCat}
                  onChange={(e) => setSupplyCat(e.target.value as InventoryCategory)}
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
                <label className="block text-xs text-slate-400 mb-1">Required Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={supplyQty}
                  onChange={(e) => setSupplyQty(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Required Item Name</label>
                <input
                  type="text"
                  required
                  value={supplyName}
                  onChange={(e) => setSupplyName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 disabled:opacity-50"
              >
                {scoringAi ? 'Scoring with Gemini...' : saving ? 'Saving...' : 'Save Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign to Relief Mission Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleAssignMission(e)}
            className="w-full max-w-md bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-100">Assign Relief Mission</h3>
            <p className="text-xs text-slate-400">
              Creates a mission for <strong className="text-slate-200">{assignTarget.locationName}</strong>, reserves matching stock, and marks the request assigned.
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Origin Startpoint (Warehouse or India Hub)</label>
              <select
                value={assignWhId}
                onChange={(e) => setAssignWhId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                {warehouses.length > 0 && (
                  <optgroup label="Registered Warehouses">
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="India Startpoint Hubs">
                  {INDIA_HUB_PRESETS.filter((h) => !warehouses.some((w) => w.id === h.id)).map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.city} — {hub.name} ({hub.code})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Assign Vehicle</label>
              <select
                value={assignVehId}
                onChange={(e) => setAssignVehId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                <option value="">Auto-Select Available / Assign Later</option>
                {vehicles
                  .filter((v) => v.status === 'Available')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.callsign} — {v.vehicleType} ({v.capacityKg}kg)
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assigning}
                className="px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 disabled:opacity-50"
              >
                {assigning ? 'Reserving & Creating...' : 'Approve & Create Mission'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Requests Data Table */}
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-slate-900/50">
                <th className="py-3 px-4">ID / Sector</th>
                <th className="py-3 px-4">Requester / Type</th>
                <th className="py-3 px-4 text-right">People</th>
                <th className="py-3 px-4">Required Supplies</th>
                <th className="py-3 px-4 text-right">AI Priority</th>
                <th className="py-3 px-4">Severity / Override</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredRequests.map((req) => (
                <tr key={req.id} className="hover:bg-slate-900/40 transition-colors">
                  <td className="py-3 px-4 align-top">
                    <div className="font-mono text-cyan-400">{req.id}</div>
                    <div className="font-medium text-slate-100">{req.locationName}</div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="text-slate-100 font-medium">{req.organization}</div>
                    <div className="text-slate-400">
                      {req.requesterName} · {req.emergencyType}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-slate-100">
                    {req.affectedPeople.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="space-y-0.5 text-slate-300">
                      {req.requiredSupplies.map((s, idx) => (
                        <div key={idx}>
                          <span className="font-mono tabular-nums text-yellow-300">{s.quantity}x</span> {s.itemName}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top text-right">
                    <div className="inline-flex items-center gap-1.5 font-mono tabular-nums font-bold text-cyan-300">
                      <span>{req.priorityScore}/100</span>
                      {canManageDisasters && (
                        <button
                          type="button"
                          onClick={() => void handleRecalculateAiScore(req)}
                          title="Recalculate AI score with Gemini"
                          className="p-1 text-slate-400 hover:text-cyan-300"
                        >
                          <Cpu className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {req.aiPriorityReason && (
                      <div className="text-[11px] text-slate-400 max-w-[200px] ml-auto text-right line-clamp-2">
                        {req.aiPriorityReason}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 align-top space-y-1">
                    <div
                      className={`font-semibold ${
                        req.severity === 'Critical'
                          ? 'text-red-400'
                          : req.severity === 'High'
                            ? 'text-orange-400'
                            : req.severity === 'Medium'
                              ? 'text-yellow-300'
                              : 'text-green-400'
                      }`}
                    >
                      {req.severity}
                    </div>
                    {canManageDisasters && (
                      <select
                        value={req.overriddenPriority || 'None'}
                        onChange={(e) =>
                          void updateRequest(req.id, {
                            overriddenPriority: e.target.value as EmergencyRequest['overriddenPriority'],
                            ...(e.target.value !== 'None' ? { severity: e.target.value as SeverityLevel } : {}),
                          })
                        }
                        aria-label={`Override priority for ${req.id}`}
                        className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        <option value="None">AI Default</option>
                        <option value="Critical">Override: Critical</option>
                        <option value="High">Override: High</option>
                        <option value="Medium">Override: Medium</option>
                        <option value="Low">Override: Low</option>
                      </select>
                    )}
                  </td>
                  <td className="py-3 px-4 align-top">
                    {canManageDisasters ? (
                      <select
                        value={req.status}
                        onChange={(e) => void updateRequest(req.id, { status: e.target.value as RequestStatus })}
                        aria-label={`Status for ${req.id}`}
                        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Assigned">Assigned</option>
                        <option value="In Transit">In Transit</option>
                        <option value="Fulfilled">Fulfilled</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    ) : (
                      <span className="text-slate-200">{req.status}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 align-top text-right">
                    {canManageDisasters && (
                      <div className="inline-flex items-center gap-1">
                        {(req.status === 'Pending' || req.status === 'Approved') && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(req);
                              setAssignWhId(warehouses[0]?.id || INDIA_HUB_PRESETS[0].id);
                              setAssignVehId(vehicles.find((v) => v.status === 'Available')?.id || '');
                            }}
                            className="p-1.5 rounded text-yellow-300 hover:bg-yellow-400/15"
                            title="Assign to Relief Mission"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {req.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => void updateRequest(req.id, { status: 'Approved' })}
                            className="p-1.5 rounded text-green-400 hover:bg-green-500/15"
                            title="Approve Request"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditForm(req)}
                          className="p-1.5 rounded text-slate-300 hover:bg-slate-800"
                          title="Edit Request"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(req)}
                          className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                          title="Delete Request"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No emergency requests match the active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Emergency Request"
        description={`Are you sure you want to permanently remove request ${deleteTarget?.id} (${deleteTarget?.locationName})?`}
        confirmLabel="Delete Request"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
