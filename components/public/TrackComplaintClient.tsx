"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileSearch,
  History,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ComplaintRecord } from "@/types";
import { SOLAPUR_MAP_CENTER } from "@/lib/constants";
import { DEMO_COMPLAINTS } from "@/lib/demo-data";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Progress } from "@/components/ui/progress";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { DemoNoticeBanner } from "@/components/common/DemoNoticeBanner";
import { EmptyState } from "@/components/common/EmptyState";
import { SeverityBadge, StatusBadge } from "@/components/common/StatusBadge";
import { CivicMap } from "@/components/maps/CivicMap";
import {
  formatCoordinates,
  hasExplicitCoordinates,
  resolveComplaintPosition,
} from "@/components/maps/map-utils";
import { cn, formatCivicDate, formatCivicDateTime } from "@/lib/utils";

const QUICK_SAMPLE_REFS = [
  "CC-SOL-2026-0142",
  "CC-SOL-2026-0139",
  "CC-SOL-2026-0148",
  "CC-SOL-2026-0151",
];
const RECENT_TRACKED_KEY = "civiccare-recently-tracked";
const MAX_RECENT_TRACKED = 5;

function formatSlaDuration(milliseconds: number) {
  const totalMinutes = Math.floor(Math.abs(milliseconds) / 60_000);
  const days = Math.floor(totalMinutes / 1_440);
  const hours = Math.floor((totalMinutes % 1_440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function TrackComplaintClient() {
  const searchParams = useSearchParams();
  const refFromUrl = searchParams.get("ref") ?? "";
  const initialRef = refFromUrl || DEMO_COMPLAINTS[0].referenceId;

  return <TrackComplaintInner key={initialRef} initialRef={initialRef} />;
}

function TrackComplaintInner({ initialRef }: { initialRef: string }) {
  const [query, setQuery] = useState<string>(initialRef);
  const [activeRef, setActiveRef] = useState<string>(initialRef);
  const [recentReferences, setRecentReferences] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const initialTimeTimeout = window.setTimeout(() => {
      setCurrentTime(Date.now());
    }, 0);
    const clockInterval = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 60_000);

    return () => {
      window.clearTimeout(initialTimeTimeout);
      window.clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    const restoreTimeoutId = window.setTimeout(() => {
      let storedReferences: string[] = [];

      try {
        const stored = window.localStorage.getItem(RECENT_TRACKED_KEY);
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (!Array.isArray(parsed)) {
            throw new Error("Stored recent complaint references are invalid.");
          }
          storedReferences = parsed.filter(
            (reference): reference is string =>
              typeof reference === "string" &&
              DEMO_COMPLAINTS.some(
                (complaint) =>
                  complaint.referenceId.toLowerCase() === reference.toLowerCase()
              )
          );
        }
      } catch {
        window.localStorage.removeItem(RECENT_TRACKED_KEY);
        toast.error("Could not restore recently tracked complaints");
      }

      const initialComplaint = DEMO_COMPLAINTS.find(
        (complaint) =>
          complaint.referenceId.toLowerCase() === initialRef.trim().toLowerCase()
      );
      const nextReferences = [
        ...(initialComplaint ? [initialComplaint.referenceId] : []),
        ...storedReferences.filter(
          (reference) =>
            reference.toLowerCase() !== initialComplaint?.referenceId.toLowerCase()
        ),
      ].slice(0, MAX_RECENT_TRACKED);

      setRecentReferences(nextReferences);
      if (initialComplaint) {
        try {
          window.localStorage.setItem(
            RECENT_TRACKED_KEY,
            JSON.stringify(nextReferences)
          );
        } catch {
          toast.error("Could not save recently tracked complaints");
        }
      }
    }, 0);

    return () => window.clearTimeout(restoreTimeoutId);
  }, [initialRef]);

  const matchedComplaint: ComplaintRecord | undefined = DEMO_COMPLAINTS.find(
    (c) => c.referenceId.toLowerCase() === activeRef.trim().toLowerCase()
  );

  const resolutionStage = matchedComplaint
    ? matchedComplaint.timeline.find((step) => step.active)?.step ??
      matchedComplaint.timeline.filter((step) => step.completed).length
    : 0;
  const resolutionProgress = matchedComplaint
    ? Math.round((resolutionStage / matchedComplaint.timeline.length) * 100)
    : 0;
  const slaTargetTimestamp = matchedComplaint
    ? Date.parse(matchedComplaint.slaTargetDate)
    : 0;
  const slaRemaining = currentTime === null ? null : slaTargetTimestamp - currentTime;
  const slaOverdue =
    matchedComplaint?.status !== "resolved" &&
    slaRemaining !== null &&
    slaRemaining <= 0;
  const slaResolvedOnTime =
    matchedComplaint?.status === "resolved" &&
    Date.parse(matchedComplaint.updatedAt) <= slaTargetTimestamp;
  const slaWindowDuration = matchedComplaint
    ? slaTargetTimestamp - Date.parse(matchedComplaint.submittedAt)
    : 0;
  const slaElapsedPercent =
    matchedComplaint && currentTime !== null && slaWindowDuration > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((currentTime - Date.parse(matchedComplaint.submittedAt)) /
                slaWindowDuration) *
                100
            )
          )
        )
      : 0;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reference = query.trim();
    setActiveRef(reference);
    rememberReference(reference);
  };

  const handleQuickSelect = (refId: string) => {
    setQuery(refId);
    setActiveRef(refId);
    rememberReference(refId);
  };

  const rememberReference = (reference: string) => {
    const complaint = DEMO_COMPLAINTS.find(
      (item) => item.referenceId.toLowerCase() === reference.trim().toLowerCase()
    );
    if (!complaint) return;

    const nextReferences = [
      complaint.referenceId,
      ...recentReferences.filter(
        (item) => item.toLowerCase() !== complaint.referenceId.toLowerCase()
      ),
    ].slice(0, MAX_RECENT_TRACKED);
    setRecentReferences(nextReferences);
    try {
      window.localStorage.setItem(
        RECENT_TRACKED_KEY,
        JSON.stringify(nextReferences)
      );
    } catch {
      toast.error("Could not save recently tracked complaints");
    }
  };

  const clearRecentReferences = () => {
    setRecentReferences([]);
    try {
      window.localStorage.removeItem(RECENT_TRACKED_KEY);
      toast.success("Recently tracked complaints cleared");
    } catch {
      toast.error("Could not clear recently tracked complaints");
    }
  };

  return (
    <div className="space-y-6">
      <DemoNoticeBanner message="Tracking lookups query Phase 1 demonstration records. Select any sample reference ID below or pass ?ref= in the URL to inspect different complaint lifecycle stages." />

      {/* Reference ID Search */}
      <Card padding="md">
        <search>
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
            aria-label="Track complaint by reference ID"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  id="track-reference-id"
                  type="search"
                  label="Complaint Reference ID"
                  placeholder="Enter reference ID (e.g., CC-SOL-2026-0142)"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  leadingIcon={<Search className="h-4 w-4" />}
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                />
              </div>
              <Button type="submit" variant="primary" size="md">
                Track Status
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-[var(--color-text-secondary)]">
                Sample Demo IDs:
              </span>
              {QUICK_SAMPLE_REFS.map((refId) => {
                const isSelected =
                  activeRef.trim().toLowerCase() === refId.toLowerCase();
                return (
                  <button
                    key={refId}
                    type="button"
                    onClick={() => handleQuickSelect(refId)}
                    className={cn(
                      "rounded-full border px-3 py-1 font-mono text-xs transition-colors cursor-pointer",
                      isSelected
                        ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]"
                        : "border-[var(--color-border)] bg-[var(--color-bg-main)] text-[var(--color-text-tertiary)] hover:border-[var(--color-border-strong)]"
                    )}
                  >
                    {refId}
                  </button>
                );
              })}
            </div>

            {recentReferences.length > 0 ? (
              <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    Recently tracked
                  </p>
                  <button
                    type="button"
                    onClick={clearRecentReferences}
                    className="inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Clear history
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {recentReferences.map((reference) => {
                    const complaint = DEMO_COMPLAINTS.find(
                      (item) => item.referenceId === reference
                    );
                    if (!complaint) return null;

                    return (
                      <button
                        key={reference}
                        type="button"
                        onClick={() => handleQuickSelect(reference)}
                        aria-current={
                          activeRef.toLowerCase() === reference.toLowerCase()
                            ? "true"
                            : undefined
                        }
                        className={cn(
                          "rounded-[var(--radius-md)] border px-3 py-2 text-left transition-colors",
                          activeRef.toLowerCase() === reference.toLowerCase()
                            ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)]"
                            : "border-[var(--color-border)] bg-[var(--color-bg-main)] hover:border-[var(--color-border-strong)]"
                        )}
                      >
                        <span className="block font-mono text-[11px] font-semibold text-[var(--color-primary)]">
                          {complaint.referenceId}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-[var(--color-text-secondary)]">
                          {complaint.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </form>
        </search>
      </Card>

      {/* Matched Complaint View or Not Found State */}
      {!matchedComplaint ? (
        <EmptyState
          icon={<FileSearch className="h-6 w-6" />}
          title={`No demonstration record found for "${activeRef || "empty query"}"`}
          description="Verify the reference format (e.g., CC-SOL-2026-0142) or choose one of the sample demonstration reference IDs above."
          action={
            <Button
              variant="outline"
              onClick={() => handleQuickSelect(DEMO_COMPLAINTS[0].referenceId)}
            >
              Load Sample {DEMO_COMPLAINTS[0].referenceId}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Summary + 4-Step Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {/* Complaint Information Card */}
            <Card padding="lg" className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded bg-[var(--color-bg-secondary)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--color-navy)]">
                      {matchedComplaint.referenceId}
                    </span>
                    <StatusBadge status={matchedComplaint.status} />
                    <SeverityBadge severity={matchedComplaint.severity} />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-navy)]">
                    {matchedComplaint.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-main)] px-3.5 py-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                    <CategoryIcon
                      category={matchedComplaint.category}
                      className="h-4 w-4"
                    />
                  </span>
                  <div className="text-xs">
                    <p className="font-semibold text-[var(--color-navy)]">
                      {matchedComplaint.categoryLabel}
                    </p>
                    <p className="text-[var(--color-text-secondary)]">
                      {matchedComplaint.reporterLabel}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-tertiary)]">
                {matchedComplaint.description}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Submitted On
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--color-navy)] tabular-nums">
                    <Calendar className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                    <span>{formatCivicDate(matchedComplaint.submittedAt)}</span>
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Last Updated
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--color-navy)] tabular-nums">
                    <Clock className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                    <span>{formatCivicDate(matchedComplaint.updatedAt)}</span>
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Citizen Support
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--color-navy)] tabular-nums">
                    {matchedComplaint.upvotes} upvotes (demo)
                  </p>
                </div>
              </div>
            </Card>

            {/* Four-Step Status Timeline */}
            <Card padding="lg" className="space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold text-[var(--color-navy)]">
                    Four-Step Action Timeline
                  </h3>
                  <span className="text-xs font-medium text-[var(--color-primary)] tabular-nums">
                    Stage {resolutionStage} of {matchedComplaint.timeline.length} • {resolutionProgress}%
                  </span>
                </div>
                <Progress
                  value={resolutionProgress}
                  aria-label={`Complaint resolution progress: Stage ${resolutionStage} of ${matchedComplaint.timeline.length}`}
                />
              </div>

              <ol className="relative space-y-5 pl-6 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[var(--color-border)]">
                {matchedComplaint.timeline.map((step) => (
                  <li key={step.step} className="relative pl-4">
                    <span
                      className={cn(
                        "absolute -left-[24px] top-1 flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold",
                        step.completed
                          ? "border-[#262626] bg-[#262626] text-[#FAFAFA]"
                          : step.active
                            ? "border-[#171717] bg-[#171717] text-[#FAFAFA] ring-4 ring-[#E5E5E5]"
                            : "border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]"
                      )}
                      aria-hidden="true"
                    >
                      {step.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        step.step
                      )}
                    </span>

                    <div
                      className={cn(
                        "rounded-[var(--radius-md)] border p-4",
                        step.active
                          ? "border-[var(--color-primary-border)] bg-[var(--color-primary-soft)]/50"
                          : "border-[var(--color-border)] bg-[var(--color-bg-main)]/40"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--color-navy)]">
                          Step {step.step}: {step.label}
                        </p>
                        <span className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                          {step.timestamp
                            ? formatCivicDateTime(step.timestamp)
                            : "Pending milestone"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--color-text-secondary)]">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>

          {/* Right Column: Location, SLA & Evidence Preview */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Location Information */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-navy)]">
                  <MapPin className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                  <h3>Location Information</h3>
                </div>
                <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                  Solapur OSM
                </span>
              </div>

              {(() => {
                const resolvedPos = resolveComplaintPosition(matchedComplaint);
                const explicit = hasExplicitCoordinates(matchedComplaint);

                return (
                  <>
                    <CivicMap
                      complaints={[matchedComplaint]}
                      center={
                        resolvedPos
                          ? { lat: resolvedPos.lat, lng: resolvedPos.lng }
                          : SOLAPUR_MAP_CENTER
                      }
                      zoom={explicit ? 15 : 13}
                      heightClassName="h-[220px]"
                      showResetControl={false}
                      missingCoordinatesMessage="Exact GPS pin unavailable; displaying Solapur ward context."
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-main)] px-3 py-2 text-[11px]">
                      <span className="font-mono font-medium text-[var(--color-navy)] tabular-nums">
                        {resolvedPos
                          ? formatCoordinates({
                              lat: resolvedPos.lat,
                              lng: resolvedPos.lng,
                            })
                          : "Coordinates pending"}
                      </span>
                      <span className="text-[var(--color-text-muted)]">
                        {resolvedPos?.isEstimated ? "Approx. demo pin" : "Reported pin"}
                      </span>
                    </div>
                  </>
                );
              })()}

              <dl className="space-y-2.5 text-xs">
                <div>
                  <dt className="font-semibold text-[var(--color-text-secondary)]">
                    Municipal Ward
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-[var(--color-navy)]">
                    {matchedComplaint.wardName}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--color-text-secondary)]">
                    Street Address
                  </dt>
                  <dd className="mt-0.5 text-[var(--color-text-primary)]">
                    {matchedComplaint.address}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--color-text-secondary)]">
                    Nearest Landmark
                  </dt>
                  <dd className="mt-0.5 text-[var(--color-text-primary)]">
                    {matchedComplaint.landmark}
                  </dd>
                </div>
              </dl>

              <Link
                href={`/map?ward=${encodeURIComponent(matchedComplaint.wardId)}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "w-full justify-between"
                )}
              >
                <span>Open Ward in Live Civic Map</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            {/* SLA Information */}
            <Card className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-navy)]">
                <ShieldCheck
                  className="h-4 w-4 text-[var(--color-primary)]"
                  aria-hidden="true"
                />
                <h3>SLA &amp; Department Routing</h3>
              </div>
              <dl className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] pb-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Division</span>
                  </dt>
                  <dd className="text-right font-medium text-[var(--color-navy)]">
                    {matchedComplaint.assignedDepartment}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] pb-2.5">
                  <dt className="text-[var(--color-text-secondary)]">Target SLA</dt>
                  <dd className="font-semibold text-[var(--color-primary)] tabular-nums">
                    {matchedComplaint.slaHours} hours
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--color-text-secondary)]">SLA Target Date</dt>
                  <dd className="font-medium text-[var(--color-navy)] tabular-nums">
                    {formatCivicDateTime(matchedComplaint.slaTargetDate)}
                  </dd>
                </div>
              </dl>
              <div
                className={cn(
                  "rounded-[var(--radius-md)] border p-3",
                  matchedComplaint.status === "resolved"
                    ? "border-[var(--color-success-border)] bg-[var(--color-success-bg)]"
                    : slaOverdue
                      ? "border-[var(--color-danger-border)] bg-[var(--color-danger-bg)]"
                      : "border-[var(--color-primary-border)] bg-[var(--color-primary-soft)]"
                )}
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--color-text-secondary)]">
                  SLA status
                </p>
                <p
                  className={cn(
                    "mt-1 text-base font-semibold tabular-nums",
                    matchedComplaint.status === "resolved"
                      ? "text-[var(--color-success)]"
                      : slaOverdue
                        ? "text-[var(--color-danger)]"
                        : "text-[var(--color-primary)]"
                  )}
                >
                  {currentTime === null
                    ? "Calculating remaining time..."
                    : matchedComplaint.status === "resolved"
                      ? slaResolvedOnTime
                        ? "Resolved within SLA"
                        : `Resolved ${formatSlaDuration(
                            Date.parse(matchedComplaint.updatedAt) -
                              slaTargetTimestamp
                          )} after target`
                      : slaOverdue
                        ? `Overdue by ${formatSlaDuration(slaRemaining ?? 0)}`
                        : `${formatSlaDuration(slaRemaining ?? 0)} remaining`}
                </p>
                {matchedComplaint.status !== "resolved" ? (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex justify-between gap-2 text-[11px] text-[var(--color-text-secondary)]">
                      <span>SLA window elapsed</span>
                      <span className="tabular-nums">{slaElapsedPercent}%</span>
                    </div>
                    <Progress
                      value={slaElapsedPercent}
                      aria-label={`SLA time elapsed: ${slaElapsedPercent}%`}
                    />
                  </div>
                ) : null}
              </div>
            </Card>

            {/* Evidence Preview */}
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-navy)]">
                <Camera className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <h3>Evidence Preview</h3>
              </div>
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-main)] p-4 text-center space-y-2">
                <p className="text-xs font-medium text-[var(--color-navy)]">
                  {matchedComplaint.evidenceSummary}
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                  Verified citizen &amp; field-inspector media thumbnails will load
                  from Cloudinary in Phase 2.
                </p>
              </div>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
