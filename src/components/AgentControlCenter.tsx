import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  MessageSquare,
  Play,
  Route,
  Send,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { AgentName, OrchestrationResponse } from '../types';

const AGENT_ORDER: AgentName[] = [
  'Master Orchestrator',
  'Disaster Intelligence',
  'Emergency Prioritization',
  'Supply Chain',
  'Fleet Coordination',
  'Route Optimization',
];

const AGENT_ROLES: Record<AgentName, string> = {
  'Master Orchestrator': 'Coordinates all 5 specialist agents, resolves conflicts, and prepares human-reviewable plans.',
  'Disaster Intelligence': 'Evaluates weather hazards, affected sectors, population impact, and disaster severity.',
  'Emergency Prioritization': 'Scores open requests 0-100 with explainable urgency and medical criticality rationale.',
  'Supply Chain': 'Matches warehouse stock, detects low-inventory shortages, and allocates non-negative quantities.',
  'Fleet Coordination': 'Assigns available vehicles by payload capacity, fuel readiness, and vehicle class.',
  'Route Optimization': 'Assesses corridors, ETA, and distinguishes verified road hazards from routing assumptions.',
};

const QUICK_QUESTIONS = [
  'Which emergency requests require immediate attention?',
  'Which warehouse has the most available medical supplies?',
  'Which vehicles are currently available?',
  'What supplies are running low?',
  'Which active missions are delayed or awaiting approval?',
];

export function AgentControlCenter({ onNavigateMissions }: { onNavigateMissions: () => void }) {
  const {
    disasters,
    requests,
    warehouses,
    inventory,
    vehicles,
    missions,
    agentLogs,
    updateRequest,
    createMission,
    approveAndReserveMission,
    saveAgentLogs,
    pushNotification,
  } = useOperations();
  const { canManageDisasters } = useAuth();

  const [selectedDisasterId, setSelectedDisasterId] = useState(disasters[0]?.id || '');
  const [running, setRunning] = useState(false);
  const [orchResult, setOrchResult] = useState<OrchestrationResponse | null>(null);
  const [orchError, setOrchError] = useState<string | null>(null);
  const [approvingPlan, setApprovingPlan] = useState(false);
  const [approvedNotice, setApprovedNotice] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [askingAi, setAskingAi] = useState(false);

  const activeDisaster = disasters.find((d) => d.id === selectedDisasterId) || disasters[0];

  const handleRunOrchestration = async () => {
    if (!activeDisaster) {
      setOrchError('Select or load a disaster event first.');
      return;
    }
    setRunning(true);
    setOrchError(null);
    setApprovedNotice(null);

    try {
      // Fetch live/demo weather for the disaster site
      let weatherPayload = null;
      try {
        const wResp = await fetch('/api/weather', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: activeDisaster.lat,
            lng: activeDisaster.lng,
            locationName: activeDisaster.locationName,
          }),
        });
        if (wResp.ok) weatherPayload = await wResp.json();
      } catch {
        // non-blocking
      }

      const resp = await fetch('/api/ai/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disaster: activeDisaster,
          requests,
          warehouses,
          inventory,
          vehicles,
          weather: weatherPayload,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Multi-agent orchestration failed.');

      const result = data as OrchestrationResponse;
      setOrchResult(result);

      // Persist all 6 agent traces to Firestore agent_logs
      const logsToSave = result.agents.map((ag, idx) => ({
        id: `${result.orchestrationId}_ag_${idx}`,
        orchestrationId: result.orchestrationId,
        disasterId: activeDisaster.id,
        agentName: ag.agentName,
        status: ag.status,
        reasoningSummary: ag.reasoningSummary.slice(0, 1450),
        outputSummary: ag.outputSummary.slice(0, 1950),
        executionTimeMs: ag.executionTimeMs,
      }));
      await saveAgentLogs(logsToSave);

      // Update priority scores on open requests
      for (const prio of result.priorityUpdates.slice(0, 8)) {
        await updateRequest(prio.requestId, {
          priorityScore: Math.max(0, Math.min(100, Math.round(prio.priorityScore))),
          aiPriorityReason: prio.reason.slice(0, 580),
        });
      }

      if (result.shortageWarnings.length > 0) {
        await pushNotification(
          'AI Warning',
          'AI Supply Chain Shortage Warning',
          result.shortageWarnings[0].slice(0, 480),
          'High',
          activeDisaster.id
        );
      }
    } catch (err) {
      setOrchError(err instanceof Error ? err.message : 'Orchestration failed.');
    } finally {
      setRunning(false);
    }
  };

  // Human Approval Gate: Create & Approve recommended missions + reserve inventory
  const handleApproveRecommendedPlan = async () => {
    if (!orchResult || orchResult.recommendedMissions.length === 0 || !activeDisaster) return;
    setApprovingPlan(true);
    setOrchError(null);
    let createdCount = 0;

    try {
      for (const rec of orchResult.recommendedMissions) {
        const wh = warehouses.find((w) => w.id === rec.originWarehouseId) || warehouses[0];
        const req = requests.find((r) => r.id === rec.requestId);
        if (!wh || !req) continue;

        const missionId = await createMission({
          requestId: req.id,
          disasterId: activeDisaster.id,
          vehicleId: rec.vehicleId,
          vehicleCallsign: rec.vehicleCallsign,
          driverName: rec.driverName,
          originWarehouseId: wh.id,
          originWarehouseName: wh.name,
          originLat: wh.lat,
          originLng: wh.lng,
          destinationName: req.locationName,
          destinationLat: req.lat,
          destinationLng: req.lng,
          allocatedSupplies: rec.allocatedSupplies,
          routeSummary: rec.routeSummary,
          routeDistanceKm: rec.routeDistanceKm,
          estimatedMinutes: rec.estimatedMinutes,
          routeVerifiedNote: rec.routeVerifiedNote,
          priority: rec.priority,
          status: 'Awaiting Approval',
          aiPlanSummary: rec.rationale,
          isDemo: false,
        });

        await approveAndReserveMission(missionId);
        createdCount += 1;
      }

      setApprovedNotice(
        `Human authorization confirmed: ${createdCount} mission(s) created, approved, and inventory reserved. Ready for dispatch in Relief Missions.`
      );
    } catch (err) {
      setOrchError(err instanceof Error ? err.message : 'Failed to approve recommended missions.');
    } finally {
      setApprovingPlan(false);
    }
  };

  const handleAskAssistant = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q) return;
    if (!promptText) setQuestion('');
    setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
    setAskingAi(true);

    try {
      const resp = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          snapshot: {
            disasters: disasters.map((d) => ({ id: d.id, title: d.title, severity: d.severity, status: d.status, affectedPopulation: d.affectedPopulation })),
            requests: requests.map((r) => ({ id: r.id, locationName: r.locationName, severity: r.severity, priorityScore: r.priorityScore, status: r.status, affectedPeople: r.affectedPeople, requiredSupplies: r.requiredSupplies })),
            warehouses: warehouses.map((w) => ({ id: w.id, name: w.name, code: w.code, status: w.status })),
            inventory: inventory.map((i) => ({ id: i.id, name: i.name, category: i.category, warehouseName: i.warehouseName, availableQty: i.availableQty, reservedQty: i.reservedQty, minThreshold: i.minThreshold, expiryDate: i.expiryDate })),
            vehicles: vehicles.map((v) => ({ id: v.id, callsign: v.callsign, type: v.vehicleType, status: v.status, capacityKg: v.capacityKg, fuelPercent: v.fuelPercent })),
            missions: missions.map((m) => ({ id: m.id, destinationName: m.destinationName, status: m.status, vehicleCallsign: m.vehicleCallsign, estimatedMinutes: m.estimatedMinutes })),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Assistant request failed.');
      setChatHistory((prev) => [...prev, { role: 'assistant', text: data.answer }]);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${err instanceof Error ? err.message : 'Unable to reach Gemini backend.'}` },
      ]);
    } finally {
      setAskingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Orchestrator Control Bar */}
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono">
            <Cpu className="w-4 h-4" />
            <span>SERVER-SIDE GEMINI MULTI-AGENT SWARM</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-100">
            6-Agent Collaborative Response Orchestrator
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Executes six sequential Gemini agents with structured JSON validation. Proposed dispatches require explicit human approval before inventory reservation or vehicle dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeDisaster?.id || ''}
            onChange={(e) => setSelectedDisasterId(e.target.value)}
            aria-label="Target disaster for orchestration"
            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 min-w-[240px]"
          >
            {disasters.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({d.severity})
              </option>
            ))}
          </select>

          {canManageDisasters && (
            <button
              type="button"
              onClick={() => void handleRunOrchestration()}
              disabled={running || !activeDisaster}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {running ? 'Running 6-Agent Swarm...' : 'Run Multi-Agent Orchestration'}
            </button>
          )}
        </div>
      </div>

      {orchError && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-4 text-xs text-red-300">
          {orchError}
        </div>
      )}

      {approvedNotice && (
        <div className="bg-green-500/10 border border-green-500/40 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-green-300">
          <span>{approvedNotice}</span>
          <button
            type="button"
            onClick={onNavigateMissions}
            className="px-3 py-1.5 rounded bg-green-600 text-white font-semibold hover:bg-green-500"
          >
            Open Relief Missions →
          </button>
        </div>
      )}

      {/* 6 Specialized Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {AGENT_ORDER.map((agentName) => {
          const liveRun = orchResult?.agents.find((a) => a.agentName === agentName);
          const latestSaved = agentLogs.find((l) => l.agentName === agentName);
          const status = liveRun?.status || latestSaved?.status || (running ? 'Running' : 'Standby');
          const reasoning = liveRun?.reasoningSummary || latestSaved?.reasoningSummary || AGENT_ROLES[agentName];
          const output = liveRun?.outputSummary || latestSaved?.outputSummary || 'Awaiting orchestration trigger.';
          const ms = liveRun?.executionTimeMs ?? latestSaved?.executionTimeMs;

          return (
            <div key={agentName} className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-cyan-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-100">{agentName}</h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  {typeof ms === 'number' && (
                    <span className="text-slate-400 tabular-nums inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {ms}ms
                    </span>
                  )}
                  <span
                    className={
                      status === 'Completed'
                        ? 'text-green-400'
                        : status === 'Warning'
                          ? 'text-orange-400'
                          : status === 'Running'
                            ? 'text-cyan-400'
                            : 'text-slate-400'
                    }
                  >
                    {status}
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-300 leading-relaxed">{reasoning}</div>
              <div className="pt-2 border-t border-slate-800 text-xs text-cyan-200/90 leading-relaxed">
                {output}
              </div>
            </div>
          );
        })}
      </div>

      {/* Coordinated Response Plan & Human Approval Gate */}
      {orchResult && (
        <div className="bg-[#0F1623] border border-cyan-500/40 rounded-lg p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-400">
                <ShieldCheck className="w-4 h-4" />
                <span>COORDINATED RESPONSE PLAN · TOTAL SWARM TIME {orchResult.totalExecutionMs}MS</span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{orchResult.responsePlanSummary}</p>
            </div>

            {canManageDisasters && orchResult.recommendedMissions.length > 0 && !approvedNotice && (
              <button
                type="button"
                onClick={() => void handleApproveRecommendedPlan()}
                disabled={approvingPlan}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {approvingPlan
                  ? 'Reserving Stock & Approving...'
                  : `Approve ${orchResult.recommendedMissions.length} Recommended Mission(s)`}
              </button>
            )}
          </div>

          {orchResult.conflictsDetected.length > 0 && (
            <div className="p-3 rounded bg-orange-500/10 border border-orange-500/40 text-xs text-orange-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-orange-400" /> Conflicts / Constraints Identified
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {orchResult.conflictsDetected.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {orchResult.recommendedMissions.map((rec, idx) => (
              <div key={idx} className="bg-slate-900/70 border border-slate-800 rounded-md p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    {rec.originWarehouseName} → {rec.requestLocationName}
                  </span>
                  <span className="font-mono text-yellow-300">{rec.priority}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-cyan-400" /> {rec.vehicleCallsign} ({rec.driverName})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Route className="w-3.5 h-3.5 text-green-400" /> {rec.routeDistanceKm} km · {rec.estimatedMinutes} min
                  </span>
                </div>
                <div className="text-slate-400">{rec.routeSummary}</div>
                <div className="text-orange-300/90 text-[11px]">{rec.routeVerifiedNote}</div>
                <div className="pt-1 border-t border-slate-800 text-slate-300">
                  Allocated:{' '}
                  {rec.allocatedSupplies.length > 0
                    ? rec.allocatedSupplies.map((s) => `${s.quantity} ${s.unit} ${s.itemName}`).join(', ')
                    : 'No matching in-stock items'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Natural Language Command Center Assistant */}
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-cyan-400" />
          <h3 className="text-base font-semibold text-slate-100">Natural Language Command Center</h3>
        </div>
        <p className="text-xs text-slate-400">
          Query live Firestore emergencies, warehouse inventory, fleet readiness, and delayed missions via Gemini. Responses strictly use verified application records.
        </p>

        <div className="flex flex-wrap gap-2">
          {QUICK_QUESTIONS.map((qq) => (
            <button
              key={qq}
              type="button"
              onClick={() => void handleAskAssistant(qq)}
              disabled={askingAi}
              className="px-3 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors"
            >
              {qq}
            </button>
          ))}
        </div>

        {chatHistory.length > 0 && (
          <div className="space-y-2.5 max-h-72 overflow-y-auto bg-slate-900/50 border border-slate-800 rounded-md p-3">
            {chatHistory.map((msg, i) => (
              <div
                key={i}
                className={`text-xs leading-relaxed p-2.5 rounded ${
                  msg.role === 'user'
                    ? 'bg-slate-800 text-slate-100 ml-8'
                    : 'bg-[#0F1623] border border-cyan-500/30 text-cyan-100 mr-8 whitespace-pre-wrap'
                }`}
              >
                <div className="font-mono text-[10px] text-slate-400 mb-1">
                  {msg.role === 'user' ? 'OPERATOR' : 'RESQ AI ASSISTANT'}
                </div>
                {msg.text}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAskAssistant();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            placeholder="Ask about immediate requests, low stock, available vehicles, or mission delays..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={askingAi || !question.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-[#080B12] text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {askingAi ? 'Querying...' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  );
}
