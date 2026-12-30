"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, Check, HelpCircle, Shield, ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import DynamicPricingCalculator from "@/components/public/DynamicPricingCalculator";
import PricingTable from "@/components/public/PricingTable";
import RoiCalculator from "@/components/public/RoiCalculator";
import { AVAILABLE_ADDONS, OPTIONAL_MODULES, PRICING_GOVERNANCE } from "@/lib/plans";

export default function PricingPage() {
  const [showPresets, setShowPresets] = useState(false);

  const addOns = [
    {
      name: AVAILABLE_ADDONS.ai_tokens_500k.name,
      price: `৳${AVAILABLE_ADDONS.ai_tokens_500k.unitPriceBdt.toLocaleString()}`,
      unit: `per ${AVAILABLE_ADDONS.ai_tokens_500k.unitsIncluded.toLocaleString()} tokens (draft)`,
      description: "Optional extra Gemini token capacity for institutions exceeding their monthly AI drafting allowance.",
    },
    {
      name: AVAILABLE_ADDONS.sms_bundle_500.name,
      price: `৳${AVAILABLE_ADDONS.sms_bundle_500.unitPriceBdt.toLocaleString()}`,
      unit: `per ${AVAILABLE_ADDONS.sms_bundle_500.unitsIncluded} SMS credits (draft)`,
      description: "Transactional SMS bundle for parent attendance and notice alerts via configured Bangladesh SMS gateways.",
    },
    {
      name: OPTIONAL_MODULES.module_custom_domain.name,
      price: `৳${OPTIONAL_MODULES.module_custom_domain.priceMonthlyBdt.toLocaleString()}`,
      unit: "/month (draft)",
      description: OPTIONAL_MODULES.module_custom_domain.description,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans">
      <PublicNavbar />

      <main className="pt-36 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-24">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Transparent, Capacity-Based Pricing for Schools &amp; Academies
          </h1>
          <p className="text-slate-400 text-sm sm:text-base">
            Estimate monthly and annual EducationOS plans based on your active student count and required modules in Bangladesh.
          </p>
        </div>

        {/* Dynamic Pricing Engine Calculator (Primary Experience) */}
        <div>
          <DynamicPricingCalculator />
        </div>

        {/* Collapsible Preset Plan Reference */}
        <div className="pt-6 border-t border-slate-800 text-center">
          <button
            type="button"
            onClick={() => setShowPresets(!showPresets)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-colors"
          >
            <span>{showPresets ? "Hide Preset Reference Packages" : "Looking for standard preset tiers? View reference catalogue"}</span>
            {showPresets ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showPresets && (
            <div className="mt-12 text-left animate-in fade-in duration-300">
              <PricingTable />
            </div>
          )}
        </div>

        {/* Granular Add-ons */}
        <div className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
              Flexible Capacity Add-ons
            </h2>
            <p className="text-slate-400 text-sm">
              Scale communication, AI capacity, and custom domain hosting independently as your campus expands.{" "}
              <span className="text-amber-400 font-mono text-xs">
                ({PRICING_GOVERNANCE.status} · {PRICING_GOVERNANCE.version})
              </span>
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {addOns.map((addon, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3"
              >
                <h3 className="font-bold text-white text-base">{addon.name}</h3>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-indigo-400 font-mono">
                    {addon.price}
                  </span>
                  <span className="text-xs text-slate-400">{addon.unit}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {addon.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive ROI Calculator */}
        <div>
          <RoiCalculator />
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
