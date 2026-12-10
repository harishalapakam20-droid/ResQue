import React from 'react';
import { ShieldAlert, Truck, Cpu, MapPin, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function SignInScreen() {
  const { signInWithGoogle, authError } = useAuth();

  return (
    <div className="min-h-screen bg-[#080B12] text-slate-100 flex flex-col justify-between p-6 lg:p-12">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-yellow-400 text-[#080B12] flex items-center justify-center font-bold text-lg">
            R
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">RESQ AI</span>
        </div>
        <span className="text-xs text-slate-400 font-mono">Emergency Supply Chain Command</span>
      </header>

      <main className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-12">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-mono text-cyan-400 tracking-wide">
            AUTONOMOUS EMERGENCY LOGISTICS &amp; HUMAN-IN-THE-LOOP DISPATCH
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold text-slate-100 leading-tight [text-wrap:balance]">
            Coordinate multi-agent disaster relief with verified oversight.
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-xl">
            RESQ AI unifies live Google Maps routing, warehouse inventory reservation, fleet tracking, and six specialized Gemini intelligence agents inside a single operational command center.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-cyan-400 text-sm font-semibold">
                <Cpu className="w-4 h-4" />
                <span>6-Agent Gemini Swarm</span>
              </div>
              <p className="text-xs text-slate-400">
                Disaster intelligence, prioritization, inventory matching, fleet coordination, and hazard-aware routing.
              </p>
            </div>
            <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-yellow-400 text-sm font-semibold">
                <ShieldAlert className="w-4 h-4" />
                <span>Human Approval Gate</span>
              </div>
              <p className="text-xs text-slate-400">
                AI prepares dispatch plans, while human operators retain explicit authorization before vehicle dispatch.
              </p>
            </div>
            <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-green-400 text-sm font-semibold">
                <MapPin className="w-4 h-4" />
                <span>Google Maps &amp; Weather</span>
              </div>
              <p className="text-xs text-slate-400">
                Interactive disaster zones, shelters, warehouses, vehicle pins, and corridor route calculation.
              </p>
            </div>
            <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-orange-400 text-sm font-semibold">
                <Truck className="w-4 h-4" />
                <span>Zero-Negative Inventory</span>
              </div>
              <p className="text-xs text-slate-400">
                Atomic stock reservations, expiry alerts, and automatic deduction upon mission delivery.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-8 space-y-6">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-slate-100">Operator Sign In</h2>
              <p className="text-sm text-slate-400">
                Authenticate with Google to access Firestore-backed emergency operations and role-based command controls.
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-md bg-red-500/10 border border-red-500/40 text-xs text-red-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-md bg-yellow-400 text-[#080B12] font-semibold text-sm hover:bg-yellow-300 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In with Google
            </button>

            <div className="pt-4 border-t border-slate-800 text-xs text-slate-400 space-y-1">
              <p>Decision-Support &amp; Training Simulation Platform.</p>
              <p>AI recommendations require human confirmation prior to dispatch.</p>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto border-t border-slate-800/80 pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>RESQ AI Emergency Operations Platform</span>
        <span>Secured with Firebase Authentication &amp; Role-Based Access Control</span>
      </footer>
    </div>
  );
}
