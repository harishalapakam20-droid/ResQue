import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Fuel,
  Navigation,
  Play,
  Plus,
  Square,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { INDIA_HUB_PRESETS } from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { VEHICLE_TYPES, Vehicle, VehicleStatus, VehicleType } from '../types';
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

export function FleetModule() {
  const { vehicles, missions, createVehicle, updateVehicle, deleteVehicle, simulateVehicleStep } = useOperations();
  const { canManageFleet } = useAuth();

  const [statusFilter, setStatusFilter] = useState('All');
  const [simRunning, setSimRunning] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [callsign, setCallsign] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Supply Truck');
  const [driverName, setDriverName] = useState('');
  const [currentLocationName, setCurrentLocationName] = useState('Chennai NDRF Central Relief Depot');
  const [lat, setLat] = useState('13.0827');
  const [lng, setLng] = useState('80.2707');
  const [capacityKg, setCapacityKg] = useState('4500');
  const [fuelPercent, setFuelPercent] = useState('92');
  const [status, setStatus] = useState<VehicleStatus>('Available');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!simRunning) return;
    const id = window.setInterval(() => {
      void simulateVehicleStep();
    }, 4500);
    return () => window.clearInterval(id);
  }, [simRunning, simulateVehicleStep]);

  const filtered = vehicles.filter((v) => statusFilter === 'All' || v.status === statusFilter);

  const openCreate = () => {
    setEditing(null);
    setCallsign('');
    setVehicleType('Supply Truck');
    setDriverName('');
    setCurrentLocationName('Chennai NDRF Central Relief Depot');
    setLat('13.0827');
    setLng('80.2707');
    setCapacityKg('4500');
    setFuelPercent('92');
    setStatus('Available');
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setCallsign(v.callsign);
    setVehicleType(v.vehicleType);
    setDriverName(v.driverName);
    setCurrentLocationName(v.currentLocationName);
    setLat(String(v.lat));
    setLng(String(v.lng));
    setCapacityKg(String(v.capacityKg));
    setFuelPercent(String(v.fuelPercent));
    setStatus(v.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (callsign.trim().length < 2 || driverName.trim().length < 2) return;
    setSaving(true);
    try {
      if (editing) {
        await updateVehicle(editing.id, {
          callsign: callsign.trim().toUpperCase(),
          vehicleType,
          driverName: driverName.trim(),
          currentLocationName: currentLocationName.trim(),
          lat: Number(lat) || 13.0827,
          lng: Number(lng) || 80.2707,
          capacityKg: Math.max(0, Math.round(Number(capacityKg) || 1000)),
          fuelPercent: Math.max(0, Math.min(100, Math.round(Number(fuelPercent) || 80))),
          status,
        });
      } else {
        await createVehicle({
          callsign: callsign.trim().toUpperCase(),
          vehicleType,
          driverName: driverName.trim(),
          currentLocationName: currentLocationName.trim(),
          lat: Number(lat) || 13.0827,
          lng: Number(lng) || 80.2707,
          capacityKg: Math.max(0, Math.round(Number(capacityKg) || 1000)),
          fuelPercent: Math.max(0, Math.min(100, Math.round(Number(fuelPercent) || 80))),
          status,
          isDemo: false,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Available', 'Assigned', 'En Route', 'Returning', 'Maintenance'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-yellow-400 text-[#080B12] font-semibold'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageFleet && (
            <>
              <button
                type="button"
                onClick={() => setSimRunning((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap ${
                  simRunning
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {simRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {simRunning ? 'Stop Demo Tracking' : 'Simulate Vehicle Movement'}
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Register Vehicle
              </button>
            </>
          )}
        </div>
      </div>

      {simRunning && (
        <div className="bg-cyan-500/10 border border-cyan-500/40 rounded-lg px-4 py-2 text-xs text-cyan-200 font-mono">
          DEMO MODE: Advancing simulated positions of En Route vehicles toward mission coordinates every 4.5s.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((v) => {
          const distKm =
            typeof v.destinationLat === 'number' && typeof v.destinationLng === 'number'
              ? estimateDistanceKm(v.lat, v.lng, v.destinationLat, v.destinationLng)
              : null;
          const etaMin = distKm !== null ? Math.max(3, Math.round((distKm / 42) * 60)) : null;

          return (
            <div key={v.id} className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-yellow-400" />
                    <span className="font-mono font-bold text-slate-100">{v.callsign}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {v.vehicleType} · Driver: {v.driverName}
                  </div>
                </div>
                <span
                  className={`text-xs font-mono font-semibold ${
                    v.status === 'Available'
                      ? 'text-green-400'
                      : v.status === 'En Route'
                        ? 'text-cyan-400'
                        : v.status === 'Maintenance'
                          ? 'text-red-400'
                          : 'text-yellow-300'
                  }`}
                >
                  {v.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-900/60 border border-slate-800 rounded p-2.5">
                <div>
                  <div className="text-slate-400">Payload</div>
                  <div className="font-mono tabular-nums text-slate-100">{v.capacityKg.toLocaleString()} kg</div>
                </div>
                <div>
                  <div className="text-slate-400 inline-flex items-center gap-1">
                    <Fuel className="w-3 h-3" /> Fuel
                  </div>
                  <div className="font-mono tabular-nums text-slate-100">{v.fuelPercent}%</div>
                </div>
                <div>
                  <div className="text-slate-400">Position</div>
                  <div className="font-mono tabular-nums text-slate-300">
                    {v.lat.toFixed(2)}, {v.lng.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="text-slate-300 truncate">Location: {v.currentLocationName}</div>
                {v.destinationName && (
                  <div className="text-cyan-300 inline-flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      → {v.destinationName}
                      {distKm !== null ? ` (${distKm} km · ~${etaMin} min)` : ''}
                    </span>
                  </div>
                )}
              </div>

              {canManageFleet && (
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                  <select
                    value={v.assignedMissionId || ''}
                    onChange={(e) => {
                      const m = missions.find((ms) => ms.id === e.target.value);
                      if (!m) return;
                      void updateVehicle(v.id, {
                        status: 'Assigned',
                        assignedMissionId: m.id,
                        destinationName: m.destinationName,
                        destinationLat: m.destinationLat,
                        destinationLng: m.destinationLng,
                      });
                    }}
                    aria-label={`Assign mission to ${v.callsign}`}
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 max-w-[180px]"
                  >
                    <option value="">Assign Mission...</option>
                    {missions
                      .filter((m) => m.status !== 'Delivered' && m.status !== 'Cancelled')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.destinationName} ({m.status})
                        </option>
                      ))}
                  </select>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded text-slate-300 hover:bg-slate-800"
                      title="Edit Vehicle"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(v)}
                      className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                      title="Delete Vehicle"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-10 text-center text-xs text-slate-400">
          No fleet vehicles match the selected status filter.
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-lg bg-[#0F1623] border border-slate-700 rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                {editing ? `Edit Vehicle ${editing.callsign}` : 'Register Emergency Vehicle'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Callsign / Vehicle ID</label>
                <input
                  type="text"
                  required
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                >
                  {VEHICLE_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {vt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Driver Name</label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                >
                  <option value="Available">Available</option>
                  <option value="Assigned">Assigned</option>
                  <option value="En Route">En Route</option>
                  <option value="Returning">Returning</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">India Startpoint Hub Preset (Optional)</label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const hub = INDIA_HUB_PRESETS.find((h) => h.id === e.target.value);
                    if (!hub) return;
                    setCurrentLocationName(hub.name);
                    setLat(String(hub.lat));
                    setLng(String(hub.lng));
                  }}
                  className="w-full bg-slate-900 border border-cyan-500/30 rounded px-3 py-2 text-xs text-cyan-200"
                >
                  <option value="">Custom coordinates or choose an India hub...</option>
                  {INDIA_HUB_PRESETS.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.city} — {hub.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Current Location</label>
                <input
                  type="text"
                  required
                  value={currentLocationName}
                  onChange={(e) => setCurrentLocationName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Capacity (kg)</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={capacityKg}
                  onChange={(e) => setCapacityKg(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Fuel (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={fuelPercent}
                  onChange={(e) => setFuelPercent(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Vehicle'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Fleet Vehicle"
        description={`Remove ${deleteTarget?.callsign} (${deleteTarget?.vehicleType}) from active fleet roster?`}
        confirmLabel="Remove Vehicle"
        busy={deleting}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteVehicle(deleteTarget.id);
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
