import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Package,
  RefreshCw,
  Route,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { GoogleDisasterMap } from './GoogleDisasterMap';

export type NavTab =
  | 'overview'
  | 'map'
  | 'requests'
  | 'inventory'
  | 'fleet'
  | 'agents'
  | 'missions'
  | 'analytics'
  | 'settings';

export function OverviewDashboard({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const {
    disasters,
    requests,
    inventory,
    vehicles,
    missions,
    agentLogs,
    notifications,
    loadingData,
    demoResetting,
    resetDemoData,
  } = useOperations();
  const { canManageDisasters } = useAuth();

  const [aiSummary, setAiSummary] = useState<{
    summary: string;
    shortagePredictions: string[];
    immediateFocus: string;
  } | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const activeEmergencies = disasters.filter((d) => d.status === 'Active').length;
    const criticalRequests = requests.filter(
      (r) => r.severity === 'Critical' && r.status !== 'Fulfilled' && r.status !== 'Rejected'
    ).length;
    const availableVehicles = vehicles.filter((v) => v.status === 'Available').length;
    const activeMissions = missions.filter((m) =>
      ['Created', 'Awaiting Approval', 'Approved', 'Dispatched', 'In Transit', 'Requires Attention'].includes(m.status)
    ).length;
    const totalAvailableInv = inventory.reduce((sum, item) => sum + item.availableQty, 0);
    const deliveredUnits = missions
      .filter((m) => m.status === 'Delivered')
      .reduce((sum, m) => sum + m.allocatedSupplies.reduce((s, a) => s + a.quantity, 0), 0);
    const avgResponseMin =
      missions.length > 0
        ? Math.round(missions.reduce((sum, m) => sum + (m.estimatedMinutes ?? 24), 0) / missions.length)
        : 0;
    const completedAgentRuns = agentLogs.filter((l) => l.status === 'Completed' || l.status === 'Warning').length;

    return {
      activeEmergencies,
      criticalRequests,
      availableVehicles,
      activeMissions,
      totalAvailableInv,
      deliveredUnits,
      avgResponseMin,
      completedAgentRuns,
    };
  }, [disasters, requests, inventory, vehicles, missions, agentLogs]);

  const inventoryChartData = useMemo(() => {
    const grouped: Record<string, { category: string; available: number; reserved: number }> = {};
    inventory.forEach((item) => {
      const shortName = item.category.split(' ')[0];
      if (!grouped[shortName]) {
        grouped[shortName] = { category: shortName, available: 0, reserved: 0 };
      }
      grouped[shortName].available += item.availableQty;
      grouped[shortName].reserved += item.reservedQty;
    });
    return Object.values(grouped);
  }, [inventory]);

  const severityChartData = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    requests.forEach((r) => {
      counts[r.severity] = (counts[r.severity] || 0) + 1;
    });
    return [
      { name: 'Critical', count: counts.Critical, color: '#EF4444' },
      { name: 'High', count: counts.High, color: '#F97316' },
      { name: 'Medium', count: counts.Medium, color: '#FACC15' },
      { name: 'Low', count: counts.Low, color: '#22C55E' },
    ];
  }, [requests]);

  const vehicleChartData = useMemo(() => {
    const counts: Record<string, number> = {
      Available: 0,
      Assigned: 0,
      'En Route': 0,
      Returning: 0,
      Maintenance: 0,
    };
    vehicles.forEach((v) => {
      counts[v.status] = (counts[v.status] || 0) + 1;
    });
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [vehicles]);

  const generateSituationSummary = async () => {
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const resp = await fetch('/api/ai/situation-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disasters: disasters.map((d) => ({ title: d.title, severity: d.severity, status: d.status, affectedPopulation: d.affectedPopulation })),
          requests: requests.map((r) => ({ id: r.id, locationName: r.locationName, severity: r.severity, status: r.status, affectedPeople: r.affectedPeople })),
          lowStockItems: inventory.filter((i) => i.availableQty <= i.minThreshold).map((i) => ({ name: i.name, availableQty: i.availableQty, minThreshold: i.minThreshold })),
          vehiclesAvailable: metrics.availableVehicles,
          activeMissions: metrics.activeMissions,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate AI situation summary.');
      setAiSummary(data);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Unable to generate summary.');
    } finally {
      setLoadingSummary(false);
    }
  };

  const isEmptyState = !loadingData && disasters.length === 0 && requests.length === 0 && inventory.length === 0;

  return (
    <div className="space-y-6">
      {isEmptyState && (
        <div className="bg-[#0F1623] border border-yellow-400/50 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-100">Initialize Operational Environment</h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Your Firestore workspace is ready. Load the India National Disaster Response startpoint scenario (Chennai, Bengaluru &amp; Mumbai hubs, 3 coastal flood/cyclone zones, 8 emergency requests, 8 vehicles, and relief inventory) to run the full end-to-end multi-agent workflow.
            </p>
          </div>
          {canManageDisasters && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void resetDemoData('india')}
                disabled={demoResetting}
                className="px-5 py-2.5 rounded-md bg-yellow-400 text-[#080B12] text-sm font-semibold hover:bg-yellow-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {demoResetting ? 'Seeding Firestore...' : 'Load India Startpoint'}
              </button>
              <button
                type="button"
                onClick={() => void resetDemoData('solaris')}
                disabled={demoResetting}
                className="px-4 py-2.5 rounded-md border border-slate-700 text-slate-300 text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Solaris US Demo
              </button>
            </div>
          )}
        </div>
      )}

      {/* 8 Live KPI Metrics */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Emergencies</span>
            <AlertOctagon className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-100">{metrics.activeEmergencies}</div>
          <div className="text-xs text-slate-400">Monitored disaster sectors</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Critical Requests</span>
            <Activity className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-400">{metrics.criticalRequests}</div>
          <div className="text-xs text-slate-400">Awaiting fulfillment</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Available Vehicles</span>
            <Truck className="w-4 h-4 text-yellow-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-yellow-300">
            {metrics.availableVehicles}
            <span className="text-xs text-slate-500 font-normal"> / {vehicles.length}</span>
          </div>
          <div className="text-xs text-slate-400">Ready for dispatch</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Missions</span>
            <Route className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-300">{metrics.activeMissions}</div>
          <div className="text-xs text-slate-400">Approved or en route</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Available Inventory</span>
            <Package className="w-4 h-4 text-slate-300" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-100">
            {metrics.totalAvailableInv.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400">Unreserved relief units</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Delivered Supplies</span>
            <CheckCircle2 className="w-4 h-4 text-green-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-green-400">
            {metrics.deliveredUnits.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400">Units verified delivered</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>AI Agent Activity</span>
            <Bot className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-400">
            {metrics.completedAgentRuns}
          </div>
          <div className="text-xs text-slate-400">Logged Gemini traces</div>
        </div>

        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Response ETA</span>
            <Clock className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-100">
            {metrics.avgResponseMin} <span className="text-sm font-normal text-slate-400">min</span>
          </div>
          <div className="text-xs text-slate-400">Across {missions.length} missions</div>
        </div>
      </section>

      {/* Main Split: Live Map + AI Situation Summary */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Live Disaster &amp; Logistics Map</h2>
              <p className="text-xs text-slate-400">
                Google Maps view of affected sectors, depots, fleet units, and hazard corridors
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="px-3 py-1.5 rounded-md border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Open Full Map
            </button>
          </div>
          <GoogleDisasterMap compact />
        </div>

        <div className="xl:col-span-4 bg-[#0F1623] border border-slate-800 rounded-lg p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-100">AI Operational Summary</h2>
              </div>
              <button
                type="button"
                onClick={() => void generateSituationSummary()}
                disabled={loadingSummary || disasters.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
                {loadingSummary ? 'Analyzing...' : 'Generate Briefing'}
              </button>
            </div>

            {summaryError && (
              <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {summaryError}
              </div>
            )}

            {aiSummary ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-200 leading-relaxed">{aiSummary.summary}</p>
                {aiSummary.immediateFocus && (
                  <div className="p-2.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-200">
                    <span className="font-semibold">Immediate Focus: </span>
                    {aiSummary.immediateFocus}
                  </div>
                )}
                {aiSummary.shortagePredictions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-semibold text-orange-300">Predicted Shortages</div>
                    <ul className="space-y-1 text-slate-300 list-disc pl-4">
                      {aiSummary.shortagePredictions.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded bg-slate-900/60 border border-slate-800 text-xs text-slate-400 space-y-2">
                <p>
                  Click <strong className="text-slate-200">Generate Briefing</strong> to run a real-time Gemini situational assessment across active disasters, stock thresholds, and fleet availability.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('agents')}
                  className="text-cyan-400 hover:text-cyan-300 font-medium"
                >
                  Launch 6-Agent Multi-Agent Orchestrator →
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">Recent Emergency Alerts</span>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="text-yellow-400 hover:text-yellow-300"
              >
                View All
              </button>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="p-2.5 rounded bg-slate-900/70 border border-slate-800 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        n.severity === 'Critical'
                          ? 'text-red-400'
                          : n.severity === 'High'
                            ? 'text-orange-400'
                            : 'text-cyan-300'
                      }`}
                    >
                      {n.title}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">{n.type}</span>
                  </div>
                  <p className="text-slate-400 line-clamp-2">{n.message}</p>
                </div>
              ))}
              {notifications.length === 0 && (
                <p className="text-xs text-slate-500">No active alerts logged yet.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Data Visualizations + Active Mission Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Inventory Status Visualization */}
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Inventory by Category</h3>
            <Database className="w-4 h-4 text-slate-400" />
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart data={inventoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="category" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F1623', borderColor: '#334155', fontSize: '12px' }}
                />
                <Bar dataKey="available" name="Available" fill="#22C55E" radius={[3, 3, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved" fill="#FACC15" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Emergency Severity Distribution */}
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Request Severity &amp; Fleet Status</h3>
            <Activity className="w-4 h-4 text-slate-400" />
          </div>
          <div className="h-28 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={100}>
              <BarChart data={severityChartData} layout="vertical">
                <XAxis type="number" stroke="#94A3B8" fontSize={11} hide />
                <YAxis type="category" dataKey="name" stroke="#94A3B8" fontSize={11} width={60} />
                <Tooltip contentStyle={{ backgroundColor: '#0F1623', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="count" name="Requests" radius={[0, 3, 3, 0]}>
                  {severityChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-2 border-t border-slate-800">
            <div className="text-xs text-slate-400 mb-2">Fleet Availability Breakdown</div>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {vehicleChartData.map((v) => (
                <div key={v.status} className="bg-slate-900/70 border border-slate-800 rounded p-1.5">
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-100">{v.count}</div>
                  <div className="text-[10px] text-slate-400 truncate">{v.status}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active Mission Timeline */}
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Active Mission Timeline</h3>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="text-xs text-yellow-400 hover:text-yellow-300"
            >
              Manage →
            </button>
          </div>
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {missions.slice(0, 5).map((m) => (
              <div key={m.id} className="p-2.5 rounded bg-slate-900/70 border border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100 truncate">{m.destinationName}</span>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      m.status === 'Delivered'
                        ? 'text-green-400'
                        : m.status === 'Awaiting Approval'
                          ? 'text-yellow-300'
                          : m.status === 'In Transit'
                            ? 'text-cyan-400'
                            : 'text-orange-400'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <div className="text-slate-400 flex items-center justify-between gap-2">
                  <span className="truncate">{m.vehicleCallsign || 'Pending vehicle'}</span>
                  <span className="font-mono tabular-nums shrink-0">{m.estimatedMinutes ?? 25}m ETA</span>
                </div>
              </div>
            ))}
            {missions.length === 0 && (
              <p className="text-xs text-slate-500">No relief missions created yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
