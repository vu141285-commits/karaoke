import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, LogOut, Pause, Play, RefreshCw, ShieldAlert } from "lucide-react";
import type { StoredAccountInfo } from "../lib/storage";
import { YMusicLogo } from "./YMusicLogo";

type BrowserKind = "chrome" | "firefox" | "safari";

interface SignInViewProps {
  open: boolean;
  isVi: boolean;
  account: StoredAccountInfo | null;
  hasCookie: boolean;
  onBack: () => void;
  onSubmitCookie: (raw: string) => Promise<void>;
  onVerifyCurrent: () => Promise<void>;
  onSignOut: () => void;
}

const STEPS_META: Array<{
  titleVi: string;
  titleEn: string;
}> = [
  { titleVi: "Mở trang youtube.com", titleEn: "Open youtube.com" },
  { titleVi: "Mở bảng Network", titleEn: "Open the Network tab" },
  { titleVi: "Tải lại trang & chọn request", titleEn: "Reload & pick a request" },
  { titleVi: "Sao chép dưới dạng cURL", titleEn: "Copy as cURL" },
  { titleVi: "Dán vào ô Cookie bên dưới", titleEn: "Paste into the Cookie box" },
];

const BROWSER_INSTRUCTIONS: Record<BrowserKind, { vi: string; en: string; toolsTab: string }> = {
  chrome: {
    vi: "Trong Chrome, mở youtube.com → Công cụ cho nhà phát triển → Network. Tải lại, bấm request Fetch/XHR (generate_204 hoặc getDatasyncIdsEndpoint), nhấp phải → Copy as cURL, rồi dán vào đây.",
    en: "In Chrome, open youtube.com → DevTools → Network. Reload, click a Fetch/XHR request (generate_204 or getDatasyncIdsEndpoint), right-click → Copy as cURL, and paste it here.",
    toolsTab: "Network",
  },
  firefox: {
    vi: "Trong Firefox, mở youtube.com → Công cụ nhà phát triển (F12) → Mạng (Network). Tải lại, bấm request XHR/fetch (generate_204 hoặc getDatasyncIdsEndpoint), nhấp phải → Sao chép giá trị → Copy as cURL, rồi dán vào đây.",
    en: "In Firefox, open youtube.com → Developer Tools (F12) → Network. Reload, click an XHR/fetch request (generate_204 or getDatasyncIdsEndpoint), right-click → Copy Value → Copy as cURL, and paste it here.",
    toolsTab: "Network",
  },
  safari: {
    vi: "Trong Safari, bật Develop → Show Web Inspector → Network. Tải lại youtube.com, chọn request generate_204 hoặc getDatasyncIdsEndpoint, nhấp phải → Copy as cURL, rồi dán vào đây.",
    en: "In Safari, enable Develop → Show Web Inspector → Network. Reload youtube.com, select generate_204 or getDatasyncIdsEndpoint, right-click → Copy as cURL, and paste it here.",
    toolsTab: "Network",
  },
};

function quickCountCookies(raw: string): { count: number; hasAuth: boolean } {
  const input = raw.trim();
  if (!input) return { count: 0, hasAuth: false };

  let cookieStr = "";
  const headerMatch = /-H\s+(?:'([^']*)'|"([^"]*)")/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headerMatch.exec(input)) !== null) {
    const line = hm[1] ?? hm[2] ?? "";
    const colon = line.indexOf(":");
    if (colon > 0 && line.slice(0, colon).trim().toLowerCase() === "cookie") {
      cookieStr = line.slice(colon + 1).trim();
      break;
    }
  }
  if (!cookieStr) {
    const bMatch = /(?:-b|--cookie)\s+(?:\$'([^']*)'|'([^']*)'|"([^"]*)")/i.exec(input);
    if (bMatch) cookieStr = (bMatch[1] ?? bMatch[2] ?? bMatch[3] ?? "").trim();
  }
  if (!cookieStr && input.includes("\t")) {
    const pairs: string[] = [];
    for (const line of input.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const parts = t.split("\t");
      if (parts.length >= 7 && parts[5] && parts[6]) pairs.push(`${parts[5]}=${parts[6]}`);
    }
    if (pairs.length > 0) cookieStr = pairs.join("; ");
  }
  if (!cookieStr) {
    cookieStr = input.replace(/^cookie\s*:\s*/i, "").replace(/[\r\n]+/g, "; ").trim();
  }

  const keys = new Set<string>();
  for (const part of cookieStr.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (/^[A-Za-z0-9_.\-]+$/.test(key)) keys.add(key);
  }
  const hasAuth = keys.has("SAPISID") || keys.has("__Secure-3PAPISID") || keys.has("__Secure-1PAPISID") || keys.has("SID");
  return { count: keys.size, hasAuth };
}

export function SignInView({
  open,
  isVi,
  account,
  hasCookie,
  onBack,
  onSubmitCookie,
  onVerifyCurrent,
  onSignOut,
}: SignInViewProps) {
  const [browser, setBrowser] = useState<BrowserKind>("chrome");
  const [step, setStep] = useState(1); // default matches screenshot step 2 ("Mở bảng Network")
  const [playing, setPlaying] = useState(true);
  const [rawCookie, setRawCookie] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !playing) return;
    const id = window.setInterval(() => {
      setStep((s) => (s + 1) % STEPS_META.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, [open, playing]);

  const parsed = useMemo(() => quickCountCookies(rawCookie), [rawCookie]);

  if (!open) return null;

  const currentMeta = STEPS_META[step];
  const info = BROWSER_INSTRUCTIONS[browser];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawCookie.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmitCookie(rawCookie.trim());
      setRawCookie("");
    } catch (err) {
      setError(err instanceof Error ? err.message : isVi ? "Không thể xác minh cookie." : "Could not verify cookie.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async () => {
    setBusy(true);
    setError(null);
    try {
      await onVerifyCurrent();
    } catch (err) {
      setError(err instanceof Error ? err.message : isVi ? "Xác minh thất bại." : "Verification failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bottom-[74px] z-30 flex flex-col bg-[#08080a] text-[var(--ym-ink)]">
      {/* Top Bar matching screenshot */}
      <div className="flex h-14 shrink-0 items-center gap-3 px-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{isVi ? "Đăng nhập" : "Sign in"}</span>
        </button>
      </div>

      {/* Main Centered Content */}
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 py-4 sm:justify-center">
        <div className="flex w-full max-w-[460px] flex-col items-center space-y-5">
          {/* Active signed-in session card */}
          {hasCookie && (
            <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                {account?.avatar ? (
                  <img src={account.avatar} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600/30 text-emerald-300">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">
                    {account?.name ?? (isVi ? "Đã gắn phiên Cookie YouTube" : "YouTube Cookie Session Active")}
                  </div>
                  <div className="truncate text-[11px] text-emerald-300/90">
                    {account?.handle ? `${account.handle} · ` : ""}
                    {account?.cookieCount ? `${account.cookieCount} cookies` : isVi ? "Đang hoạt động" : "Active"}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleVerify()}
                  disabled={busy}
                  title={isVi ? "Kiểm tra lại phiên" : "Verify session"}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-white hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 rounded-md border border-red-500/40 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/15"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {isVi ? "Đăng xuất" : "Sign out"}
                </button>
              </div>
            </div>
          )}

          {/* Heading */}
          <h1 className="text-center text-base font-bold text-white sm:text-[17px]">
            {isVi ? "Hoặc dán cookie từ trình duyệt" : "Or paste cookies from browser"}
          </h1>

          {/* Browser tabs: Chrome / Firefox / Safari */}
          <div className="flex items-center gap-2">
            {(["chrome", "firefox", "safari"] as BrowserKind[]).map((b) => {
              const active = browser === b;
              const label = b === "chrome" ? "Chrome" : b === "firefox" ? "Firefox" : "Safari";
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setBrowser(b);
                    setStep(1);
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[var(--ym-accent)] text-white"
                      : "border border-white/15 bg-transparent text-white/80 hover:bg-white/10"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Animated walkthrough mockup card matching screenshot */}
          <div className="w-full max-w-[320px] overflow-hidden rounded-xl bg-white text-zinc-900 shadow-2xl">
            {/* Mock Browser Top Bar */}
            <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100 px-2.5 py-1.5">
              <div className="flex items-center gap-1">
                <YMusicLogo size={14} />
                <span className="text-[10px] font-semibold text-zinc-700">YouTube</span>
              </div>
              <div className="flex-1 rounded bg-white px-2 py-0.5 text-[9px] text-zinc-500 ring-1 ring-zinc-200">
                youtube.com
              </div>
            </div>

            {/* Mock YouTube header strip */}
            <div className="flex items-center justify-center bg-zinc-50 py-2">
              <div className={`h-1.5 w-full bg-[var(--ym-accent)]/85 transition-opacity ${step === 0 ? "opacity-100" : "opacity-60"}`} />
            </div>

            {/* Mock DevTools Panel */}
            <div className="relative border-t border-zinc-200 bg-white p-2.5 text-[9px]">
              <div className="mb-2 flex items-center gap-3 border-b border-zinc-200 pb-1">
                <span className="text-zinc-400">{browser === "safari" ? "Web Inspector" : "Elements"}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-semibold transition-colors ${
                    step >= 1
                      ? "bg-rose-100 text-[var(--ym-accent)] ring-1 ring-[var(--ym-accent)]"
                      : "text-zinc-600"
                  }`}
                >
                  {info.toolsTab}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_32px_36px] gap-1 text-[8px] font-medium text-zinc-400">
                <span>Name</span>
                <span>Status</span>
                <span>Type</span>
              </div>

              <div className="mt-1 space-y-1 font-mono text-[8.5px]">
                {[
                  { name: "generate_204", status: "204", type: "xhr", highlight: step === 2 || step === 3 },
                  { name: "getDatasyncIdsEndpoint", status: "200", type: "fetch", highlight: false },
                  { name: "base.js", status: "200", type: "script", highlight: false },
                ].map((row) => (
                  <div
                    key={row.name}
                    className={`grid grid-cols-[1fr_32px_36px] items-center rounded px-1 py-0.5 transition-colors ${
                      row.highlight ? "bg-rose-50 font-semibold text-zinc-900 ring-1 ring-rose-300" : "text-zinc-600"
                    }`}
                  >
                    <span className="truncate">{row.name}</span>
                    <span>{row.status}</span>
                    <span>{row.type}</span>
                  </div>
                ))}
              </div>

              {/* Floating Copy as cURL context menu on step 3 */}
              {step === 3 && (
                <div className="absolute right-3 bottom-3 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-[9px] font-semibold text-[var(--ym-accent)] shadow-lg">
                  Copy → Copy as cURL
                </div>
              )}

              {/* Paste badge on step 4 */}
              {step === 4 && (
                <div className="absolute right-3 bottom-3 rounded-md bg-[var(--ym-accent)] px-2.5 py-1 text-[9px] font-semibold text-white shadow-lg">
                  Ctrl+V → Cookie
                </div>
              )}
            </div>
          </div>

          {/* Step label + playback controls */}
          <div className="flex w-full flex-col items-center space-y-2.5">
            <div className="text-xs font-bold text-white">
              {isVi ? currentMeta.titleVi : currentMeta.titleEn}
            </div>

            <div className="flex w-full max-w-[300px] items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause" : "Play"}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/90 hover:bg-white/10"
              >
                {playing ? <Pause className="h-3.5 w-3.5 fill-white" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-white" />}
              </button>
              <div className="flex flex-1 items-center gap-1.5">
                {STEPS_META.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setStep(idx)}
                    aria-label={`Step ${idx + 1}`}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      idx <= step ? "bg-[var(--ym-accent)]" : "bg-white/20"
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="max-w-[440px] text-center text-xs leading-relaxed text-zinc-400">
              {isVi ? info.vi : info.en}
            </p>
          </div>

          {/* Cookie Paste Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="w-full space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="ym-cookie-input" className="text-xs font-medium text-zinc-300">
                Cookie
              </label>
              {parsed.count > 0 && (
                <span className={`text-[11px] font-medium ${parsed.hasAuth ? "text-emerald-400" : "text-amber-400"}`}>
                  {isVi
                    ? `Phát hiện ${parsed.count} cookie${parsed.hasAuth ? " (có khóa đăng nhập)" : " (chưa thấy SAPISID/SID)"}`
                    : `Detected ${parsed.count} cookies${parsed.hasAuth ? " (auth token found)" : " (no SAPISID/SID)"}`}
                </span>
              )}
            </div>

            <textarea
              id="ym-cookie-input"
              rows={4}
              value={rawCookie}
              onChange={(e) => {
                setRawCookie(e.target.value);
                setError(null);
              }}
              placeholder={isVi ? "Dán cookie đã sao chép từ trình duyệt" : "Paste copied cookie or Copy as cURL from browser"}
              className="w-full resize-none rounded-lg border border-white/15 bg-[#101014] px-3.5 py-2.5 font-mono text-xs text-white outline-none placeholder:font-sans placeholder:text-zinc-500 focus:border-[var(--ym-accent)]"
            />

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!rawCookie.trim() || busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ym-accent)] py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:bg-[#3a161d] disabled:text-zinc-400"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isVi ? "Dùng các cookie này" : "Use these cookies"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
