'use client';

import { useState, useRef, useCallback, useEffect, CSSProperties } from "react";

// ── Utility: format currency ──
const fmt = (n: number | string) => "$" + Number(n || 0).toFixed(2);

// ── Utility: format date ──
const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

// ── Utility: format weight ──
const fmtLbs = (n: number | string) => Number(n || 0).toLocaleString() + " lbs";

// ── AI Receipt Processing ──
async function parseReceipt(base64Image: string) {
  try {
    const response = await fetch("/api/parse-receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base64Image }),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch (err) {
    console.error("AI parse failed:", err);
    return null;
  }
}

// ── Categories & Colors ──
const CATEGORIES = [
  "Dump Fees",
  "Supplies",
  "Gas/Fuel",
  "Equipment",
  "Food/Meals",
  "Other",
];

const CAT_COLORS: Record<string, string> = {
  "Dump Fees": "#E85D3A",
  Supplies: "#2D7DD2",
  "Gas/Fuel": "#F0A202",
  Equipment: "#6B4C9A",
  "Food/Meals": "#45B69C",
  Other: "#8D8D8D",
};

// ── Icon Components ──
const CameraIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
);

const ReceiptIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2-3-2z" />
    <line x1="8" y1="8" x2="16" y2="8" />
    <line x1="8" y1="12" x2="16" y2="12" />
    <line x1="8" y1="16" x2="12" y2="16" />
  </svg>
);

const ScaleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v17" />
    <path d="M5 8l7-5 7 5" />
    <path d="M3 14l2-6 4 6a4 4 0 0 1-6 0z" />
    <path d="M15 14l2-6 4 6a4 4 0 0 1-6 0z" />
  </svg>
);

const DownloadIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const CheckIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const ArrowLeft = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

// ══════════════════════════════════════
// ── MAIN APP ──
// ══════════════════════════════════════
export default function JunkLuggersTracker() {
  // ── Auth state ──
  const [session, setSession] = useState<{
    crewMemberId: number;
    crewMemberName: string;
    isAdmin: boolean;
    companyId: number;
    companyName: string;
  } | null>(null);
  const [loginCode, setLoginCode] = useState("");
  const [loginName, setLoginName] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // ── App state ──
  const [view, setView] = useState("home");
  const [receipts, setReceipts] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);
  const [processing, setProcessing] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState("receipts");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Donation form state ──
  const [donWeight, setDonWeight] = useState("");
  const [donJob, setDonJob] = useState("");
  const [donNotes, setDonNotes] = useState("");
  const [donDate, setDonDate] = useState(new Date().toISOString().slice(0, 10));

  // ── Load data after login ──
  const loadData = useCallback(async (companyId: number, crewMemberId: number, isAdmin: boolean) => {
    const params = new URLSearchParams({ companyId: String(companyId) });
    if (!isAdmin) {
      params.set("crewMemberId", String(crewMemberId));
    }
    const [rRes, dRes] = await Promise.all([
      fetch(`/api/receipts?${params}`),
      fetch(`/api/donations?${params}`),
    ]);
    if (rRes.ok) setReceipts(await rRes.json());
    if (dRes.ok) setDonations(await dRes.json());
  }, []);

  // ── Join / Login ──
  const handleJoin = async () => {
    if (!loginCode.trim() || !loginName.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: loginCode.trim(), name: loginName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Failed to join");
        setLoginLoading(false);
        return;
      }
      const s = {
        crewMemberId: data.crewMember.id,
        crewMemberName: data.crewMember.name,
        isAdmin: data.crewMember.isAdmin,
        companyId: data.company.id,
        companyName: data.company.name,
      };
      setSession(s);
      await loadData(s.companyId, s.crewMemberId, s.isAdmin);
    } catch {
      setLoginError("Network error");
    }
    setLoginLoading(false);
  };

  // ── Handle image capture ──
  const handleImageCapture = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    setView("addReceipt");

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1];
      setCapturedImage(reader.result as string);

      const result = await parseReceipt(base64);
      if (result) {
        setAiResult(result);
        setView("reviewReceipt");
      } else {
        setAiResult({
          vendor: "",
          amount: 0,
          date: new Date().toISOString().slice(0, 10),
          category: "Other",
          description: "",
          confidence: "low",
        });
        setView("reviewReceipt");
      }
      setProcessing(false);
    };
    reader.readAsDataURL(file);
  }, []);

  // ── Confirm receipt (POST to API) ──
  const confirmReceipt = async () => {
    if (!session) return;
    try {
      const res = await fetch("/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...aiResult,
          amount: Number(aiResult.amount),
          imageData: capturedImage,
          crewMemberId: session.crewMemberId,
          companyId: session.companyId,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        setReceipts((prev) => [saved, ...prev]);
      }
    } catch (err) {
      console.error("Failed to save receipt:", err);
    }
    resetReceiptFlow();
  };

  const resetReceiptFlow = () => {
    setAiResult(null);
    setCapturedImage(null);
    setProcessing(false);
    setView("home");
    // Reset the file input so the same file can be selected again
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── Submit donation (POST to API) ──
  const submitDonation = async () => {
    if (!donWeight || !session) return;
    try {
      const res = await fetch("/api/donations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weight: Number(donWeight),
          job: donJob || null,
          notes: donNotes || null,
          date: donDate,
          crewMemberId: session.crewMemberId,
          companyId: session.companyId,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        setDonations((prev) => [saved, ...prev]);
      }
    } catch (err) {
      console.error("Failed to save donation:", err);
    }
    setDonWeight("");
    setDonJob("");
    setDonNotes("");
    setDonDate(new Date().toISOString().slice(0, 10));
    setView("home");
  };

  // ── Delete handlers ──
  const deleteReceipt = (id: number) => setReceipts((p) => p.filter((r) => r.id !== id));
  const deleteDonation = (id: number) => setDonations((p) => p.filter((d) => d.id !== id));

  // ── Admin export ──
  const handleExport = async (type: string) => {
    if (!session) return;
    const params = new URLSearchParams({
      companyId: String(session.companyId),
      type,
    });
    window.location.href = `/api/admin/export?${params}`;
  };

  // ── Stats ──
  const totalExpenses = receipts.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalDonated = donations.reduce((s, d) => s + Number(d.weight || 0), 0);
  const todayReceipts = receipts.filter(
    (r) => r.date === new Date().toISOString().slice(0, 10)
  );
  const todayExpenses = todayReceipts.reduce(
    (s, r) => s + Number(r.amount || 0),
    0
  );

  // ══════════════════════════════════════
  // ── STYLES ──
  // ══════════════════════════════════════
  const styles: Record<string, CSSProperties> = {
    app: {
      fontFamily: "'Outfit', 'SF Pro Display', -apple-system, sans-serif",
      maxWidth: 430,
      margin: "0 auto",
      minHeight: "100vh",
      background: "#F7F5F0",
      color: "#1A1A1A",
      position: "relative",
      overflow: "hidden",
    },
    header: {
      padding: "20px 20px 16px",
      background: "linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%)",
      color: "white",
      borderRadius: "0 0 24px 24px",
    },
    headerTitle: {
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "-0.02em",
      marginBottom: 2,
    },
    headerSub: {
      fontSize: 13,
      opacity: 0.75,
      fontWeight: 400,
    },
    statsRow: {
      display: "flex",
      gap: 10,
      padding: "16px 20px",
      marginTop: -10,
    },
    statCard: {
      flex: 1,
      background: "white",
      borderRadius: 16,
      padding: "16px 14px",
      boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
    },
    statLabel: {
      fontSize: 11,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.06em",
      color: "#888",
      marginBottom: 4,
    },
    statValue: {
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "-0.02em",
    },
    statSub: {
      fontSize: 11,
      color: "#999",
      marginTop: 2,
    },
    actionArea: {
      padding: "8px 20px 20px",
      display: "flex",
      flexDirection: "column",
      gap: 12,
    },
    bigButton: {
      display: "flex",
      alignItems: "center",
      gap: 14,
      padding: "18px 20px",
      borderRadius: 16,
      border: "none",
      cursor: "pointer",
      fontSize: 16,
      fontWeight: 600,
      fontFamily: "inherit",
      transition: "transform 0.15s, box-shadow 0.15s",
    },
    iconCircle: {
      width: 48,
      height: 48,
      borderRadius: 14,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: 700,
      color: "#1A1A1A",
      padding: "20px 20px 10px",
      letterSpacing: "-0.01em",
    },
    listItem: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "14px 20px",
      background: "white",
      borderBottom: "1px solid #F0EDE8",
    },
    catDot: {
      width: 10,
      height: 10,
      borderRadius: "50%",
      flexShrink: 0,
    },
    formContainer: {
      padding: 20,
      display: "flex",
      flexDirection: "column",
      gap: 16,
    },
    inputGroup: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
    },
    label: {
      fontSize: 12,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.05em",
      color: "#666",
    },
    input: {
      padding: "14px 16px",
      borderRadius: 12,
      border: "2px solid #E8E4DE",
      fontSize: 16,
      fontFamily: "inherit",
      background: "white",
      outline: "none",
      transition: "border-color 0.2s",
    },
    select: {
      padding: "14px 16px",
      borderRadius: 12,
      border: "2px solid #E8E4DE",
      fontSize: 16,
      fontFamily: "inherit",
      background: "white",
      outline: "none",
      appearance: "none",
      cursor: "pointer",
    },
    submitBtn: {
      padding: "16px",
      borderRadius: 14,
      border: "none",
      background: "linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%)",
      color: "white",
      fontSize: 16,
      fontWeight: 700,
      fontFamily: "inherit",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    navBar: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "16px 20px",
      borderBottom: "1px solid #E8E4DE",
      background: "white",
    },
    backBtn: {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: 4,
      color: "#1B4332",
      display: "flex",
      alignItems: "center",
    },
    navTitle: {
      fontSize: 17,
      fontWeight: 700,
      letterSpacing: "-0.02em",
    },
    confidenceBadge: {
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      padding: "4px 10px",
      borderRadius: 20,
      fontSize: 11,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.05em",
    },
    tabBar: {
      display: "flex",
      gap: 0,
      background: "#E8E4DE",
      borderRadius: 12,
      padding: 3,
      margin: "0 20px",
    },
    tab: {
      flex: 1,
      padding: "10px 16px",
      borderRadius: 10,
      border: "none",
      fontSize: 13,
      fontWeight: 600,
      fontFamily: "inherit",
      cursor: "pointer",
      transition: "all 0.2s",
    },
    exportBar: {
      display: "flex",
      gap: 8,
      padding: "12px 20px",
    },
    exportBtn: {
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      padding: "10px 14px",
      borderRadius: 10,
      border: "2px solid #1B4332",
      background: "transparent",
      color: "#1B4332",
      fontSize: 13,
      fontWeight: 600,
      fontFamily: "inherit",
      cursor: "pointer",
    },
    emptyState: {
      textAlign: "center",
      padding: "40px 20px",
      color: "#999",
    },
    imgThumb: {
      width: 44,
      height: 44,
      borderRadius: 10,
      objectFit: "cover",
      flexShrink: 0,
    },
    deleteBtn: {
      background: "none",
      border: "none",
      color: "#ccc",
      cursor: "pointer",
      padding: 6,
      borderRadius: 8,
      display: "flex",
      alignItems: "center",
      transition: "color 0.2s",
    },
    processingOverlay: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "80px 40px",
      textAlign: "center",
      gap: 20,
    },
    spinner: {
      width: 56,
      height: 56,
      border: "4px solid #E8E4DE",
      borderTopColor: "#1B4332",
      borderRadius: "50%",
      animation: "spin 0.8s linear infinite",
    },
  };

  const fontLink = <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />;

  // ══════════════════════════════════════
  // ── LOGIN SCREEN ──
  // ══════════════════════════════════════
  if (!session) {
    return (
      <div style={styles.app}>
        {fontLink}
        <div style={{ padding: "60px 24px", textAlign: "center" as const }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🚛</div>
          <h1 style={{ fontSize: 26, fontWeight: 800, marginBottom: 8, letterSpacing: "-0.03em", color: "#1B4332" }}>
            Junk Luggers Tracker
          </h1>
          <p style={{ color: "#888", fontSize: 14, marginBottom: 40 }}>
            Snap receipts. Track donations. Save time.
          </p>
          <div style={{ ...styles.inputGroup, marginBottom: 16 }}>
            <label style={{ ...styles.label, textAlign: "left" as const }}>Company Code</label>
            <input
              style={styles.input}
              placeholder="e.g. LUGGERS"
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={{ ...styles.label, textAlign: "left" as const }}>Your Name</label>
            <input
              style={styles.input}
              placeholder="Enter your name..."
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>
          {loginError && (
            <div style={{ color: "#E85D3A", fontSize: 13, fontWeight: 600, marginTop: 12, textAlign: "left" as const }}>
              {loginError}
            </div>
          )}
          <button
            style={{
              ...styles.submitBtn,
              marginTop: 20,
              width: "100%",
              opacity: loginCode.trim() && loginName.trim() && !loginLoading ? 1 : 0.5,
            }}
            onClick={handleJoin}
            disabled={loginLoading}
          >
            {loginLoading ? "Joining..." : "Join Team"}
          </button>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // ── REVIEW RECEIPT (AI Result) ──
  // ══════════════════════════════════════
  if (view === "reviewReceipt" && aiResult) {
    const confColor =
      aiResult.confidence === "high"
        ? "#2D6A4F"
        : aiResult.confidence === "medium"
        ? "#F0A202"
        : "#E85D3A";
    return (
      <div style={styles.app}>
        {fontLink}
        <div style={styles.navBar}>
          <button style={styles.backBtn} onClick={resetReceiptFlow}>
            <ArrowLeft />
          </button>
          <span style={styles.navTitle}>Review Receipt</span>
        </div>

        {capturedImage && (
          <div style={{ padding: "16px 20px 0" }}>
            <img
              src={capturedImage}
              alt="Receipt"
              style={{ width: "100%", borderRadius: 14, maxHeight: 200, objectFit: "cover" as const }}
            />
          </div>
        )}

        <div style={{ padding: "12px 20px 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "#666" }}>AI Confidence:</span>
          <span
            style={{
              ...styles.confidenceBadge,
              background: confColor + "18",
              color: confColor,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: confColor }} />
            {aiResult.confidence}
          </span>
        </div>

        <div style={styles.formContainer}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Vendor</label>
            <input
              style={styles.input}
              value={aiResult.vendor}
              onChange={(e) => setAiResult({ ...aiResult, vendor: e.target.value })}
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ ...styles.inputGroup, flex: 1 }}>
              <label style={styles.label}>Amount</label>
              <input
                style={styles.input}
                type="number"
                step="0.01"
                value={aiResult.amount}
                onChange={(e) => setAiResult({ ...aiResult, amount: e.target.value })}
                onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
                onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
              />
            </div>
            <div style={{ ...styles.inputGroup, flex: 1 }}>
              <label style={styles.label}>Date</label>
              <input
                style={styles.input}
                type="date"
                value={aiResult.date}
                onChange={(e) => setAiResult({ ...aiResult, date: e.target.value })}
                onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
                onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
              />
            </div>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Category</label>
            <select
              style={styles.select}
              value={aiResult.category}
              onChange={(e) => setAiResult({ ...aiResult, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Description</label>
            <input
              style={styles.input}
              value={aiResult.description || ""}
              onChange={(e) => setAiResult({ ...aiResult, description: e.target.value })}
              placeholder="Brief description..."
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>

          <button style={styles.submitBtn} onClick={confirmReceipt}>
            <CheckIcon /> Confirm & Save
          </button>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // ── PROCESSING STATE ──
  // ══════════════════════════════════════
  if (view === "addReceipt" && processing) {
    return (
      <div style={styles.app}>
        {fontLink}
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={styles.navBar}>
          <button style={styles.backBtn} onClick={resetReceiptFlow}>
            <ArrowLeft />
          </button>
          <span style={styles.navTitle}>Scanning Receipt</span>
        </div>
        <div style={styles.processingOverlay}>
          <div style={styles.spinner} />
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6, color: "#1B4332" }}>
              Reading your receipt...
            </div>
            <div style={{ fontSize: 14, color: "#888" }}>
              AI is extracting vendor, amount & details
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // ── ADD DONATION ──
  // ══════════════════════════════════════
  if (view === "addDonation") {
    return (
      <div style={styles.app}>
        {fontLink}
        <div style={styles.navBar}>
          <button style={styles.backBtn} onClick={() => setView("home")}>
            <ArrowLeft />
          </button>
          <span style={styles.navTitle}>Log Donation</span>
        </div>
        <div style={styles.formContainer}>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ ...styles.inputGroup, flex: 1 }}>
              <label style={styles.label}>Weight (lbs)</label>
              <input
                style={styles.input}
                type="number"
                placeholder="0"
                value={donWeight}
                onChange={(e) => setDonWeight(e.target.value)}
                onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
                onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
              />
            </div>
            <div style={{ ...styles.inputGroup, flex: 1 }}>
              <label style={styles.label}>Date</label>
              <input
                style={styles.input}
                type="date"
                value={donDate}
                onChange={(e) => setDonDate(e.target.value)}
                onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
                onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
              />
            </div>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Job / Tag (optional)</label>
            <input
              style={styles.input}
              placeholder="e.g. Smith Residence, Job #1234"
              value={donJob}
              onChange={(e) => setDonJob(e.target.value)}
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Notes (optional)</label>
            <input
              style={styles.input}
              placeholder="Furniture, electronics, clothing..."
              value={donNotes}
              onChange={(e) => setDonNotes(e.target.value)}
              onFocus={(e) => (e.target.style.borderColor = "#2D6A4F")}
              onBlur={(e) => (e.target.style.borderColor = "#E8E4DE")}
            />
          </div>
          <button
            style={{ ...styles.submitBtn, opacity: donWeight ? 1 : 0.5 }}
            onClick={submitDonation}
          >
            <CheckIcon /> Log Donation
          </button>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // ── HISTORY VIEW ──
  // ══════════════════════════════════════
  if (view === "history") {
    return (
      <div style={styles.app}>
        {fontLink}
        <div style={styles.navBar}>
          <button style={styles.backBtn} onClick={() => setView("home")}>
            <ArrowLeft />
          </button>
          <span style={styles.navTitle}>{session.isAdmin ? "All Company Activity" : "My History"}</span>
        </div>

        <div style={{ padding: "16px 0 0" }}>
          <div style={styles.tabBar}>
            <button
              style={{
                ...styles.tab,
                background: historyTab === "receipts" ? "white" : "transparent",
                color: historyTab === "receipts" ? "#1A1A1A" : "#888",
                boxShadow: historyTab === "receipts" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              }}
              onClick={() => setHistoryTab("receipts")}
            >
              Receipts ({receipts.length})
            </button>
            <button
              style={{
                ...styles.tab,
                background: historyTab === "donations" ? "white" : "transparent",
                color: historyTab === "donations" ? "#1A1A1A" : "#888",
                boxShadow: historyTab === "donations" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              }}
              onClick={() => setHistoryTab("donations")}
            >
              Donations ({donations.length})
            </button>
          </div>

          {session.isAdmin && (
            <div style={styles.exportBar}>
              <button
                style={styles.exportBtn}
                onClick={() => handleExport(historyTab)}
              >
                <DownloadIcon /> Export to CSV
              </button>
            </div>
          )}

          {historyTab === "receipts" ? (
            receipts.length === 0 ? (
              <div style={styles.emptyState}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>📄</div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>No receipts yet</div>
                <div style={{ fontSize: 13 }}>Snap a photo to get started</div>
              </div>
            ) : (
              receipts.map((r) => (
                <div key={r.id} style={styles.listItem}>
                  {r.imageData ? (
                    <img src={r.imageData} alt="" style={styles.imgThumb} />
                  ) : (
                    <div
                      style={{
                        ...styles.imgThumb,
                        background: CAT_COLORS[r.category] + "20",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ReceiptIcon />
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{r.vendor || "Unknown"}</div>
                    <div style={{ fontSize: 12, color: "#888", display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <span style={{ ...styles.catDot, background: CAT_COLORS[r.category] }} />
                      {r.category} · {fmtDate(r.date)}
                      {session.isAdmin && r.crewMember && (
                        <span> · {r.crewMember.name}</span>
                      )}
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16, marginRight: 8 }}>{fmt(r.amount)}</div>
                  <button
                    style={styles.deleteBtn}
                    onClick={() => deleteReceipt(r.id)}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#E85D3A")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "#ccc")}
                  >
                    <TrashIcon />
                  </button>
                </div>
              ))
            )
          ) : donations.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>📦</div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>No donations logged</div>
              <div style={{ fontSize: 13 }}>Start tracking your impact</div>
            </div>
          ) : (
            donations.map((d) => (
              <div key={d.id} style={styles.listItem}>
                <div
                  style={{
                    ...styles.imgThumb,
                    background: "#45B69C20",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#45B69C",
                  }}
                >
                  <ScaleIcon />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{fmtLbs(d.weight)}</div>
                  <div style={{ fontSize: 12, color: "#888", marginTop: 2 }}>
                    {d.job && <span>{d.job} · </span>}
                    {fmtDate(d.date)}
                    {d.notes && <span> · {d.notes}</span>}
                    {session.isAdmin && d.crewMember && (
                      <span> · {d.crewMember.name}</span>
                    )}
                  </div>
                </div>
                <button
                  style={styles.deleteBtn}
                  onClick={() => deleteDonation(d.id)}
                  onMouseEnter={(e) => (e.currentTarget.style.color = "#E85D3A")}
                  onMouseLeave={(e) => (e.currentTarget.style.color = "#ccc")}
                >
                  <TrashIcon />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // ── HOME SCREEN ──
  // ══════════════════════════════════════
  return (
    <div style={styles.app}>
      {fontLink}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleImageCapture}
      />

      <div style={styles.header}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={styles.headerTitle}>Hey, {session.crewMemberName} 👋</div>
            <div style={styles.headerSub}>
              {session.companyName}
              {session.isAdmin && " · Admin"}
              {" · "}
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => setView("history")}
              style={{
                background: "rgba(255,255,255,0.15)",
                border: "none",
                borderRadius: 12,
                padding: "10px 14px",
                color: "white",
                fontSize: 12,
                fontWeight: 600,
                fontFamily: "inherit",
                cursor: "pointer",
              }}
            >
              {session.isAdmin ? "All Activity" : "History"}
            </button>
            <button
              onClick={() => { setSession(null); setReceipts([]); setDonations([]); }}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "none",
                borderRadius: 12,
                padding: "10px 12px",
                color: "rgba(255,255,255,0.7)",
                fontSize: 11,
                fontWeight: 600,
                fontFamily: "inherit",
                cursor: "pointer",
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </div>

      <div style={styles.statsRow}>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>{session.isAdmin ? "All Expenses" : "Today\u2019s Expenses"}</div>
          <div style={{ ...styles.statValue, color: "#E85D3A" }}>{fmt(session.isAdmin ? totalExpenses : todayExpenses)}</div>
          <div style={styles.statSub}>
            {session.isAdmin ? receipts.length : todayReceipts.length} receipt{(session.isAdmin ? receipts.length : todayReceipts.length) !== 1 ? "s" : ""}
          </div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Total Donated</div>
          <div style={{ ...styles.statValue, color: "#2D6A4F" }}>{fmtLbs(totalDonated)}</div>
          <div style={styles.statSub}>{donations.length} donation{donations.length !== 1 ? "s" : ""}</div>
        </div>
      </div>

      <div style={styles.actionArea}>
        <button
          style={{
            ...styles.bigButton,
            background: "linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%)",
            color: "white",
            boxShadow: "0 4px 20px rgba(27,67,50,0.3)",
          }}
          onClick={() => fileInputRef.current?.click()}
          onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.98)")}
          onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
        >
          <div style={{ ...styles.iconCircle, background: "rgba(255,255,255,0.2)" }}>
            <CameraIcon />
          </div>
          <div>
            <div>Snap Receipt</div>
            <div style={{ fontSize: 12, fontWeight: 400, opacity: 0.8, marginTop: 2 }}>
              AI reads it automatically
            </div>
          </div>
        </button>

        <button
          style={{
            ...styles.bigButton,
            background: "white",
            color: "#1A1A1A",
            boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
            border: "2px solid #E8E4DE",
          }}
          onClick={() => setView("addDonation")}
          onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.98)")}
          onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
        >
          <div style={{ ...styles.iconCircle, background: "#45B69C20", color: "#45B69C" }}>
            <ScaleIcon />
          </div>
          <div>
            <div>Log Donation</div>
            <div style={{ fontSize: 12, fontWeight: 400, color: "#888", marginTop: 2 }}>
              Track weight & job
            </div>
          </div>
        </button>
      </div>

      {/* Recent activity */}
      {(receipts.length > 0 || donations.length > 0) && (
        <>
          <div style={styles.sectionTitle}>Recent Activity</div>
          {[...receipts, ...donations]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 5)
            .map((item) =>
              "amount" in item ? (
                <div key={"r" + item.id} style={styles.listItem}>
                  <span style={{ ...styles.catDot, background: CAT_COLORS[item.category] }} />
                  <div style={{ flex: 1 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{item.vendor}</span>
                    <span style={{ fontSize: 12, color: "#888", marginLeft: 8 }}>
                      {item.category}
                      {session.isAdmin && item.crewMember && ` · ${item.crewMember.name}`}
                    </span>
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{fmt(item.amount)}</span>
                </div>
              ) : (
                <div key={"d" + item.id} style={styles.listItem}>
                  <span style={{ ...styles.catDot, background: "#45B69C" }} />
                  <div style={{ flex: 1 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>Donation</span>
                    <span style={{ fontSize: 12, color: "#888", marginLeft: 8 }}>
                      {item.job || ""}
                      {session.isAdmin && item.crewMember && ` · ${item.crewMember.name}`}
                    </span>
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 15, color: "#2D6A4F" }}>{fmtLbs(item.weight)}</span>
                </div>
              )
            )}
        </>
      )}

      {/* All-time total footer */}
      {receipts.length > 0 && (
        <div style={{ padding: "20px", textAlign: "center" as const, color: "#999", fontSize: 12 }}>
          {session.isAdmin ? "Company total" : "All-time"}: {fmt(totalExpenses)} across {receipts.length} receipts
        </div>
      )}
    </div>
  );
}
