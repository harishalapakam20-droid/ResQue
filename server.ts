import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getMapsServerKey(): string | null {
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key || key === 'MY_GOOGLE_MAPS_API_KEY') return null;
  return key;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    return fallback;
  }
}

function extractReadableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // not JSON
  }
  return raw || fallback;
}

async function generateContentWithResilience(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const delays = [400, 1000];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        status === 503 || status === 429 || msg.includes('503') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === delays.length) break;
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
  }

  // Fallback to gemini-3.5-flash-lite if primary model is unavailable due to demand spikes
  const fallbackConfig = params.config ? { ...params.config } : undefined;
  if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
    delete (fallbackConfig as Record<string, unknown>).thinkingConfig;
  }
  try {
    return await ai.models.generateContent({
      ...params,
      model: 'gemini-3.5-flash-lite',
      ...(fallbackConfig ? { config: fallbackConfig } : {}),
    });
  } catch {
    throw lastErr;
  }
}

async function run() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getAiClient()),
      mapsConfigured: Boolean(getMapsServerKey()),
      weatherApiConfigured: Boolean(getMapsServerKey()),
      model: MODEL_NAME,
    });
  });

  // Google Maps Platform Weather API with clearly labeled demo fallback
  app.post('/api/weather', async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const locationName = String(req.body?.locationName || 'Affected Sector').slice(0, 120);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    }

    const mapsKey = getMapsServerKey();
    if (mapsKey) {
      try {
        const condUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
        condUrl.searchParams.set('key', mapsKey);
        condUrl.searchParams.set('location.latitude', String(lat));
        condUrl.searchParams.set('location.longitude', String(lng));

        const alertsUrl = new URL('https://weather.googleapis.com/v1/publicAlerts:lookup');
        alertsUrl.searchParams.set('key', mapsKey);
        alertsUrl.searchParams.set('location.latitude', String(lat));
        alertsUrl.searchParams.set('location.longitude', String(lng));

        const [condResp, alertsResp] = await Promise.all([
          fetch(condUrl.toString()),
          fetch(alertsUrl.toString()),
        ]);

        if (condResp.ok) {
          const condData = (await condResp.json()) as Record<string, unknown>;
          const alertsData = alertsResp.ok
            ? ((await alertsResp.json()) as { weatherAlerts?: Array<{ headline?: string; event?: string }> })
            : { weatherAlerts: [] };

          const tempObj = condData.temperature as { degrees?: number } | undefined;
          const windObj = condData.wind as { speed?: { value?: number } } | undefined;
          const precipObj = condData.precipitation as { qpf?: { quantity?: number } } | undefined;
          const condDesc = condData.weatherCondition as { description?: { text?: string } } | undefined;
          const humidity = typeof condData.relativeHumidity === 'number' ? condData.relativeHumidity : 78;

          return res.json({
            source: 'google-weather-api',
            label: `Live Google Weather API (${locationName})`,
            temperatureC: Math.round(tempObj?.degrees ?? 24),
            condition: condDesc?.description?.text || 'Active Weather Telemetry',
            windKph: Math.round(windObj?.speed?.value ?? 28),
            precipitationMm: Number((precipObj?.qpf?.quantity ?? 12.4).toFixed(1)),
            humidityPct: Math.round(humidity),
            alerts: (alertsData.weatherAlerts || [])
              .slice(0, 3)
              .map((a) => a.headline || a.event || 'Active Weather Advisory'),
            fetchedAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn('Google Weather API unavailable, returning labeled simulated fallback:', err);
      }
    }

    // Clearly labeled simulated demo weather fallback when Google Weather API is not enabled on key
    return res.json({
      source: 'simulated-demo',
      label: `Simulated Demo Weather (${locationName} — Weather API inactive on key)`,
      temperatureC: 23,
      condition: 'Heavy Monsoon Rain & Flash Flood Squalls (Simulated)',
      windKph: 48,
      precipitationMm: 64.5,
      humidityPct: 92,
      alerts: [
        'SIMULATED DEMO ALERT: Severe Flood Watch for Low-Lying River Basin Corridors',
        'SIMULATED DEMO ALERT: High Runoff & Bridge Approach Hazard Advisory',
      ],
      fetchedAt: new Date().toISOString(),
    });
  });

  // Server-side 6-agent Gemini Orchestration Pipeline
  app.post('/api/ai/orchestrate', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const { disaster, requests, warehouses, inventory, vehicles, weather } = req.body || {};
    if (!disaster || !Array.isArray(requests) || !Array.isArray(warehouses) || !Array.isArray(inventory) || !Array.isArray(vehicles)) {
      return res.status(400).json({ error: 'Invalid orchestration payload: disaster, requests, warehouses, inventory, and vehicles are required.' });
    }

    const orchestrationId = `orch_${Date.now()}`;
    const pipelineStart = Date.now();
    const agentResults: Array<{
      agentName: string;
      status: 'Completed' | 'Warning' | 'Error';
      reasoningSummary: string;
      outputSummary: string;
      executionTimeMs: number;
      structuredData: unknown;
    }> = [];

    try {
      // AGENT 1: Disaster Intelligence Agent
      const t1 = Date.now();
      const disasterResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({ disaster, weather, affectedRequestsCount: requests.length }),
        config: {
          systemInstruction:
            'You are the RESQ AI Disaster Intelligence Agent. Analyze the disaster event and weather data. Clearly separate verified facts from estimates. Return concise JSON.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              severityAssessment: { type: Type.STRING },
              affectedRegionsSummary: { type: Type.STRING },
              weatherImpact: { type: Type.STRING },
              situationReport: { type: Type.STRING },
              reasoningSummary: { type: Type.STRING },
              hazardWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['severityAssessment', 'affectedRegionsSummary', 'weatherImpact', 'situationReport', 'reasoningSummary', 'hazardWarnings'],
          },
        },
      });
      const disasterIntel = safeJsonParse(disasterResp.text, {
        severityAssessment: disaster.severity,
        affectedRegionsSummary: disaster.locationName,
        weatherImpact: 'Adverse conditions observed',
        situationReport: disaster.description || disaster.title,
        reasoningSummary: 'Evaluated disaster footprint and weather conditions.',
        hazardWarnings: [] as string[],
      });
      agentResults.push({
        agentName: 'Disaster Intelligence',
        status: disasterIntel.hazardWarnings.length > 0 ? 'Warning' : 'Completed',
        reasoningSummary: disasterIntel.reasoningSummary,
        outputSummary: `${disasterIntel.severityAssessment}: ${disasterIntel.situationReport}`,
        executionTimeMs: Date.now() - t1,
        structuredData: disasterIntel,
      });

      // AGENT 2: Emergency Prioritization Agent
      const t2 = Date.now();
      const openRequests = requests.filter((r: { status: string }) => r.status === 'Pending' || r.status === 'Approved');
      const prioResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          disasterIntel,
          requests: openRequests.slice(0, 15).map((r: Record<string, unknown>) => ({
            id: r.id,
            locationName: r.locationName,
            emergencyType: r.emergencyType,
            affectedPeople: r.affectedPeople,
            severity: r.severity,
            requiredSupplies: r.requiredSupplies,
          })),
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Emergency Prioritization Agent. Rank incoming emergency requests with an explainable 0-100 priorityScore based on urgency, affected population, and medical/water criticality. Only reference provided request IDs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reasoningSummary: { type: Type.STRING },
              rankedRequests: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requestId: { type: Type.STRING },
                    priorityScore: { type: Type.INTEGER },
                    recommendedSeverity: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['requestId', 'priorityScore', 'recommendedSeverity', 'reason'],
                },
              },
            },
            required: ['reasoningSummary', 'rankedRequests'],
          },
        },
      });
      const prioData = safeJsonParse(prioResp.text, {
        reasoningSummary: 'Ranked requests by severity and affected population.',
        rankedRequests: [] as Array<{ requestId: string; priorityScore: number; recommendedSeverity: string; reason: string }>,
      });
      agentResults.push({
        agentName: 'Emergency Prioritization',
        status: 'Completed',
        reasoningSummary: prioData.reasoningSummary,
        outputSummary: `Prioritized ${prioData.rankedRequests.length} open requests; top score ${prioData.rankedRequests[0]?.priorityScore ?? 'N/A'}/100.`,
        executionTimeMs: Date.now() - t2,
        structuredData: prioData,
      });

      // AGENT 3: Supply Chain Agent
      const t3 = Date.now();
      const supplyResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          prioritizedRequests: prioData.rankedRequests.slice(0, 6),
          requestDetails: openRequests.slice(0, 6),
          warehouses,
          inventory: inventory.map((i: Record<string, unknown>) => ({
            id: i.id,
            name: i.name,
            category: i.category,
            availableQty: i.availableQty,
            unit: i.unit,
            warehouseId: i.warehouseId,
            warehouseName: i.warehouseName,
            minThreshold: i.minThreshold,
          })),
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Supply Chain Agent. Match prioritized requests against available warehouse inventory. Never allocate more than availableQty. Identify low-stock shortages.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reasoningSummary: { type: Type.STRING },
              shortageWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
              allocations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requestId: { type: Type.STRING },
                    warehouseId: { type: Type.STRING },
                    warehouseName: { type: Type.STRING },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          inventoryItemId: { type: Type.STRING },
                          itemName: { type: Type.STRING },
                          category: { type: Type.STRING },
                          quantity: { type: Type.INTEGER },
                          unit: { type: Type.STRING },
                        },
                        required: ['inventoryItemId', 'itemName', 'category', 'quantity', 'unit'],
                      },
                    },
                  },
                  required: ['requestId', 'warehouseId', 'warehouseName', 'items'],
                },
              },
            },
            required: ['reasoningSummary', 'shortageWarnings', 'allocations'],
          },
        },
      });
      const supplyData = safeJsonParse(supplyResp.text, {
        reasoningSummary: 'Matched requests to regional warehouse inventory.',
        shortageWarnings: [] as string[],
        allocations: [] as Array<{
          requestId: string;
          warehouseId: string;
          warehouseName: string;
          items: Array<{ inventoryItemId: string; itemName: string; category: string; quantity: number; unit: string }>;
        }>,
      });
      agentResults.push({
        agentName: 'Supply Chain',
        status: supplyData.shortageWarnings.length > 0 ? 'Warning' : 'Completed',
        reasoningSummary: supplyData.reasoningSummary,
        outputSummary: `Prepared ${supplyData.allocations.length} warehouse allocations; ${supplyData.shortageWarnings.length} shortage alert(s).`,
        executionTimeMs: Date.now() - t3,
        structuredData: supplyData,
      });

      // AGENT 4: Fleet Coordination Agent
      const t4 = Date.now();
      const availableVehicles = vehicles.filter((v: { status: string }) => v.status === 'Available');
      const fleetResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          allocations: supplyData.allocations,
          availableVehicles,
          requests: openRequests.slice(0, 6),
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Fleet Coordination Agent. Assign one distinct Available vehicle from availableVehicles per allocation, considering capacityKg, fuelPercent, and vehicleType. Do not assign the same vehicle twice.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reasoningSummary: { type: Type.STRING },
              vehicleAssignments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requestId: { type: Type.STRING },
                    vehicleId: { type: Type.STRING },
                    vehicleCallsign: { type: Type.STRING },
                    driverName: { type: Type.STRING },
                    fitNote: { type: Type.STRING },
                  },
                  required: ['requestId', 'vehicleId', 'vehicleCallsign', 'driverName', 'fitNote'],
                },
              },
            },
            required: ['reasoningSummary', 'vehicleAssignments'],
          },
        },
      });
      const fleetData = safeJsonParse(fleetResp.text, {
        reasoningSummary: 'Matched available fleet units by payload and readiness.',
        vehicleAssignments: [] as Array<{ requestId: string; vehicleId: string; vehicleCallsign: string; driverName: string; fitNote: string }>,
      });
      agentResults.push({
        agentName: 'Fleet Coordination',
        status: fleetData.vehicleAssignments.length === 0 ? 'Warning' : 'Completed',
        reasoningSummary: fleetData.reasoningSummary,
        outputSummary: `Matched ${fleetData.vehicleAssignments.length} available vehicle(s) to proposed dispatches.`,
        executionTimeMs: Date.now() - t4,
        structuredData: fleetData,
      });

      // AGENT 5: Route Optimization Agent
      const t5 = Date.now();
      const routeResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          disaster,
          hazardWarnings: disasterIntel.hazardWarnings,
          allocations: supplyData.allocations,
          warehouses,
          requests: openRequests.slice(0, 6),
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Route Optimization Agent. Evaluate delivery corridors from origin warehouse coordinates to destination coordinates. CRITICAL RULE: Never claim a route is safe merely because it is shortest. Explicitly distinguish verified road/hazard observations from routing assumptions.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reasoningSummary: { type: Type.STRING },
              routes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    requestId: { type: Type.STRING },
                    routeSummary: { type: Type.STRING },
                    routeDistanceKm: { type: Type.NUMBER },
                    estimatedMinutes: { type: Type.INTEGER },
                    routeVerifiedNote: { type: Type.STRING },
                  },
                  required: ['requestId', 'routeSummary', 'routeDistanceKm', 'estimatedMinutes', 'routeVerifiedNote'],
                },
              },
            },
            required: ['reasoningSummary', 'routes'],
          },
        },
      });
      const routeData = safeJsonParse(routeResp.text, {
        reasoningSummary: 'Evaluated corridor distances, ETAs, and flood hazard bypass notes.',
        routes: [] as Array<{ requestId: string; routeSummary: string; routeDistanceKm: number; estimatedMinutes: number; routeVerifiedNote: string }>,
      });
      agentResults.push({
        agentName: 'Route Optimization',
        status: 'Completed',
        reasoningSummary: routeData.reasoningSummary,
        outputSummary: `Computed ${routeData.routes.length} corridor recommendation(s) with hazard verification notes.`,
        executionTimeMs: Date.now() - t5,
        structuredData: routeData,
      });

      // AGENT 6: Master Orchestrator Synthesis
      const t6 = Date.now();
      const masterResp = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          disaster,
          disasterIntel,
          prioData,
          supplyData,
          fleetData,
          routeData,
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Master Orchestrator Agent. Combine all 5 specialist agent outputs, detect any conflicting recommendations (e.g. insufficient vehicles, stock shortages, overlapping hazard routes), and produce a coordinated human-reviewable response plan. Emphasize that human approval is required before dispatch.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reasoningSummary: { type: Type.STRING },
              responsePlanSummary: { type: Type.STRING },
              conflictsDetected: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['reasoningSummary', 'responsePlanSummary', 'conflictsDetected'],
          },
        },
      });
      const masterData = safeJsonParse(masterResp.text, {
        reasoningSummary: 'Synthesized 5 specialist outputs into an actionable response plan awaiting human approval.',
        responsePlanSummary: 'Coordinated multi-agent relief plan ready for administrator review and dispatch authorization.',
        conflictsDetected: [] as string[],
      });
      agentResults.unshift({
        agentName: 'Master Orchestrator',
        status: masterData.conflictsDetected.length > 0 ? 'Warning' : 'Completed',
        reasoningSummary: masterData.reasoningSummary,
        outputSummary: masterData.responsePlanSummary,
        executionTimeMs: Date.now() - t6,
        structuredData: masterData,
      });

      // Assemble deterministic validated mission proposals from agent outputs & real entity IDs
      const reqMap = new Map<string, Record<string, unknown>>(
        openRequests.map((r: Record<string, unknown>) => [String(r.id), r])
      );
      const whMap = new Map<string, Record<string, unknown>>(
        warehouses.map((w: Record<string, unknown>) => [String(w.id), w])
      );
      const invMap = new Map<string, Record<string, unknown>>(
        inventory.map((i: Record<string, unknown>) => [String(i.id), i])
      );
      const vehMap = new Map<string, Record<string, unknown>>(
        availableVehicles.map((v: Record<string, unknown>) => [String(v.id), v])
      );
      const usedVehicles = new Set<string>();

      const recommendedMissions = supplyData.allocations
        .map((alloc) => {
          const reqObj = reqMap.get(alloc.requestId);
          if (!reqObj) return null;
          const whObj = whMap.get(alloc.warehouseId) || warehouses[0];
          if (!whObj) return null;

          const fleetPick = fleetData.vehicleAssignments.find((f) => f.requestId === alloc.requestId);
          let vehObj = fleetPick ? vehMap.get(fleetPick.vehicleId) : undefined;
          if (!vehObj || usedVehicles.has(String(vehObj.id))) {
            vehObj = availableVehicles.find((v: Record<string, unknown>) => !usedVehicles.has(String(v.id)));
          }
          if (vehObj) usedVehicles.add(String(vehObj.id));

          const routePick = routeData.routes.find((rt) => rt.requestId === alloc.requestId);
          const prioPick = prioData.rankedRequests.find((p) => p.requestId === alloc.requestId);

          const validItems = alloc.items
            .map((it) => {
              const realInv = invMap.get(it.inventoryItemId);
              if (!realInv) return null;
              const avail = Number(realInv.availableQty || 0);
              const qty = Math.max(0, Math.min(avail, Math.round(it.quantity)));
              if (qty <= 0) return null;
              return {
                inventoryItemId: String(realInv.id),
                itemName: String(realInv.name),
                category: String(realInv.category),
                quantity: qty,
                unit: String(realInv.unit),
              };
            })
            .filter(Boolean);

          const validSev = ['Critical', 'High', 'Medium', 'Low'].includes(String(prioPick?.recommendedSeverity))
            ? prioPick!.recommendedSeverity
            : String(reqObj.severity || 'High');

          return {
            requestId: String(reqObj.id),
            requestLocationName: String(reqObj.locationName),
            priority: validSev,
            originWarehouseId: String(whObj.id),
            originWarehouseName: String(whObj.name),
            vehicleId: vehObj ? String(vehObj.id) : '',
            vehicleCallsign: vehObj ? String(vehObj.callsign) : 'Unassigned (Pending Fleet)',
            driverName: vehObj ? String(vehObj.driverName) : 'Pending Assignment',
            allocatedSupplies: validItems,
            routeSummary: routePick?.routeSummary || `${whObj.name} -> ${reqObj.locationName} primary corridor`,
            routeDistanceKm: Number((routePick?.routeDistanceKm ?? 14.5).toFixed(1)),
            estimatedMinutes: Math.max(5, Math.round(routePick?.estimatedMinutes ?? 28)),
            routeVerifiedNote:
              routePick?.routeVerifiedNote ||
              'Unverified corridor assumption: Verify floodwater clearance with field scouts and Google Maps traffic before departure.',
            rationale: prioPick?.reason || 'Matched by multi-agent supply & fleet optimization.',
          };
        })
        .filter(Boolean);

      return res.json({
        orchestrationId,
        disasterId: disaster.id,
        totalExecutionMs: Date.now() - pipelineStart,
        agents: agentResults,
        priorityUpdates: prioData.rankedRequests.filter((p) => reqMap.has(p.requestId)),
        recommendedMissions,
        responsePlanSummary: masterData.responsePlanSummary,
        conflictsDetected: masterData.conflictsDetected,
        shortageWarnings: supplyData.shortageWarnings,
      });
    } catch (error) {
      console.error('Orchestration error:', error);
      return res.status(500).json({
        error: extractReadableError(error, 'Failed to run Gemini multi-agent orchestration.'),
      });
    }
  });

  // Emergency Situation Summary
  app.post('/api/ai/situation-summary', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Set GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    try {
      const response = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify(req.body),
        config: {
          systemInstruction:
            'You are the RESQ AI Situation Summary engine. Produce a crisp, factual 3-sentence executive briefing and up to 3 resource shortage predictions strictly from the provided operational snapshot. Never invent numbers or locations.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              shortagePredictions: { type: Type.ARRAY, items: { type: Type.STRING } },
              immediateFocus: { type: Type.STRING },
            },
            required: ['summary', 'shortagePredictions', 'immediateFocus'],
          },
        },
      });
      return res.json(safeJsonParse(response.text, { summary: 'No summary available.', shortagePredictions: [], immediateFocus: '' }));
    } catch (error) {
      console.error('Situation summary error:', error);
      return res.status(500).json({ error: extractReadableError(error, 'Situation summary failed.') });
    }
  });

  // Priority Score Calculation
  app.post('/api/ai/priority-score', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Set GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    try {
      const response = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify(req.body),
        config: {
          systemInstruction:
            'You are the RESQ AI Emergency Prioritization Agent. Score the emergency request from 0 to 100 based on urgency, affected people, supply requirements, and inventory availability. Provide a concise 1-2 sentence explanation.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              priorityScore: { type: Type.INTEGER },
              recommendedSeverity: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ['priorityScore', 'recommendedSeverity', 'reason'],
          },
        },
      });
      return res.json(safeJsonParse(response.text, { priorityScore: 70, recommendedSeverity: 'High', reason: 'Evaluated request urgency.' }));
    } catch (error) {
      console.error('Priority score error:', error);
      return res.status(500).json({ error: extractReadableError(error, 'Priority scoring failed.') });
    }
  });

  // Natural Language Command Center Assistant
  app.post('/api/ai/assistant', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Set GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Question cannot be empty.' });
    }

    try {
      const response = await generateContentWithResilience(ai, {
        model: MODEL_NAME,
        contents: JSON.stringify({
          question,
          operationalSnapshot: req.body?.snapshot || {},
        }),
        config: {
          systemInstruction:
            'You are the RESQ AI Natural Language Command Center Assistant. Answer the administrator question accurately using ONLY the provided operationalSnapshot JSON. Cite exact request IDs, warehouse names, vehicle callsigns, quantities, and mission statuses. If data is missing or unavailable, explicitly state that it is unavailable rather than inventing facts.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      return res.json({ answer: response.text || 'No response generated.' });
    } catch (error) {
      console.error('Assistant error:', error);
      return res.status(500).json({ error: extractReadableError(error, 'Assistant query failed.') });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const allowedHosts = new Set<string>(['.run.app']);
    if (process.env.NG_ALLOWED_HOSTS) {
      for (const h of process.env.NG_ALLOWED_HOSTS.split(',')) {
        const trimmed = h.trim();
        if (trimmed) allowedHosts.add(trimmed);
      }
    }
    if (process.env.APP_URL) {
      try {
        allowedHosts.add(new URL(process.env.APP_URL).hostname);
      } catch {
        // Ignore invalid APP_URL placeholder
      }
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: Array.from(allowedHosts),
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RESQ AI server listening on http://0.0.0.0:${PORT}`);
  });
}

run().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
