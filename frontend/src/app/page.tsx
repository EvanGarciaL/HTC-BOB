"use client";

import React, { useMemo, useState } from "react";
import trendsData from "./latest_trends.json";

const ITEMS_PER_PAGE = 50;

interface TrendRecord {
  term: string;
  google_trends?: unknown;
  amazon_trends?: unknown;
  business_filter?: {
    category?: string | null;
    product_format?: string | null;
    passes?: boolean;
  };
  combined_signals?: {
    google_opportunity_score?: number | null;
    amazon_opportunity_score?: number | null;
  };
  trust_breakdown?: {
    trajectory_30?: number;
    uniqueness_20?: number;
    sourcing_15?: number;
    translation_15?: number;
    risk_20?: number;
    total_score?: number;
    risk_notes?: string;
    passed?: boolean;
  };
  product_insights?: {
    competitors?: string[];
    recommendations?: string[];
  };
}

interface TrendsPayload {
  generated_at?: string;
  trusted_trends?: TrendRecord[];
}

const SORT_OPTIONS = [
  { id: "featured", label: "Featured" },
  { id: "alpha-asc", label: "A–Z" },
  { id: "alpha-desc", label: "Z–A" },
  { id: "google-desc", label: "Search demand high" },
  { id: "google-asc", label: "Search demand low" },
  { id: "amazon-desc", label: "Shopping demand high" },
  { id: "amazon-asc", label: "Shopping demand low" },
  { id: "trust-desc", label: "Trust score high" },
  { id: "trust-asc", label: "Trust score low" },
  { id: "ready-first", label: "Ready first" },
] as const;

const HELP_CONTENT: Record<
  string,
  { title: string; meaning: string; calculation: string }
> = {
  trajectory: {
    title: "Trajectory (velocity)",
    meaning: "How quickly the trend is gaining momentum across tracked signals.",
    calculation:
      "Built from the Google opportunity signal and Amazon opportunity signal, then scaled into the 30-point trajectory bucket.",
  },
  uniqueness: {
    title: "Uniqueness (whitespace)",
    meaning: "How open the market still looks compared with more crowded concepts.",
    calculation:
      "Taken from the whitespace estimate in the trust scoring logic, then scaled into the 20-point uniqueness bucket.",
  },
  sourcing: {
    title: "Sourcing feasibility",
    meaning: "How realistic it is to source, manufacture, and support consistently.",
    calculation:
      "Pulled directly from the sourcing feasibility score and capped at 15 points in the trust model.",
  },
  translation: {
    title: "Market translation",
    meaning: "How easily the trend turns into a product consumers immediately understand.",
    calculation:
      "Pulled directly from the translation-to-market score and capped at 15 points in the trust model.",
  },
  risk: {
    title: "FDA & shelf-life",
    meaning: "How cleanly the item passes shelf-life and restricted-ingredient checks.",
    calculation:
      "Based on the compliance and shelf-stability checks in the trust model, then scaled into the 20-point risk bucket.",
  },
};

function formatLabel(value: string | null | undefined) {
  if (!value) return "";
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getMetricColor(ratio: number) {
  if (ratio <= 0.25) return "#a43c2f";
  if (ratio <= 0.5) return "#c47d1e";
  if (ratio <= 0.75) return "#5d8768";
  return "#1d6f5f";
}

function TotalTrustRing({ score }: { score: number }) {
  const safeScore = Math.max(0, Math.min(score || 0, 100));
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safeScore / 100);
  const color = getMetricColor(safeScore / 100);

  return (
    <div className="trust-ring-wrap">
      <div className="trust-ring" role="img" aria-label={`Total TRUST Score ${safeScore.toFixed(1)} out of 100`}>
        <svg viewBox="0 0 156 156">
          <circle className="trust-ring-track" cx="78" cy="78" r={radius} />
          <circle
            className="trust-ring-fill"
            cx="78"
            cy="78"
            r={radius}
            stroke={color}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="trust-ring-center">
          <span className="trust-ring-title">Total TRUST Score</span>
          <span className="trust-ring-value">{safeScore.toFixed(1)}</span>
          <span className="trust-ring-max">/ 100</span>
        </div>
      </div>
    </div>
  );
}

function VerticalScoreBars({
  value,
  max,
}: {
  value: number;
  max: number;
}) {
  const safeMax = max || 1;
  const ratio = Math.max(0, Math.min(value / safeMax, 1));
  const fill = ratio * 5;
  const color = getMetricColor(ratio);

  return (
    <div className="vbar-stack" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, index) => {
        const segmentFill = Math.max(0, Math.min(fill - index, 1));
        return (
          <span className="vbar-seg-shell" key={index}>
            <span
              className="vbar-seg-fill"
              style={{
                height: `${segmentFill * 100}%`,
                background: color,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}

function GeminiStar({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C12.3 7.4 16.6 11.7 22 12C16.6 12.3 12.3 16.6 12 22C11.7 16.6 7.4 12.3 2 12C7.4 11.7 11.7 7.4 12 2Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M13.2 13.2L17 17"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HelpButton({
  metricKey,
  activeMetric,
  onToggle,
}: {
  metricKey: string;
  activeMetric: string | null;
  onToggle: (metricKey: string) => void;
}) {
  const isOpen = activeMetric === metricKey;
  const content = HELP_CONTENT[metricKey];

  return (
    <div className="help-wrap">
      <button
        type="button"
        className="help-button"
        onClick={(event) => {
          event.stopPropagation();
          onToggle(metricKey);
        }}
        aria-label={`About ${content.title}`}
      >
        ?
      </button>
      {isOpen && (
        <div className="help-popup" onClick={(event) => event.stopPropagation()}>
          <div className="help-popup-title">{content.title}</div>
          <div className="help-popup-block">
            <div className="help-popup-label">Meaning</div>
            <p className="help-popup-copy">{content.meaning}</p>
          </div>
          <div className="help-popup-block">
            <div className="help-popup-label">Calculation</div>
            <div className="help-popup-equation">{content.calculation}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const data = trendsData as TrendsPayload;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [format, setFormat] = useState("");
  const [source, setSource] = useState("");
  const [passingOnly, setPassingOnly] = useState(false);
  const [sortKey, setSortKey] = useState<string>("featured");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCardId, setSelectedCardId] = useState<number>(0);
  const [activeHelpMetric, setActiveHelpMetric] = useState<string | null>(null);
  const [insightModal, setInsightModal] = useState<{
    type: "recommendations" | "competitors";
    term: string;
    category: string;
  } | null>(null);
  const [insightState, setInsightState] = useState<{
    loading: boolean;
    error: string | null;
    competitors: string[];
    recommendations: string[];
  }>({
    loading: false,
    error: null,
    competitors: [],
    recommendations: [],
  });

  function resetSelection() {
    setCurrentPage(1);
    setSelectedCardId(0);
    setActiveHelpMetric(null);
  }

  const trends = useMemo(() => data.trusted_trends ?? [], [data]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(trends.map((record) => record.business_filter?.category).filter(Boolean)),
      ).sort() as string[],
    [trends],
  );

  const formats = useMemo(
    () =>
      Array.from(
        new Set(trends.map((record) => record.business_filter?.product_format).filter(Boolean)),
      ).sort() as string[],
    [trends],
  );

  const passing = trends.filter((record) => record.business_filter?.passes).length;
  const monitoring = trends.length - passing;

  const filteredRecords = useMemo(() => {
    const matchesSource = (record: TrendRecord) => {
      if (!source) return true;
      const hasGoogle = Boolean(record.google_trends);
      const hasAmazon = Boolean(record.amazon_trends);
      if (source === "both") return hasGoogle && hasAmazon;
      if (source === "google") return hasGoogle && !hasAmazon;
      if (source === "amazon") return hasAmazon && !hasGoogle;
      return true;
    };

    const getGoogle = (record: TrendRecord) => record.combined_signals?.google_opportunity_score ?? -1;
    const getAmazon = (record: TrendRecord) => record.combined_signals?.amazon_opportunity_score ?? -1;
    const getTrust = (record: TrendRecord) => record.trust_breakdown?.total_score ?? -1;

    const records = trends.filter((record) => {
      const term = String(record.term || "").toLowerCase();
      return (
        (!search || term.includes(search.toLowerCase())) &&
        (!category || record.business_filter?.category === category) &&
        (!format || record.business_filter?.product_format === format) &&
        (!passingOnly || record.business_filter?.passes) &&
        matchesSource(record)
      );
    });

    records.sort((a, b) => {
      if (sortKey === "alpha-asc") return a.term.localeCompare(b.term);
      if (sortKey === "alpha-desc") return b.term.localeCompare(a.term);
      if (sortKey === "google-desc") return getGoogle(b) - getGoogle(a);
      if (sortKey === "google-asc") return getGoogle(a) - getGoogle(b);
      if (sortKey === "amazon-desc") return getAmazon(b) - getAmazon(a);
      if (sortKey === "amazon-asc") return getAmazon(a) - getAmazon(b);
      if (sortKey === "trust-desc") return getTrust(b) - getTrust(a);
      if (sortKey === "trust-asc") return getTrust(a) - getTrust(b);
      if (sortKey === "ready-first") {
        return Number(Boolean(b.business_filter?.passes)) - Number(Boolean(a.business_filter?.passes));
      }
      return getTrust(b) - getTrust(a);
    });

    return records;
  }, [trends, search, category, format, source, passingOnly, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / ITEMS_PER_PAGE));
  const currentPageSafe = Math.min(currentPage, totalPages);
  const pageStartIndex = (currentPageSafe - 1) * ITEMS_PER_PAGE;
  const pageRecords = filteredRecords.slice(pageStartIndex, pageStartIndex + ITEMS_PER_PAGE);

  const activeIndex = pageRecords.length > 0 ? Math.min(selectedCardId, pageRecords.length - 1) : -1;
  const activeRecord = activeIndex >= 0 ? pageRecords[activeIndex] : null;
  const activeTrust = activeRecord?.trust_breakdown || {};
  const activePass = Boolean(activeRecord?.business_filter?.passes);

  async function openInsightModal(type: "recommendations" | "competitors", record: TrendRecord) {
    setInsightModal({
      type,
      term: record.term,
      category: record.business_filter?.category || "uncategorized",
    });

    const fallback = record.product_insights || {};
    setInsightState({
      loading: true,
      error: null,
      competitors: fallback.competitors || [],
      recommendations: fallback.recommendations || [],
    });

    try {
      const query = new URLSearchParams({
        term: record.term,
        category: record.business_filter?.category || "uncategorized",
      });
      const response = await fetch(`/api/product-insights?${query.toString()}`);
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "Unable to fetch product insights.");
      }
      setInsightState({
        loading: false,
        error: null,
        competitors: payload.competitors || [],
        recommendations: payload.recommendations || [],
      });
    } catch (error) {
      setInsightState((current) => ({
        ...current,
        loading: false,
        error: error instanceof Error ? error.message : "Unable to fetch product insights.",
      }));
    }
  }

  function formatSignalValue(value: number | null | undefined) {
    if (value === null || value === undefined || Number.isNaN(value)) return "—";
    return Number(value).toFixed(1);
  }

  function signalTone(value: number | null | undefined) {
    if (value === null || value === undefined || Number.isNaN(value)) return "muted";
    if (value >= 80) return "high";
    if (value >= 60) return "medium";
    return "low";
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <span className="topbar-brand">Prince of Peace</span>
          <span className="topbar-sep" aria-hidden="true" />
          <span className="topbar-product">BOB: Best of Buyers</span>
        </div>
      </header>

      <div className="workspace">
        <div className="sidebar-slot">
          <aside className="sidebar" aria-label="Trust score breakdown and product insights">
          {activeRecord ? (
            <>
              <div className="inspector-header">
                <span className="inspector-kicker">Selected opportunity</span>
                <div className="inspector-title-row">
                  <h2 className="inspector-term">{activeRecord.term}</h2>
                  <span className={`status-badge ${activePass ? "ready" : "watching"}`}>
                    {activePass ? "Ready" : "Monitoring"}
                  </span>
                </div>
                <TotalTrustRing score={activeTrust.total_score ?? 0} />
              </div>

              <div className="inspector-section">
                <h3 className="inspector-section-title">Score factors</h3>

                <div className="vbar-chart">
                  {[
                    { key: "trajectory", label: "Traj.", value: activeTrust.trajectory_30 ?? 0, max: 30, highlight: false },
                    { key: "uniqueness", label: "Unique", value: activeTrust.uniqueness_20 ?? 0, max: 20, highlight: false },
                    { key: "sourcing", label: "Source", value: activeTrust.sourcing_15 ?? 0, max: 15, highlight: false },
                    { key: "translation", label: "Market", value: activeTrust.translation_15 ?? 0, max: 15, highlight: false },
                    { key: "risk", label: "Risk", value: activeTrust.risk_20 ?? 0, max: 20, highlight: activePass },
                  ].map((item) => (
                    <div className="vbar-col" key={item.key}>
                      <span className={`vbar-value ${item.highlight ? "high" : ""}`}>{item.value}</span>
                      <VerticalScoreBars value={item.value} max={item.max} />
                      <div className="vbar-label">
                        <span>{item.label}</span>
                        <span className="vbar-max">/{item.max}</span>
                        <HelpButton
                          metricKey={item.key}
                          activeMetric={activeHelpMetric}
                          onToggle={(metricKey) =>
                            setActiveHelpMetric((current) => (current === metricKey ? null : metricKey))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="compliance-row">
                  <span className="metric-label">Compliance</span>
                  <span className={`agent-notes ${activePass ? "ok" : ""}`}>
                    {activePass ? "Cleared" : (activeTrust.risk_notes || "Flagged compliance issue.")}
                  </span>
                </div>
              </div>

              <div className="inspector-section">
                <h3 className="inspector-section-title">AI insights</h3>
                <div className="inspector-actions">
                  <button
                    type="button"
                    className="ai-action-btn primary"
                    onClick={() => openInsightModal("recommendations", activeRecord)}
                  >
                    <GeminiStar size={14} />
                    Product recommendations
                  </button>
                  <button
                    type="button"
                    className="ai-action-btn"
                    onClick={() => openInsightModal("competitors", activeRecord)}
                  >
                    <GeminiStar size={14} />
                    Product competitors
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="inspector-empty">
              Select an opportunity card to view its trust score breakdown, product recommendations, and competitors.
            </div>
          )}
          </aside>
        </div>

        <div className="workspace-main">
          <section className="controls-band" aria-label="Filters and global statistics">
            <div className="controls-inner">
              <div className="filters-group">
                <div className="filters-grid">
                  <div className="field">
                    <label htmlFor="filter-search">Keyword</label>
                    <input
                      id="filter-search"
                      type="text"
                      placeholder="Search terms"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        resetSelection();
                      }}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="filter-category">Category</label>
                    <select
                      id="filter-category"
                      value={category}
                      onChange={(event) => {
                        setCategory(event.target.value);
                        resetSelection();
                      }}
                    >
                      <option value="">All categories</option>
                      {categories.map((value) => (
                        <option key={value} value={value}>
                          {formatLabel(value)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="filter-format">Product type</label>
                    <select
                      id="filter-format"
                      value={format}
                      onChange={(event) => {
                        setFormat(event.target.value);
                        resetSelection();
                      }}
                    >
                      <option value="">All types</option>
                      {formats.map((value) => (
                        <option key={value} value={value}>
                          {formatLabel(value)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="filter-source">Signal source</label>
                    <select
                      id="filter-source"
                      value={source}
                      onChange={(event) => {
                        setSource(event.target.value);
                        resetSelection();
                      }}
                    >
                      <option value="">All signals</option>
                      <option value="both">Google + Amazon</option>
                      <option value="google">Google only</option>
                      <option value="amazon">Amazon only</option>
                    </select>
                  </div>
                </div>

                <div className="filters-footer">
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={passingOnly}
                      onChange={(event) => {
                        setPassingOnly(event.target.checked);
                        resetSelection();
                      }}
                    />
                    <span>Ready opportunities only</span>
                  </label>

                  <div className="legend">
                    <span className="legend-item">
                      <span className="legend-dot" style={{ background: "var(--green)" }} />
                      Ready
                    </span>
                    <span className="legend-item">
                      <span className="legend-dot" style={{ background: "var(--ink-muted)" }} />
                      Monitoring
                    </span>
                    <span className="legend-item">
                      <span className="legend-dot" style={{ background: "var(--accent)" }} />
                      Selected
                    </span>
                  </div>
                </div>
              </div>

              <div className="stats">
                <article className="stat">
                  <div className="stat-label">Tracked signals</div>
                  <div className="stat-value">{trends.length}</div>
                </article>
                <article className="stat">
                  <div className="stat-label">Ready</div>
                  <div className="stat-value accent">{passing}</div>
                </article>
                <article className="stat">
                  <div className="stat-label">Monitoring</div>
                  <div className="stat-value">{monitoring}</div>
                </article>
              </div>
            </div>
          </section>

          <main className="main">
          <div className="main-header">
            <div className="main-title">Opportunities</div>
            <div className="result-count">{filteredRecords.length} results</div>
          </div>

          <div className="sort-bar">
            <span className="sort-label">Sort</span>
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`sort-btn ${sortKey === option.id ? "active" : ""}`}
                onClick={() => {
                  setSortKey(option.id);
                  resetSelection();
                }}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="page-range">
            Showing {filteredRecords.length === 0 ? 0 : pageStartIndex + 1}–
            {Math.min(pageStartIndex + ITEMS_PER_PAGE, filteredRecords.length)} of {filteredRecords.length}
          </div>

          <div className="card-grid">
            {pageRecords.map((record, idx) => {
              const trust = record.trust_breakdown || {};
              const passed = Boolean(record.business_filter?.passes);
              const isSelected = activeIndex === idx;
              const googleScore = record.combined_signals?.google_opportunity_score ?? null;
              const amazonScore = record.combined_signals?.amazon_opportunity_score ?? null;

              return (
                <article
                  key={record.term}
                  className={`opportunity-card ${passed ? "pass" : "fail"} ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedCardId(idx);
                    setActiveHelpMetric(null);
                  }}
                >
                  <div>
                    <div className="card-top">
                      <h2 className="card-term">{record.term}</h2>
                      <div className="card-score">
                        <span className="card-score-value">{formatSignalValue(trust.total_score)}</span>
                        <span className="card-score-label">Trust</span>
                      </div>
                    </div>

                    <div className="card-meta">
                      <span className={`status-badge ${passed ? "ready" : "watching"}`}>
                        {passed ? "Ready" : "Monitoring"}
                      </span>
                      {record.business_filter?.category && (
                        <span className="tag">{formatLabel(record.business_filter.category)}</span>
                      )}
                      {record.business_filter?.product_format && (
                        <span className="tag">{formatLabel(record.business_filter.product_format)}</span>
                      )}
                    </div>
                  </div>

                  <div className="signal-grid">
                    <div className="signal-card">
                      <div className="signal-label">Search demand</div>
                      <div className={`signal-value ${signalTone(googleScore)}`}>
                        {formatSignalValue(googleScore)}
                      </div>
                    </div>
                    <div className="signal-card">
                      <div className="signal-label">Shopping demand</div>
                      <div className={`signal-value ${signalTone(amazonScore)}`}>
                        {formatSignalValue(amazonScore)}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredRecords.length === 0 && (
            <div className="empty">
              <SearchIcon />
              <h3>No opportunities found</h3>
              <p>Try adjusting your filters or search terms.</p>
            </div>
          )}

          {filteredRecords.length > ITEMS_PER_PAGE && (
            <div className="pagination">
              <button
                type="button"
                className="page-btn"
                disabled={currentPageSafe === 1}
                onClick={() => {
                  setCurrentPage((page) => Math.max(1, page - 1));
                  setSelectedCardId(0);
                }}
              >
                Previous
              </button>
              <div className="page-list">
                {Array.from({ length: totalPages }).map((_, index) => {
                  const page = index + 1;
                  return (
                    <button
                      type="button"
                      key={page}
                      className={`page-number ${page === currentPageSafe ? "active" : ""}`}
                      onClick={() => {
                        setCurrentPage(page);
                        setSelectedCardId(0);
                      }}
                    >
                      {page}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="page-btn"
                disabled={currentPageSafe === totalPages}
                onClick={() => {
                  setCurrentPage((page) => Math.min(totalPages, page + 1));
                  setSelectedCardId(0);
                }}
              >
                Next
              </button>
            </div>
          )}
          </main>
        </div>
      </div>

      {insightModal && (
        <div className="modal-backdrop" onClick={() => setInsightModal(null)}>
          <div className="modal-window" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-kicker">{insightModal.term}</div>
                <h3 className="modal-title">
                  <GeminiStar size={16} />
                  {insightModal.type === "recommendations" ? "Product recommendations" : "Product competitors"}
                </h3>
              </div>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setInsightModal(null)}
                aria-label="Close modal"
              >
                <CloseIcon />
              </button>
            </div>

            {insightState.loading && <div className="modal-message">Loading insights</div>}
            {!insightState.loading && insightState.error && (
              <div className="modal-message">{insightState.error}</div>
            )}

            {!insightState.loading && !insightState.error && (
              <div className="modal-list">
                {(insightModal.type === "recommendations"
                  ? insightState.recommendations
                  : insightState.competitors
                ).length > 0 ? (
                  (insightModal.type === "recommendations"
                    ? insightState.recommendations
                    : insightState.competitors
                  ).map((item, index) => (
                    <div className="modal-list-item" key={`${item}-${index}`}>
                      {item}
                    </div>
                  ))
                ) : (
                  <div className="modal-message">No information available yet.</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
