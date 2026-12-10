import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Plus,
  Route,
  Send,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { INDIA_HUB_PRESETS } from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { Mission, MissionStatus } from '../types';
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

export function MissionsModule() {
  const {
    missions,
    requests,
    warehouses,
    inventory,
    vehicles,
    createMission,
    approveAndReserveMission,
    updateMissionStatus,
  } = useOperations();
  const { canManageDisasters, canManageFleet } = useAuth();

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Mission | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [reqId, setReqId] = useState('');
  const [whId, setWhId] = useState('');
  const [vehId, setVehId] = useState('');
  const [routeNote, setRouteNote] = useState('Verify flood clearance along primary corridor prior to departure.');

  const filteredMissions = useMemo(() => {
    if (tab === 'active') {
      return missions.filter((m) => !['Delivered', 'Cancelled', 'Failed'].includes(m.status));
    }
    return missions.filter((m) => ['Delivered', 'Cancelled', 'Failed'].includes(m.status));
  }, [missions, tab]);

  const handleApprove = async (missionId: string) => {
    setActionError(null);
    setBusyId(missionId);
    try {
      await approveAndReserveMission(missionId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTransition = async (missionId: string, nextStatus: MissionStatus) => {
    setActionError(null);
    setBusyId(missionId);
    try {
      await updateMissionStatus(missionId, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const req = requests.find((r) => r.id === reqId);
    const matchedWh = warehouses.find((w) => w.id === whId);
    const matchedIndiaHub = INDIA_HUB_PRESETS.find((h) => h.id === whId);
    const origin = matchedWh || matchedIndiaHub || warehouses[0] || INDIA_HUB_PRESETS[0];
    if (!req || !origin) {
      setActionError('Select a valid request and origin startpoint.');
      return;
    }
    const veh = vehicles.find((v) => v.id === vehId);

    const allocated = req.requiredSupplies
      .map((rs) => {
        const match =
          inventory.find((i) => i.warehouseId === origin.id && i.category === rs.category && i.availableQty > 0) ||
          inventory.find((i) => i.category === rs.category && i.availableQty > 0);
        if (!match) return null;
        const qty = Math.min(match.availableQty, rs.quantity);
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

    const distKm = Math.max(1.2, estimateDistanceKm(origin.lat, origin.lng, req.lat, req.lng));
    const etaMin = Math.max(8, Math.round((distKm / 45) * 60));

    await createMission({
      requestId: req.id,
      disasterId: req.disasterId,
      vehicleId: veh?.id || '',
      vehicleCallsign: veh?.callsign || 'Pending Fleet Assignment',
      driverName: veh?.driverName || 'Pending Assignment',
      originWarehouseId: origin.id,
      originWarehouseName: origin.name,
      originLat: origin.lat,
      originLng: origin.lng,
      destinationName: req.locationName,
      destinationLat: req.lat,
      destinationLng: req.lng,
      allocatedSupplies: allocated,
      routeSummary: `${origin.name} -> ${req.locationName}`,
      routeDistanceKm: distKm,
      estimatedMinutes: etaMin,
      routeVerifiedNote: routeNote.trim(),
      priority: req.severity,
      status: 'Awaiting Approval',
      aiPlanSummary: 'Prepared for explicit human dispatch authorization.',
      isDemo: false,
    });
    setCreateOpen(false);
  };

  const canOperate = canManageDisasters || canManageFleet;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'active' ? 'bg-yellow-400 text-[#080B12] font-semibold' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Active Missions ({missions.filter((m) => !['Delivered', 'Cancelled', 'Failed'].includes(m.status)).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'history' ? 'bg-yellow-400 text-[#080B12] font-semibold' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Mission History ({missions.filter((m) => ['Delivered', 'Cancelled', 'Failed'].includes(m.status)).length})
          </button>
        </div>

        {canManageDisasters && (
          <button
            type="button"
            onClick={() => {
              setReqId(requests.find((r) => r.status === 'Pending' || r.status === 'Approved')?.id || requests[0]?.id || '');
              setWhId(warehouses[0]?.id || INDIA_HUB_PRESETS[0].id);
              setVehId(vehicles.find((v) => v.status === 'Available')?.id || '');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Prepare Relief Mission
          </button>
        )}
      </div>

      {actionError && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-3 text-xs text-red-300">
          {actionError}
        </div>
      )}

      <div className="space-y-3">
        {filteredMissions.map((m) => {
          const isBusy = busyId === m.id;
          return (
            <div key={m.id} className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="text-cyan-400">{m.id}</span>
                    <span className="text-slate-500">·</span>
                    <span
                      className={
                        m.priority === 'Critical'
                          ? 'text-red-400 font-semibold'
                          : m.priority === 'High'
                            ? 'text-orange-400 font-semibold'
                            : 'text-yellow-300'
                      }
                    >
                      {m.priority} Priority
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-300">Req: {m.requestId}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-100">
                    {m.originWarehouseName} → {m.destinationName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded text-xs font-mono font-semibold ${
                      m.status === 'Delivered'
                        ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                        : m.status === 'Awaiting Approval' || m.status === 'Created'
                          ? 'bg-yellow-400/15 text-yellow-300 border border-yellow-400/30'
                          : m.status === 'Requires Attention' || m.status === 'Failed'
                            ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                            : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-slate-900/60 border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-slate-400 inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-yellow-400" /> Assigned Vehicle
                  </div>
                  <div className="font-semibold text-slate-100">{m.vehicleCallsign || 'Unassigned'}</div>
                  <div className="text-slate-400">Driver: {m.driverName || 'Pending'}</div>
                </div>

                <div className="bg-slate-900/60 border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-slate-400 inline-flex items-center gap-1.5">
                    <Route className="w-3.5 h-3.5 text-cyan-400" /> Route &amp; ETA
                  </div>
                  <div className="font-medium text-slate-100">{m.routeSummary || 'Direct corridor'}</div>
                  <div className="font-mono text-slate-400 tabular-nums">
                    {m.routeDistanceKm ?? 12} km · {m.estimatedMinutes ?? 25} min ETA
                  </div>
                </div>

                <div className="bg-slate-900/60 border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-slate-400">Allocated Supplies</div>
                  {m.allocatedSupplies.length > 0 ? (
                    <div className="space-y-0.5 text-slate-200">
                      {m.allocatedSupplies.map((s, idx) => (
                        <div key={idx}>
                          <span className="font-mono text-green-400 tabular-nums">
                            {s.quantity} {s.unit}
                          </span>{' '}
                          {s.itemName}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-slate-500">No items allocated</div>
                  )}
                </div>
              </div>

              {(m.routeVerifiedNote || m.approvedBy) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
                  <span>{m.routeVerifiedNote}</span>
                  {m.approvedBy && (
                    <span className="text-green-400 inline-flex items-center gap-1 font-mono">
                      <ShieldCheck className="w-3.5 h-3.5" /> Approved by {m.approvedBy}
                    </span>
                  )}
                </div>
              )}

              {/* Human Approval & Lifecycle Controls */}
              {canOperate && !['Delivered', 'Cancelled', 'Failed'].includes(m.status) && (
                <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {(m.status === 'Created' || m.status === 'Awaiting Approval') && canManageDisasters && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprove(m.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {isBusy ? 'Approving...' : 'Human Approve & Reserve Supplies'}
                      </button>
                    )}

                    {m.status === 'Approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTransition(m.id, 'Dispatched')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-[#080B12] text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Dispatch Vehicle (Demo Mode)
                      </button>
                    )}

                    {m.status === 'Dispatched' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTransition(m.id, 'In Transit')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-[#080B12] text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        Mark In Transit
                      </button>
                    )}

                    {(m.status === 'In Transit' || m.status === 'Requires Attention') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTransition(m.id, 'Delivered')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-green-600 text-white text-xs font-semibold hover:bg-green-500 disabled:opacity-50"
                      >
                        <PackageCheck className="w-4 h-4" />
                        Confirm Delivery &amp; Deduct Stock
                      </button>
                    )}

                    {m.status === 'In Transit' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTransition(m.id, 'Requires Attention')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-orange-500/40 text-orange-300 text-xs hover:bg-orange-500/10"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Flag Delay
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setCancelTarget(m)}
                    className="px-3 py-1.5 rounded-md border border-red-500/30 text-xs text-red-400 hover:bg-red-500/10"
                  >
                    Cancel Mission
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {filteredMissions.length === 0 && (
          <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-10 text-center text-xs text-slate-400">
            No missions in this view. Use the Emergency Requests tab or AI Agent Center to prepare missions.
          </div>
        )}
      </div>

      {/* Create Mission Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleCreateMission(e)}
            className="w-full max-w-md bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">Prepare Relief Mission</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Emergency Request</label>
              <select
                value={reqId}
                onChange={(e) => setReqId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                {requests
                  .filter((r) => r.status !== 'Fulfilled' && r.status !== 'Rejected')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id} — {r.locationName} ({r.severity})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Origin Startpoint (Warehouse or India Hub)</label>
              <select
                value={whId}
                onChange={(e) => setWhId(e.target.value)}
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
              <label className="block text-xs text-slate-400 mb-1">Vehicle Assignment</label>
              <select
                value={vehId}
                onChange={(e) => setVehId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                <option value="">Assign Later</option>
                {vehicles
                  .filter((v) => v.status === 'Available')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.callsign} — {v.vehicleType} ({v.capacityKg}kg)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Route Verification Note</label>
              <input
                type="text"
                value={routeNote}
                onChange={(e) => setRouteNote(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Create (Awaiting Approval)
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Relief Mission"
        description={`Cancel mission ${cancelTarget?.id} to ${cancelTarget?.destinationName}? Any reserved inventory will be restored to available stock.`}
        confirmLabel="Cancel Mission"
        onConfirm={async () => {
          if (!cancelTarget) return;
          await handleTransition(cancelTarget.id, 'Cancelled');
          setCancelTarget(null);
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
