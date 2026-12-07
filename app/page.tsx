"use client";

import React, { useEffect, useState } from "react";
import { AnalysisResult, getAnalyzer, NutritionInfo } from "@/lib/analyzers";

interface HistoryEntry {
  id: number;
  productName: string;
  profileName: string;
  servingSize: string;
  score: number;
  rating: string;
  analyzedAt: string;
}

function compressImage(
  file: File,
  maxWidth = 1024
): Promise<{ base64: string; preview: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = (e) => {
      img.src = e.target?.result as string;
    };
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas not supported"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
      resolve({ base64: dataUrl.split(",")[1], preview: dataUrl });
    };
    img.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Home() {
  const [isDark, setIsDark] = useState(true);
  const [productName, setProductName] = useState("");
  const [profileMode, setProfileMode] = useState("standard");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nutrition, setNutrition] = useState<NutritionInfo | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [activeProfile, setActiveProfile] = useState<string>("");
  const [rawJson, setRawJson] = useState<string>("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const saved = localStorage.getItem("nutriscan_history");
      if (saved) setHistory(JSON.parse(saved));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setLoading(true);

    try {
      const { base64, preview } = await compressImage(file);
      setPreviewUrl(preview);

      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64Image: base64, mimeType: "image/jpeg" }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scan failed");

      const name = productName.trim() || file.name.replace(/\.[^/.]+$/, "");
      const parsed: NutritionInfo = {
        productName: name,
        servingSize: data.servingSize || "1 Serving",
        calories: Number(data.calories) || 0,
        totalFatGrams: Number(data.totalFatGrams) || 0,
        sugarGrams: Number(data.sugarGrams) || 0,
        sodiumMilligrams: Number(data.sodiumMilligrams) || 0,
        proteinGrams: Number(data.proteinGrams) || 0,
      };

      const analyzer = getAnalyzer(profileMode);
      const result = analyzer.analyze(parsed);

      setNutrition(parsed);
      setAnalysis(result);
      setActiveProfile(analyzer.profileName);
      setRawJson(JSON.stringify(data, null, 2));

      const entry: HistoryEntry = {
        id: Date.now(),
        productName: parsed.productName,
        profileName: analyzer.profileName,
        servingSize: parsed.servingSize,
        score: result.healthScore,
        rating: result.rating,
        analyzedAt: result.analyzedAt,
      };
      const updated = [entry, ...history].slice(0, 20);
      setHistory(updated);
      localStorage.setItem("nutriscan_history", JSON.stringify(updated));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem("nutriscan_history");
  };

  const scoreColor = !analysis
    ? "text-emerald-500 border-emerald-500"
    : analysis.healthScore >= 80
      ? "text-emerald-500 border-emerald-500"
      : analysis.healthScore >= 50
        ? "text-amber-500 border-amber-500"
        : "text-red-500 border-red-500";

  const bgMain = isDark
    ? "bg-slate-950 text-slate-100"
    : "bg-slate-100 text-slate-900";
  const card = isDark
    ? "bg-slate-900 border-slate-800"
    : "bg-white border-slate-200";
  const subCard = isDark
    ? "bg-slate-950 border-slate-800"
    : "bg-slate-50 border-slate-200";
  const muted = isDark ? "text-slate-400" : "text-slate-500";

  return (
    <main className={`min-h-screen p-4 md:p-8 transition-colors ${bgMain}`}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white font-bold text-xl flex items-center justify-center">
              N
            </div>
            <div>
              <h1 className="text-xl font-bold">NutriScan AI</h1>
              <p className={`text-xs ${muted}`}>
                Gemini Vision Nutrition Label Analyzer
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsDark(!isDark)}
            className={`px-4 py-2 rounded-full border text-sm font-medium cursor-pointer ${card}`}
          >
            {isDark ? "☀️ Light Mode" : "🌙 Dark Mode"}
          </button>
        </header>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel */}
          <section className={`p-5 rounded-2xl border space-y-4 ${card}`}>
            <h2 className="font-semibold text-base">1. Configure Scan</h2>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${muted}`}>
                PRODUCT NAME
              </label>
              <input
                type="text"
                placeholder="e.g., Kellogg's Muesli"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${subCard}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${muted}`}>
                HEALTH PROFILE
              </label>
              <select
                value={profileMode}
                onChange={(e) => setProfileMode(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${subCard}`}
              >
                <option value="standard">General Wellness (Standard)</option>
                <option value="low-sugar">Low-Sugar / Diabetic Guard</option>
                <option value="high-protein">
                  High-Protein / Fitness Builder
                </option>
                <option value="low-sodium">Low-Sodium / Heart Health</option>
                <option value="calorie-watch">
                  Calorie Watch / Weight Management
                </option>
              </select>
            </div>

            <label className="block w-full text-center py-3 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm cursor-pointer transition">
              {loading
                ? "Analyzing with Gemini AI..."
                : "📷 Scan or Upload Label"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                disabled={loading}
                className="hidden"
              />
            </label>

            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-red-400 text-xs">
                {error}
              </div>
            )}

            <div
              className={`h-64 rounded-xl border flex items-center justify-center overflow-hidden ${subCard}`}
            >
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Nutrition label preview"
                  className="max-h-full object-contain p-2"
                />
              ) : (
                <p className={`text-xs ${muted}`}>No label selected yet</p>
              )}
            </div>
          </section>

          {/* Right Panel */}
          <section className="lg:col-span-2 space-y-6">
            <div className={`p-6 rounded-2xl border space-y-5 ${card}`}>
              {/* Title & Score */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold">
                    {nutrition ? nutrition.productName : "Ready to Scan"}
                  </h2>
                  <p className={`text-xs mt-1 ${muted}`}>
                    {nutrition && analysis
                      ? `Evaluated using ${activeProfile} • Serving: ${nutrition.servingSize} • ${analysis.analyzedAt}`
                      : "Upload or snap a photo of a nutrition label to get started."}
                  </p>
                </div>

                <div
                  className={`px-5 py-2.5 rounded-xl border-2 text-center min-w-36 ${subCard} ${scoreColor}`}
                >
                  <div className="text-2xl font-bold">
                    {analysis ? `${analysis.healthScore} / 100` : "-- / 100"}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide">
                    {analysis ? analysis.rating : "AWAITING SCAN"}
                  </div>
                </div>
              </div>

              {/* 5 Nutrient Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  {
                    label: "CALORIES",
                    val: `${nutrition?.calories ?? 0} kcal`,
                    color: "",
                  },
                  {
                    label: "TOTAL FAT",
                    val: `${nutrition?.totalFatGrams ?? 0} g`,
                    color: "",
                  },
                  {
                    label: "SUGARS",
                    val: `${nutrition?.sugarGrams ?? 0} g`,
                    color: "text-sky-400",
                  },
                  {
                    label: "SODIUM",
                    val: `${nutrition?.sodiumMilligrams ?? 0} mg`,
                    color: "",
                  },
                  {
                    label: "PROTEIN",
                    val: `${nutrition?.proteinGrams ?? 0} g`,
                    color: "text-emerald-500",
                  },
                ].map((tile) => (
                  <div
                    key={tile.label}
                    className={`p-3 rounded-xl border ${subCard}`}
                  >
                    <div className={`text-[10px] font-semibold ${muted}`}>
                      {tile.label}
                    </div>
                    <div className={`text-lg font-bold mt-1 ${tile.color}`}>
                      {tile.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Insights & Score Breakdown */}
              <div>
                <h3 className={`text-xs font-semibold mb-2 ${muted}`}>
                  DIETARY INSIGHTS &amp; SCORE BREAKDOWN (BASE: 100 PTS)
                </h3>
                <div
                  className={`p-4 rounded-xl border space-y-2 text-sm min-h-30 ${subCard}`}
                >
                  {!analysis ? (
                    <p className={muted}>
                      Scan a label to view warnings, positives, and score
                      deductions.
                    </p>
                  ) : (
                    <>
                      {analysis.warnings.map((w, i) => (
                        <p key={`w-${i}`}>⚠️ {w}</p>
                      ))}
                      {analysis.positives.map((p, i) => (
                        <p key={`p-${i}`}>✅ {p}</p>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Collapsible Raw JSON */}
              {rawJson && (
                <details className={`p-3 rounded-xl border text-xs ${subCard}`}>
                  <summary className={`cursor-pointer font-medium ${muted}`}>
                    View Raw Gemini JSON Output
                  </summary>
                  <pre className="mt-2 overflow-x-auto font-mono">
                    {rawJson}
                  </pre>
                </details>
              )}
            </div>

            {/* Local History */}
            <div className={`p-5 rounded-2xl border space-y-3 ${card}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">
                  Recent Scan History (Saved on Device)
                </h3>
                {history.length > 0 && (
                  <button
                    onClick={clearHistory}
                    className="text-xs text-red-400 hover:underline cursor-pointer"
                  >
                    Clear History
                  </button>
                )}
              </div>
              <div
                className={`p-3 rounded-xl border max-h-48 overflow-y-auto space-y-2 text-xs ${subCard}`}
              >
                {history.length === 0 ? (
                  <p className={muted}>No scans saved yet.</p>
                ) : (
                  history.map((h) => (
                    <div
                      key={h.id}
                      className="flex justify-between gap-2 border-b border-slate-800/40 pb-1.5 last:border-none"
                    >
                      <span>
                        [{h.analyzedAt}] <strong>{h.productName}</strong> (
                        {h.profileName} • {h.servingSize})
                      </span>
                      <span className="font-semibold text-emerald-500 shrink-0">
                        {h.score}/100
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
