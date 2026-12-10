import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useOperations } from '../context/OperationsContext';

export function AnalyticsModule() {
  const { disasters, requests, warehouses, inventory, vehicles, missions, agentLogs } = useOperations();
  const [scopeFilter, setScopeFilter] = useState<'all' | 'active' | 'completed'>('all');

  const filteredMissions = useMemo(() => {
    if (scopeFilter === 'active') {
      return missions.filter((m) => !['Delivered', 'Cancelled', 'Failed'].includes(m.status));
    }
    if (scopeFilter === 'completed') {
      return missions.filter((m) => m.status === 'Delivered');
    }
    return missions;
  }, [missions, scopeFilter]);

  const kpis = useMemo(() => {
    const deliveredCount = missions.filter((m) => m.status === 'Delivered').length;
    const totalTerminal = missions.filter((m) => ['Delivered', 'Cancelled', 'Failed'].includes(m.status)).length;
    const deliverySuccessRate = totalTerminal > 0 ? Math.round((deliveredCount / totalTerminal) * 100) : 100;

    const avgResponseMin =
      filteredMissions.length > 0
        ? Math.round(filteredMissions.reduce((s, m) => s + (m.estimatedMinutes ?? 24), 0) / filteredMissions.length)
        : 0;

    const totalAvail = inventory.reduce((s, i) => s + i.availableQty, 0);
    const totalResv = inventory.reduce((s, i) => s + i.reservedQty, 0);
    const utilizationPct = totalAvail + totalResv > 0 ? Math.round((totalResv / (totalAvail + totalResv)) * 100) : 0;

    const activeVehicles = vehicles.filter((v) => v.status === 'Assigned' || v.status === 'En Route').length;
    const vehicleUtilizationPct = vehicles.length > 0 ? Math.round((activeVehicles / vehicles.length) * 100) : 0;

    const aiApproved = missions.filter((m) => Boolean(m.approvedBy)).length;
    const aiAcceptanceRate = missions.length > 0 ? Math.round((aiApproved / missions.length) * 100) : 0;

    return {
      deliverySuccessRate,
      avgResponseMin,
      utilizationPct,
      vehicleUtilizationPct,
      aiAcceptanceRate,
      agentRuns: agentLogs.length,
    };
  }, [missions, filteredMissions, inventory, vehicles, agentLogs]);

  const warehousePerformance = useMemo(() => {
    return warehouses.map((wh) => {
      const items = inventory.filter((i) => i.warehouseId === wh.id);
      const available = items.reduce((s, i) => s + i.availableQty, 0);
      const reserved = items.reduce((s, i) => s + i.reservedQty, 0);
      const dispatched = missions.filter((m) => m.originWarehouseId === wh.id).length;
      return {
        name: wh.code,
        available,
        reserved,
        missions: dispatched,
      };
    });
  }, [warehouses, inventory, missions]);

  const regionalDemand = useMemo(() => {
    return disasters.map((d) => {
      const reqCount = requests.filter((r) => r.disasterId === d.id).length;
      const people = requests
        .filter((r) => r.disasterId === d.id)
        .reduce((s, r) => s + r.affectedPeople, 0);
      return {
        sector: d.locationName.split('(')[0].trim().slice(0, 22),
        requests: reqCount,
        affectedPeople: people,
      };
    });
  }, [disasters, requests]);

  const severityBreakdown = useMemo(() => {
    const map: Record<string, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    requests.forEach((r) => {
      map[r.severity] = (map[r.severity] || 0) + 1;
    });
    return [
      { name: 'Critical', value: map.Critical, color: '#EF4444' },
      { name: 'High', value: map.High, color: '#F97316' },
      { name: 'Medium', value: map.Medium, color: '#FACC15' },
      { name: 'Low', value: map.Low, color: '#22C55E' },
    ];
  }, [requests]);

  const exportCsv = () => {
    const headers = [
      'MissionID',
      'RequestID',
      'OriginWarehouse',
      'Destination',
      'Vehicle',
      'Priority',
      'Status',
      'DistanceKm',
      'EstimatedMinutes',
      'ApprovedBy',
    ];
    const rows = filteredMissions.map((m) => [
      m.id,
      m.requestId,
      `"${m.originWarehouseName}"`,
      `"${m.destinationName}"`,
      `"${m.vehicleCallsign || ''}"`,
      m.priority,
      m.status,
      m.routeDistanceKm ?? '',
      m.estimatedMinutes ?? '',
      `"${m.approvedBy || ''}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resq-ai-operations-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-2">
          {(['all', 'active', 'completed'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setScopeFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize ${
                scopeFilter === f ? 'bg-yellow-400 text-[#080B12] font-semibold' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {f} Operations
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300"
        >
          <Download className="w-4 h-4" />
          Export Report CSV
        </button>
      </div>

      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Delivery Success</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-green-400 mt-1">{kpis.deliverySuccessRate}%</div>
        </div>
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Avg Response Time</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-100 mt-1">{kpis.avgResponseMin}m</div>
        </div>
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Supply Reservation</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-yellow-300 mt-1">{kpis.utilizationPct}%</div>
        </div>
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Vehicle Utilization</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-400 mt-1">{kpis.vehicleUtilizationPct}%</div>
        </div>
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">AI Approval Rate</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-300 mt-1">{kpis.aiAcceptanceRate}%</div>
        </div>
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Logged AI Traces</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-100 mt-1">{kpis.agentRuns}</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3 min-w-0">
          <h3 className="text-sm font-semibold text-slate-100">Warehouse Performance</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={warehousePerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="available" name="Available Stock" fill="#22C55E" radius={[3, 3, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved Stock" fill="#FACC15" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3 min-w-0">
          <h3 className="text-sm font-semibold text-slate-100">Regional Demand (Affected People)</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={regionalDemand}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="sector" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="affectedPeople" name="Affected Population" fill="#06B6D4" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3 min-w-0">
          <h3 className="text-sm font-semibold text-slate-100">Emergency Severity Distribution</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <PieChart>
                <Pie data={severityBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={78} paddingAngle={3}>
                  {severityBreakdown.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#334155', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
