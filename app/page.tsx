"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  analyzeNutrition,
  HealthProfile,
  ScanResult,
} from "@/lib/analyzers";

interface UIScanResult extends ScanResult {
  id: string;
  iconBg: string;
  emoji: string;
}

const STORAGE_KEY = "nutriscan_history_v1";

const SAMPLE_PRODUCTS: UIScanResult[] = [
  {
    id: "muesli",
    productName: "Kellogg's Muesli Fruit & Nut",
    profile: "General Wellness (Standard)",
    servingLabel: "45g (1/2 cup)",
    servingGrams: 45,
    calories: 195,
    totalFat: 3.2,
    sugars: 9.5,
    sodium: 115,
    protein: 4.8,
    fiber: 4.1,
    score: 97,
    verdictLabel: "Good Fit",
    iconBg: "#E6D5B8",
    emoji: "🥣",
    insights: [
      {
        type: "warning",
        title: "Moderate Sugar",
        badge: "9.5g • 19% DV",
        description:
          "Contributes nearly a fifth of daily sugar limits. Pair with protein or fiber to steady absorption.",
      },
      {
        type: "positive",
        title: "Good Fiber Source",
        badge: "4.1g fiber",
        description:
          "Slows carbohydrate digestion and helps blunt the sugar curve.",
      },
    ],
    breakdown: [
      { label: "Base Wellness Score", delta: 100, reason: "Starting baseline" },
      {
        label: "Dietary Fiber (4.1g)",
        delta: +5,
        reason: "High whole-grain & fruit fiber bonus",
      },
      {
        label: "Added & Fruit Sugars (9.5g)",
        delta: -8,
        reason: "19% of 50g daily sugar cap",
      },
    ],
  },
  {
    id: "yogurt",
    productName: "Plain Greek Yogurt (2%)",
    profile: "General Wellness (Standard)",
    servingLabel: "170g (1 container)",
    servingGrams: 170,
    calories: 130,
    totalFat: 3.5,
    sugars: 6.0,
    sodium: 65,
    protein: 17.0,
    fiber: 0,
    score: 94,
    verdictLabel: "Good Fit",
    iconBg: "#DCE8F2",
    emoji: "🥛",
    insights: [
      {
        type: "positive",
        title: "High Protein Density",
        badge: "17.0g protein",
        description:
          "Supports satiety and muscle recovery with minimal saturated fat.",
      },
      {
        type: "positive",
        title: "Low Sodium Profile",
        badge: "65mg • 3% DV",
        description:
          "Well below daily sodium thresholds for everyday snacking.",
      },
    ],
    breakdown: [
      { label: "Base Wellness Score", delta: 100, reason: "Starting baseline" },
      {
        label: "Protein Density (17g)",
        delta: +4,
        reason: "Strong protein-to-calorie ratio",
      },
      {
        label: "Natural Lactose Sugar (6g)",
        delta: -10,
        reason: "12% DV natural milk sugars",
      },
    ],
  },
  {
    id: "cola",
    productName: "Sparkling Cola",
    profile: "General Wellness (Standard)",
    servingLabel: "330ml (1 can)",
    servingGrams: 330,
    calories: 139,
    totalFat: 0,
    sugars: 35.0,
    sodium: 15,
    protein: 0,
    fiber: 0,
    score: 42,
    verdictLabel: "Limit Intake",
    iconBg: "#F2D8D5",
    emoji: "🥤",
    insights: [
      {
        type: "warning",
        title: "High Added Sugar Spike",
        badge: "35.0g • 70% DV",
        description:
          "Delivers 70% of daily recommended sugar in a single liquid serving with zero fiber.",
      },
    ],
    breakdown: [
      { label: "Base Wellness Score", delta: 100, reason: "Starting baseline" },
      {
        label: "Excess Liquid Sugar (35g)",
        delta: -48,
        reason: "Rapid glycemic impact",
      },
      {
        label: "Zero Protein / Fiber",
        delta: -10,
        reason: "No satiety buffer",
      },
    ],
  },
];

// External store for SSR-safe localStorage history without useEffect setState
const DEFAULT_HISTORY: UIScanResult[] = [SAMPLE_PRODUCTS[1], SAMPLE_PRODUCTS[0]];
const historyListeners = new Set<() => void>();
let cachedRawHistory: string | null = null;
let cachedParsedHistory: UIScanResult[] = DEFAULT_HISTORY;

function subscribeHistory(callback: () => void) {
  historyListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    historyListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getHistorySnapshot(): UIScanResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawHistory) return cachedParsedHistory;
    cachedRawHistory = raw;
    if (!raw) {
      cachedParsedHistory = DEFAULT_HISTORY;
    } else {
      const parsed = JSON.parse(raw);
      cachedParsedHistory = Array.isArray(parsed) ? parsed : DEFAULT_HISTORY;
    }
  } catch {
    cachedParsedHistory = DEFAULT_HISTORY;
  }
  return cachedParsedHistory;
}

function getServerHistorySnapshot(): UIScanResult[] {
  return DEFAULT_HISTORY;
}

export default function NutriScanPage() {
  const [darkMode, setDarkMode] = useState(false);
  const [currentScan, setCurrentScan] = useState<UIScanResult>(SAMPLE_PRODUCTS[0]);
  const [productNameInput, setProductNameInput] = useState(
    SAMPLE_PRODUCTS[0].productName
  );
  const [selectedProfile, setSelectedProfile] = useState<HealthProfile>(
    "General Wellness (Standard)"
  );
  const [multiplier, setMultiplier] = useState<number>(1);
  const [unitMode, setUnitMode] = useState<"serving" | "100g">("serving");
  const [activeTab, setActiveTab] = useState<"insights" | "breakdown">("insights");
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const history = useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getServerHistorySnapshot
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const updateHistory = (updater: (prev: UIScanResult[]) => UIScanResult[]) => {
    const next = updater(getHistorySnapshot());
    const serialized = JSON.stringify(next);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
      cachedRawHistory = serialized;
      cachedParsedHistory = next;
    } catch {
      // Ignore storage quota or private-mode errors
    }
    historyListeners.forEach((listener) => listener());
  };

  // Scale nutrients dynamically for 1x/2x servings or Per 100g
  const scaled = useMemo(() => {
    const factor =
      unitMode === "100g" ? 100 / Math.max(currentScan.servingGrams, 1) : multiplier;

    const calories = Math.round(currentScan.calories * factor);
    const totalFat = +(currentScan.totalFat * factor).toFixed(1);
    const sugars = +(currentScan.sugars * factor).toFixed(1);
    const sodium = Math.round(currentScan.sodium * factor);
    const protein = +(currentScan.protein * factor).toFixed(1);

    const dv = {
      cal: Math.min(100, Math.round((calories / 2000) * 100)),
      fat: Math.min(100, Math.round((totalFat / 78) * 100)),
      sugar: Math.min(100, Math.round((sugars / 50) * 100)),
      sodium: Math.min(100, Math.round((sodium / 2300) * 100)),
      protein: Math.min(100, Math.round((protein / 50) * 100)),
    };

    return { calories, totalFat, sugars, sodium, protein, dv };
  }, [currentScan, multiplier, unitMode]);

  const loadSample = (sample: UIScanResult) => {
    const rescored = analyzeNutrition(sample, selectedProfile);
    setCurrentScan({
      ...rescored,
      id: sample.id,
      iconBg: sample.iconBg,
      emoji: sample.emoji,
    });
    setProductNameInput(sample.productName);
    setMultiplier(1);
    setUnitMode("serving");
    setScanError(null);
  };

  const handleProfileChange = (prof: HealthProfile) => {
    setSelectedProfile(prof);
    setCurrentScan((prev) => {
      const rescored = analyzeNutrition(prev, prof);
      return {
        ...rescored,
        id: prev.id,
        iconBg: prev.iconBg,
        emoji: prev.emoji,
      };
    });
  };

  const handleReset = () => {
    const defaultProfile: HealthProfile = "General Wellness (Standard)";
    setSelectedProfile(defaultProfile);
    setCurrentScan(SAMPLE_PRODUCTS[0]);
    setProductNameInput(SAMPLE_PRODUCTS[0].productName);
    setMultiplier(1);
    setUnitMode("serving");
    setScanError(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    setScanError(null);

    try {
      const formData = new FormData();
      formData.append("image", file);
      formData.append("productName", productNameInput);
      formData.append("profile", selectedProfile);

      const res = await fetch("/api/scan", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) {
        setScanError(
          data.error || "Could not read nutrition label. Try a clearer photo."
        );
        return;
      }

      const newScan: UIScanResult = {
        ...data,
        id: crypto.randomUUID(),
        iconBg: "#DCEAD5",
        emoji: "🥗",
      };

      setCurrentScan(newScan);
      setProductNameInput(newScan.productName);
      setMultiplier(1);
      setUnitMode("serving");
      updateHistory((prev) => [newScan, ...prev.slice(0, 7)]);
    } catch {
      setScanError("Network error while contacting /api/scan.");
    } finally {
      setIsScanning(false);
      e.target.value = "";
    }
  };

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference -
    (Math.min(100, Math.max(0, currentScan.score)) / 100) * circumference;

  return (
    <div className="min-h-screen pb-14">
      {/* Top Navbar */}
      <header className="border-b border-(--border-card) bg-(--bg-canvas)/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-340 items-center justify-between px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1c3518] text-[#e9f2e1] shadow-sm">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2" />
                <path d="M9 15c3.5 0 6-2.5 6-6-3.5 0-6 2.5-6 6Z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight">
                NutriScan AI
              </h1>
              <p className="text-xs text-(--text-muted)">
                Gemini Vision Label Analyzer
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() =>
                historyRef.current?.scrollIntoView({ behavior: "smooth" })
              }
              className="flex items-center gap-2 rounded-full border border-(--border-card) bg-(--bg-card) px-3.5 py-1.5 text-xs font-semibold shadow-[0_2px_0_var(--shadow-lip)] transition hover:brightness-95"
            >
              <span>🕒 History</span>
              <span className="rounded-full bg-(--bg-well) px-2 py-0.5 font-mono text-[11px]">
                {history.length}
              </span>
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              className="flex items-center gap-1.5 rounded-full border border-(--border-card) bg-(--bg-card) px-3.5 py-1.5 text-xs font-semibold shadow-[0_2px_0_var(--shadow-lip)] transition hover:brightness-95"
            >
              <span>{darkMode ? "☀️ Light Mode" : "🌙 Dark Mode"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Bento Grid */}
      <main className="mx-auto mt-6 grid max-w-340 grid-cols-1 gap-6 px-4 sm:px-8 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-6 lg:col-span-4">
          {/* 1. Scan Setup Card */}
          <section className="tactile-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#dde8d3] text-xs text-[#23421e]">
                  🎛️
                </span>
                <h2 className="text-base font-bold">Scan Setup</h2>
              </div>
              <button
                onClick={handleReset}
                className="rounded-full border border-(--border-card) bg-(--bg-card) px-3 py-1 text-xs font-semibold text-(--text-muted) transition hover:text-(--text-primary)"
              >
                ↻ Reset
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                  Product Name
                </label>
                <input
                  type="text"
                  value={productNameInput}
                  onChange={(e) => {
                    setProductNameInput(e.target.value);
                    setCurrentScan((prev) => ({
                      ...prev,
                      productName: e.target.value || "Untitled Product",
                    }));
                  }}
                  className="w-full rounded-xl border border-(--border-card) bg-(--bg-input) px-3.5 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-(--accent-sage)"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                  Health Profile
                </label>
                <select
                  value={selectedProfile}
                  onChange={(e) =>
                    handleProfileChange(e.target.value as HealthProfile)
                  }
                  className="w-full rounded-xl border border-(--border-card) bg-(--bg-input) px-3.5 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-(--accent-sage)"
                >
                  <option>General Wellness (Standard)</option>
                  <option>Diabetes / Low Sugar</option>
                  <option>Hypertension / Low Sodium</option>
                  <option>High Protein / Fitness</option>
                </select>
              </div>
            </div>
          </section>

          {/* 2. Label Capture Card */}
          <section className="tactile-card p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f3e1d5] text-xs text-[#8a4b25]">
                📷
              </span>
              <h2 className="text-base font-bold">Label Capture</h2>
            </div>

            {/* Direct Camera Input */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="hidden"
            />

            {/* Gallery / File Picker Input */}
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div className="mb-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => cameraInputRef.current?.click()}
                disabled={isScanning}
                className="flex items-center justify-center gap-1.5 rounded-full bg-(--accent-sage) px-3 py-3 text-xs font-bold text-[#162b13] shadow-[0_3px_0_var(--accent-sage-dark)] transition hover:brightness-105 active:translate-y-0.5 disabled:opacity-60"
              >
                <span>📷</span>
                <span>{isScanning ? "Scanning..." : "Take Photo"}</span>
              </button>

              <button
                onClick={() => galleryInputRef.current?.click()}
                disabled={isScanning}
                className="flex items-center justify-center gap-1.5 rounded-full border border-(--border-card) bg-(--bg-well) px-3 py-3 text-xs font-bold text-(--text-primary) shadow-[0_3px_0_var(--shadow-lip)] transition hover:brightness-95 active:translate-y-0.5 disabled:opacity-60"
              >
                <span>🖼️</span>
                <span>From Gallery</span>
              </button>
            </div>

            {scanError && (
              <div className="mb-3 rounded-xl border border-[#d48b7a] bg-[#f9e7e3] px-3 py-2 text-xs font-medium text-[#8f2d19]">
                {scanError}
              </div>
            )}

            <div className="rounded-2xl border border-dashed border-(--border-card) bg-(--bg-well)/60 p-3.5">
              <div className="mb-2.5 flex items-center justify-between font-mono text-[11px]">
                <span className="font-bold uppercase tracking-wider text-(--text-muted)">
                  Captured Label
                </span>
                <span className="font-bold text-[#2f6627]">Verified</span>
              </div>

              <div className="rounded-xl border border-(--border-card) bg-(--bg-card) p-3.5 font-mono text-xs">
                <div className="mb-2.5 flex items-baseline justify-between border-b border-(--border-card) pb-2">
                  <span className="font-sans text-sm font-bold">
                    Nutrition Facts
                  </span>
                  <span className="text-[11px] text-(--text-muted)">
                    Serving: {currentScan.servingGrams}g
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-(--text-muted)">Calories</span>
                    <span className="font-bold">{currentScan.calories} kcal</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-(--text-muted)">Total Fat</span>
                    <span className="font-bold">{currentScan.totalFat} g</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-(--text-muted)">Sugars</span>
                    <span className="font-bold">{currentScan.sugars} g</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-(--text-muted)">Sodium</span>
                    <span className="font-bold">{currentScan.sodium} mg</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-(--text-muted)">Protein</span>
                    <span className="font-bold">{currentScan.protein} g</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Quick Sample Labels Card */}
          <section className="tactile-card p-5">
            <div className="mb-3.5 flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#dce8f8] text-xs text-[#25548a]">
                ⚡
              </span>
              <h2 className="text-base font-bold">Quick Sample Labels</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {SAMPLE_PRODUCTS.map((sample) => (
                <button
                  key={sample.id}
                  onClick={() => loadSample(sample)}
                  className="flex items-center gap-2 rounded-full border border-(--border-card) bg-(--bg-well) px-3 py-1.5 text-xs font-semibold transition hover:border-(--accent-sage-dark) hover:brightness-95"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[11px]"
                    style={{ backgroundColor: sample.iconBg }}
                  >
                    {sample.emoji}
                  </span>
                  <span>{sample.productName.replace(" Fruit & Nut", "")}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Hero Nutrition Verdict Banner */}
          <section className="tactile-verdict flex flex-col justify-between gap-4 p-6 text-[#152912] sm:flex-row sm:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8eedc] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#1e3819]">
                ⚡ Nutrition Verdict
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {currentScan.productName}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#1f3b1a]/85">
                {currentScan.profile.replace(" (Standard)", "")}
              </p>
            </div>

            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="rgba(21, 41, 18, 0.18)"
                  strokeWidth="7"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="#172e14"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-black leading-none">
                  {currentScan.score}
                </span>
                <span className="mt-0.5 text-[10px] font-bold">
                  {currentScan.verdictLabel}
                </span>
              </div>
            </div>
          </section>

          {/* 2. 5-Card Macro/Micro Strip */}
          <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
            {/* Calories */}
            <div className="tactile-card flex flex-col justify-between p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-(--text-muted)">
                  Calories
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f5e3d8] text-xs">
                  🔥
                </span>
              </div>
              <div className="my-3.5 flex h-5 items-end gap-1">
                {[35, 60, 45, 95, 70, 85, 50, 40].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-[#b56234]"
                    style={{ height: `${h}%`, opacity: i === 3 ? 1 : 0.65 }}
                  />
                ))}
              </div>
              <div className="font-mono">
                <span className="text-2xl font-extrabold">{scaled.calories}</span>
                <span className="ml-1 text-xs text-(--text-muted)">kcal</span>
              </div>
            </div>

            {/* Total Fat */}
            <div className="tactile-card flex flex-col justify-between p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-(--text-muted)">
                  Total Fat
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f3e4d3] text-xs">
                  🥑
                </span>
              </div>
              <div className="my-3.5 grid h-5 grid-cols-3 items-center gap-1.5">
                <span className="h-2 rounded-full bg-[#9e5324]" />
                <span className="h-2 rounded-full bg-[#d6b394]" />
                <span className="h-2 rounded-full bg-[#d6b394]" />
              </div>
              <div className="font-mono">
                <span className="text-2xl font-extrabold">{scaled.totalFat}</span>
                <span className="ml-1 text-xs text-(--text-muted)">g</span>
              </div>
            </div>

            {/* Sugars */}
            <div className="tactile-card flex flex-col justify-between p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-(--text-muted)">
                  Sugars
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f6dce0] text-xs">
                  🍪
                </span>
              </div>
              <svg className="my-3.5 h-5 w-full" viewBox="0 0 100 24" fill="none">
                <polyline
                  points="2,18 24,18 42,10 58,20 76,14 98,16"
                  stroke="#c8374b"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="font-mono">
                <span className="text-2xl font-extrabold">{scaled.sugars}</span>
                <span className="ml-1 text-xs text-(--text-muted)">g</span>
              </div>
            </div>

            {/* Sodium */}
            <div className="tactile-card flex flex-col justify-between p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-(--text-muted)">
                  Sodium
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dceaf8] text-xs">
                  💧
                </span>
              </div>
              <div className="my-3.5 flex h-5 items-center gap-1.5 text-xs">
                <span className="text-[#2b74c7]">💧</span>
                <span className="text-[#2b74c7]">💧</span>
                <span className="opacity-30">💧</span>
                <span className="opacity-30">💧</span>
                <span className="opacity-30">💧</span>
              </div>
              <div className="font-mono">
                <span className="text-2xl font-extrabold">{scaled.sodium}</span>
                <span className="ml-1 text-xs text-(--text-muted)">mg</span>
              </div>
            </div>

            {/* Protein */}
            <div className="tactile-card col-span-2 flex flex-col justify-between p-4 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-(--text-muted)">
                  Protein
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dcebd7] text-xs">
                  💪
                </span>
              </div>
              <div className="my-3.5 flex h-5 items-end gap-1.5">
                {[45, 75, 50, 95, 65, 35].map((h, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-full bg-[#244a20]"
                    style={{ height: `${h}%`, opacity: i % 2 === 1 ? 1 : 0.45 }}
                  />
                ))}
              </div>
              <div className="font-mono">
                <span className="text-2xl font-extrabold">{scaled.protein}</span>
                <span className="ml-1 text-xs text-(--text-muted)">g</span>
              </div>
            </div>
          </section>

          {/* 3. % Daily Value Comparison Card */}
          <section className="tactile-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-(--text-muted)">
                % Daily Value Comparison
              </h3>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center rounded-full border border-(--border-card) bg-(--bg-card) p-0.5 text-xs font-bold">
                  <button
                    onClick={() =>
                      setMultiplier((m) => Math.max(0.5, +(m - 0.5).toFixed(1)))
                    }
                    disabled={unitMode === "100g"}
                    className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-(--bg-well) disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="px-2 font-mono">{multiplier}x</span>
                  <button
                    onClick={() =>
                      setMultiplier((m) => Math.min(5, +(m + 0.5).toFixed(1)))
                    }
                    disabled={unitMode === "100g"}
                    className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-(--bg-well) disabled:opacity-40"
                  >
                    +
                  </button>
                </div>

                <div className="flex rounded-full border border-(--border-card) bg-(--bg-well) p-0.5 text-xs font-bold">
                  <button
                    onClick={() => setUnitMode("serving")}
                    className={`rounded-full px-3 py-1 transition ${
                      unitMode === "serving"
                        ? "bg-(--accent-sage) text-[#162b13]"
                        : "text-(--text-muted)"
                    }`}
                  >
                    Per Serving
                  </button>
                  <button
                    onClick={() => setUnitMode("100g")}
                    className={`rounded-full px-3 py-1 transition ${
                      unitMode === "100g"
                        ? "bg-(--accent-sage) text-[#162b13]"
                        : "text-(--text-muted)"
                    }`}
                  >
                    Per 100g
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-2 text-xs text-(--text-muted)">
              {unitMode === "serving"
                ? `Showing % Daily Value for ${multiplier}x serving (${currentScan.servingLabel}) on a 2,000 kcal diet.`
                : "Showing % Daily Value normalized per 100g on a 2,000 kcal diet."}
            </p>

            <div className="mt-6 grid grid-cols-5 gap-4 text-center">
              {[
                { key: "Cal", pct: scaled.dv.cal, high: false },
                { key: "Fat", pct: scaled.dv.fat, high: false },
                { key: "Sugar", pct: scaled.dv.sugar, high: scaled.dv.sugar >= 18 },
                {
                  key: "Sodium",
                  pct: scaled.dv.sodium,
                  high: scaled.dv.sodium >= 20,
                },
                { key: "Protein", pct: scaled.dv.protein, high: false },
              ].map((bar) => (
                <div key={bar.key} className="flex flex-col items-center">
                  <span className="mb-2 font-mono text-xs font-bold">
                    {bar.pct}%
                  </span>
                  <div className="hatched-capsule relative flex h-28 w-10 items-end overflow-hidden rounded-full border border-(--border-card) p-1">
                    <div
                      className="w-full rounded-full transition-all duration-500"
                      style={{
                        height: `${Math.max(10, bar.pct)}%`,
                        backgroundColor: bar.high ? "#1b3617" : "#87b36d",
                      }}
                    />
                  </div>
                  <span className="mt-2.5 text-xs font-semibold text-(--text-muted)">
                    {bar.key}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Insights & Breakdown Card */}
          <section className="tactile-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="inline-flex rounded-full border border-(--border-card) bg-(--bg-well) p-1 text-xs font-bold">
                <button
                  onClick={() => setActiveTab("insights")}
                  className={`rounded-full px-3.5 py-1.5 transition ${
                    activeTab === "insights"
                      ? "bg-(--bg-card) shadow-sm"
                      : "text-(--text-muted)"
                  }`}
                >
                  📊 Insights
                </button>
                <button
                  onClick={() => setActiveTab("breakdown")}
                  className={`rounded-full px-3.5 py-1.5 transition ${
                    activeTab === "breakdown"
                      ? "bg-(--bg-card) shadow-sm"
                      : "text-(--text-muted)"
                  }`}
                >
                  🧮 Breakdown
                </button>
              </div>

              <span className="font-mono text-xs font-semibold text-(--text-muted)">
                Base: 100 pts
              </span>
            </div>

            {activeTab === "insights" ? (
              <div className="space-y-3 rounded-2xl bg-(--bg-well)/65 p-3.5">
                {currentScan.insights.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-4 rounded-xl border border-(--border-card) bg-(--bg-card) p-4"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${
                          item.type === "warning"
                            ? "bg-[#f6e3d3] text-[#a9501d]"
                            : "bg-[#dcebd7] text-[#285e22]"
                        }`}
                      >
                        {item.type === "warning" ? "⚠️" : "✓"}
                      </span>
                      <div>
                        <h4 className="text-sm font-bold">{item.title}</h4>
                        <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                        item.type === "warning"
                          ? "bg-[#f8ece4] text-[#9e4516]"
                          : "bg-[#e1efe0] text-[#23541e]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5 rounded-2xl bg-(--bg-well)/65 p-3.5">
                {currentScan.breakdown.map((row, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl border border-(--border-card) bg-(--bg-card) px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">{row.label}</p>
                      <p className="text-(--text-muted)">{row.reason}</p>
                    </div>
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        row.delta < 0 ? "text-[#b64028]" : "text-[#2c6625]"
                      }`}
                    >
                      {row.delta > 0 && idx > 0 ? `+${row.delta}` : row.delta}{" "}
                      pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Recent Scan History Card */}
          <section ref={historyRef} className="tactile-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#dce8f8] text-xs text-[#25548a]">
                  🕒
                </span>
                <h3 className="text-base font-bold">Recent Scan History</h3>
              </div>

              {history.length > 0 && (
                <button
                  onClick={() => updateHistory(() => [])}
                  className="rounded-full border border-(--border-card) bg-(--bg-card) px-3 py-1 text-xs font-semibold text-(--text-muted) hover:text-(--text-primary)"
                >
                  🗑️ Clear All
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-(--text-muted)">
                No recent scans saved. Upload a label or pick a sample above.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => loadSample(item)}
                    className="flex cursor-pointer items-center justify-between rounded-2xl border border-(--border-card) bg-(--bg-well) p-3 transition hover:brightness-95"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                        style={{ backgroundColor: item.iconBg }}
                      >
                        {item.emoji}
                      </span>
                      <div className="truncate">
                        <p className="truncate text-sm font-bold">
                          {item.productName}
                        </p>
                        <p className="font-mono text-xs text-(--text-muted)">
                          {item.calories} kcal • Score {item.score}/100
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateHistory((prev) =>
                          prev.filter((h) => h.id !== item.id)
                        );
                      }}
                      className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-(--border-card) bg-(--bg-card) text-xs text-(--text-muted) hover:text-(--text-primary)"
                      aria-label="Remove item"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
