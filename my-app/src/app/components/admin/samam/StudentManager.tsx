"use client";
import { FiSearch, FiChevronLeft, FiChevronRight, FiX, FiDownload } from "react-icons/fi";
import { MultiSelectFilter, type MultiSelectOption } from "@/components/ui/multi-select-filter";
import { BRAND, LEVEL_COLORS, DOMAIN_COLORS } from "./SharedUI";

export interface SamamClubOption {
  id: string;
  name: string;
  domain: string;
}

interface StudentManagerProps {
  students: any[];
  studentsTotal: number;
  studentsPage: number;
  studentsLoading: boolean;
  search: string;
  setSearch: (v: string) => void;
  filterLevel: string;
  setFilterLevel: (v: string) => void;
  filterYear: string;
  setFilterYear: (v: string) => void;
  filterDomains: string[];
  onDomainsChange: (domains: string[]) => void;
  filterClubIds: string[];
  onClubIdsChange: (clubIds: string[]) => void;
  availableDomains: string[];
  availableClubs: SamamClubOption[];
  onLevelChange: (level: string) => void;
  onYearChange: (year: string) => void;
  onClearFilters: () => void;
  fetchStudents: (page?: number) => void;
  onExportExcel: () => void;
  exporting: boolean;
  selectedStudent: any;
  setSelectedStudent: (s: any) => void;
  studentDetail: any;
  setStudentDetail: (d: any) => void;
  detailLoading: boolean;
  openStudent: (s: any) => void;
  role?: string;
}

const DOMAIN_ORDER = ["TEC", "LCH", "ESO", "IIE", "HWB", "MHS. CLUBS", "DEPT. CLUBS"];

export default function StudentManager({
  students,
  studentsTotal,
  studentsPage,
  studentsLoading,
  search,
  setSearch,
  filterLevel,
  filterYear,
  filterDomains,
  onDomainsChange,
  filterClubIds,
  onClubIdsChange,
  availableDomains,
  availableClubs,
  onLevelChange,
  onYearChange,
  onClearFilters,
  fetchStudents,
  onExportExcel,
  exporting,
  selectedStudent,
  setSelectedStudent,
  studentDetail,
  setStudentDetail,
  detailLoading,
  openStudent,
  role = "admin",
}: StudentManagerProps) {
  const orderedDomains = [...availableDomains].sort((a, b) => {
    const ia = DOMAIN_ORDER.indexOf(a);
    const ib = DOMAIN_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const domainOptions: MultiSelectOption[] = orderedDomains.map((d) => ({
    value: d,
    label: d,
  }));

  const scopedClubs =
    filterDomains.length > 0
      ? availableClubs.filter((c) => filterDomains.includes(c.domain))
      : availableClubs;

  const clubOptions: MultiSelectOption[] = scopedClubs.map((c) => ({
    value: c.id,
    label: c.name,
    meta: c.domain,
  }));

  const hasActiveFilters = Boolean(
    search ||
      filterLevel ||
      filterYear ||
      filterDomains.length > 0 ||
      filterClubIds.length > 0
  );

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-52">
          <FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchStudents(1)}
            placeholder="Search by name or ID..."
            className="w-full h-9 pl-9 pr-3 text-[13px] border border-gray-200 rounded-md focus:outline-none focus:border-gray-400 transition-colors shadow-sm"
          />
        </div>

        <MultiSelectFilter
          label="Domains"
          placeholder="All Domains"
          pluralLabel="domains"
          options={domainOptions}
          selected={filterDomains}
          onChange={onDomainsChange}
          triggerClassName="min-w-36 max-w-52"
          emptyText="No domains available"
        />

        <MultiSelectFilter
          label="Clubs"
          placeholder="All Clubs"
          pluralLabel="clubs"
          options={clubOptions}
          selected={filterClubIds}
          onChange={onClubIdsChange}
          searchable
          triggerClassName="min-w-40 max-w-60"
          popoverClassName="w-80"
          emptyText={
            filterDomains.length > 0
              ? "No clubs in selected domain(s)"
              : "No clubs available"
          }
        />

        <select
          aria-label="Filter by level"
          value={filterLevel}
          onChange={(e) => onLevelChange(e.target.value)}
          className="h-9 px-3 text-[13px] border border-gray-200 rounded-md bg-white text-gray-700 focus:outline-none focus:border-gray-400 shadow-sm"
        >
          <option value="">All Levels</option>
          {["Explorer", "Foundation", "Practitioner", "Leader"].map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by year"
          value={filterYear}
          onChange={(e) => onYearChange(e.target.value)}
          className="h-9 px-3 text-[13px] border border-gray-200 rounded-md bg-white text-gray-700 focus:outline-none focus:border-gray-400 shadow-sm"
        >
          <option value="">All Years</option>
          {["1st", "2nd", "3rd", "4th", "5th", "6th"].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fetchStudents(1)}
          className="h-9 px-4 text-[13px] font-medium rounded-md text-white shadow-sm transition-opacity hover:opacity-90"
          style={{ backgroundColor: BRAND }}
        >
          Search
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="h-9 px-4 text-[13px] font-medium text-gray-600 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex gap-5">
        {/* Student table */}
        <div
          className={`bg-white rounded-md border border-gray-200 flex-1 flex flex-col min-w-0 ${
            selectedStudent ? "hidden lg:flex" : ""
          }`}
        >
          <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] font-medium text-gray-500">
              {studentsTotal.toLocaleString()} students found
            </p>
            <button
              type="button"
              onClick={onExportExcel}
              disabled={exporting || studentsTotal === 0}
              className="h-8 px-3.5 text-[12px] font-medium border border-gray-200 rounded-md text-gray-700 bg-white hover:bg-gray-50 flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FiDownload size={13} />
              <span>
                {exporting
                  ? "Exporting…"
                  : `Export XLSX (${studentsTotal.toLocaleString()})`}
              </span>
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            {studentsLoading ? (
              <div className="p-5 space-y-4">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="h-6 bg-gray-100 rounded-sm animate-pulse" />
                ))}
              </div>
            ) : students.length === 0 ? (
              <p className="text-center text-[13px] text-gray-400 py-16">
                No students found
              </p>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="border-b border-gray-100 bg-gray-50/50">
                  <tr>
                    {[
                      "Student",
                      "Domain",
                      "Club",
                      "Branch",
                      "Year",
                      "Level",
                      "Points",
                      "Recognitions",
                      "Last Active",
                    ].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-left font-semibold text-gray-600 whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {students.map((s: any) => {
                    const domain = s.selectedDomain || s.clubDomain || "";
                    const domainColor = DOMAIN_COLORS[domain] || "#4b5563";
                    return (
                      <tr
                        key={s.username}
                        className={`cursor-pointer transition-colors ${
                          selectedStudent?.username === s.username
                            ? "bg-gray-50"
                            : "hover:bg-gray-50/80"
                        }`}
                        onClick={() => openStudent(s)}
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{s.name}</div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {s.username}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {domain ? (
                            <span
                              className="px-2 py-0.5 rounded text-[11px] font-medium border"
                              style={{
                                backgroundColor: `${domainColor}12`,
                                color: domainColor,
                                borderColor: `${domainColor}35`,
                              }}
                            >
                              {domain}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-600 max-w-44 truncate" title={s.clubName || ""}>
                          {s.clubName || "—"}
                        </td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                          {s.branch}
                        </td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                          {s.year}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className="px-2 py-0.5 rounded text-[11px] font-medium border"
                            style={{
                              backgroundColor: `${LEVEL_COLORS[s.level] || "#6B7280"}10`,
                              color: LEVEL_COLORS[s.level] || "#6B7280",
                              borderColor: `${LEVEL_COLORS[s.level] || "#6B7280"}30`,
                            }}
                          >
                            {s.level}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">
                          {Number(s.total_points).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                          {s.badge_count}
                        </td>
                        <td className="px-4 py-3 text-gray-500 text-[12px] whitespace-nowrap">
                          {s.last_activity
                            ? new Date(s.last_activity).toLocaleDateString()
                            : "Never"}
                        </td>
                        <td className="px-4 py-3">
                          <FiChevronRight size={14} className="text-gray-400" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {/* Pagination */}
          {studentsTotal > 20 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/50">
              <button
                type="button"
                disabled={studentsPage === 1}
                onClick={() => fetchStudents(studentsPage - 1)}
                className="flex items-center gap-1.5 text-[13px] font-medium text-gray-600 hover:text-gray-900 disabled:opacity-40 transition-colors"
              >
                <FiChevronLeft size={14} /> Previous
              </button>
              <span className="text-[12px] text-gray-500 font-medium">
                Page {studentsPage} of {Math.ceil(studentsTotal / 20)}
              </span>
              <button
                type="button"
                disabled={studentsPage * 20 >= studentsTotal}
                onClick={() => fetchStudents(studentsPage + 1)}
                className="flex items-center gap-1.5 text-[13px] font-medium text-gray-600 hover:text-gray-900 disabled:opacity-40 transition-colors"
              >
                Next <FiChevronRight size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Student detail panel */}
        {selectedStudent && (
          <div className="w-full lg:w-[420px] bg-white rounded-md border border-gray-200 shadow-lg lg:shadow-none overflow-hidden flex-shrink-0 animate-in slide-in-from-right-4 duration-200">
            {/* Panel header */}
            <div className="p-5 border-b border-gray-100 flex items-start gap-4">
              <div
                className="w-10 h-10 rounded-md flex items-center justify-center font-semibold text-[15px] text-white flex-shrink-0"
                style={{ backgroundColor: BRAND }}
              >
                {selectedStudent.name?.charAt(0)}
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-[14px] font-semibold text-gray-900 truncate leading-tight">
                  {selectedStudent.name}
                </p>
                <p className="text-[12px] text-gray-500 mt-1">
                  {selectedStudent.username} • {selectedStudent.branch}
                </p>
              </div>
              <button aria-label="Close"
                type="button"
                onClick={() => {
                  setSelectedStudent(null);
                  setStudentDetail(null);
                }}
                className="text-gray-400 hover:text-gray-900 transition-colors mt-1"
              >
                <FiX size={16} />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-5 space-y-4">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-6 bg-gray-100 rounded-sm animate-pulse" />
                ))}
              </div>
            ) : studentDetail ? (
              <div className="overflow-y-auto max-h-[calc(100vh-280px)] custom-scrollbar">
                {/* Summary chips */}
                <div className="px-5 pt-5 grid grid-cols-2 gap-3">
                  {[
                    { label: "Level", value: studentDetail.profile?.level || "Explorer" },
                    {
                      label: "SAMAM Points",
                      value: studentDetail.profile?.totalPoints?.toLocaleString() || 0,
                    },
                    {
                      label: "Previous Points",
                      value: studentDetail.profile?.previousPoints?.toLocaleString() || 0,
                    },
                    {
                      label: "Recognitions",
                      value: studentDetail.profile?.badgeCount || 0,
                    },
                  ].map((chip) => (
                    <div key={chip.label} className="border border-gray-200 rounded-md p-3">
                      <p className="text-[14px] font-semibold text-gray-900">
                        {chip.value}
                      </p>
                      <p className="text-[11px] font-medium text-gray-500 mt-1">
                        {chip.label}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Domain breakdown */}
                {studentDetail.domainBreakdown &&
                  Object.keys(studentDetail.domainBreakdown).length > 0 && (
                    <div className="px-5 pt-6">
                      <p className="text-[12px] font-semibold text-gray-900 mb-3 uppercase tracking-wider">
                        Points Distribution
                      </p>
                      <div className="space-y-3">
                        {Object.entries(studentDetail.domainBreakdown).map(
                          ([d, pts]: any) => (
                            <div key={d} className="flex items-center gap-3 text-[12px]">
                              <span className="font-medium w-8 text-gray-600">{d}</span>
                              <div className="flex-1 h-1.5 bg-gray-100 rounded-sm overflow-hidden">
                                <div
                                  className="h-full rounded-sm transition-all duration-500"
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      (pts / Math.max(1, studentDetail.profile.totalPoints)) * 100
                                    )}%`,
                                    backgroundColor: DOMAIN_COLORS[d] || "#4b5563",
                                  }}
                                />
                              </div>
                              <span className="font-medium text-gray-900 w-12 text-right">
                                {pts}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                {/* SDC History */}
                <div className="px-5 pt-6">
                  <p className="text-[12px] font-semibold text-gray-900 mb-3 uppercase tracking-wider">
                    Recent Activity
                  </p>
                  {studentDetail.sdcHistory?.length > 0 ? (
                    <div className="space-y-3">
                      {studentDetail.sdcHistory.slice(0, 5).map((t: any) => (
                        <div key={t.id} className="flex items-start gap-3">
                          <div
                            className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0"
                            style={{
                              backgroundColor: DOMAIN_COLORS[t.domain] || "#4b5563",
                            }}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-medium text-gray-900 leading-tight">
                              {t.activity_title || t.description}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {t.granted_at
                                ? new Date(t.granted_at).toLocaleDateString()
                                : ""}
                            </p>
                          </div>
                          <span className="text-[12px] font-semibold text-gray-900">
                            +{t.points}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-gray-500 italic">
                      No activity recorded
                    </p>
                  )}
                </div>

                {/* Badges */}
                <div className="px-5 pt-6 pb-6 border-b border-gray-100">
                  <p className="text-[12px] font-semibold text-gray-900 mb-3 uppercase tracking-wider">
                    Recognitions
                  </p>
                  {studentDetail.badges?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {studentDetail.badges.map((b: any) => (
                        <div
                          key={b.id}
                          className="flex items-center gap-2 px-2.5 py-1 rounded border border-gray-200 text-[11px] font-medium text-gray-700"
                        >
                          {b.name}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-gray-500 italic">
                      No recognitions yet
                    </p>
                  )}
                </div>

                {/* Quick award buttons — deep-link to the single-student award page, pre-loaded */}
                <div className="p-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = `/dashboard/${role}/samam/award?student=${encodeURIComponent(
                        selectedStudent.username
                      )}&tab=points`;
                    }}
                    className="flex-1 text-[12px] font-medium py-2 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5"
                  >
                    Allocate Points
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = `/dashboard/${role}/samam/award?student=${encodeURIComponent(
                        selectedStudent.username
                      )}&tab=badge`;
                    }}
                    className="flex-1 text-[12px] font-medium py-2 rounded-md text-white transition-colors hover:opacity-90 flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: BRAND }}
                  >
                    Grant Recognition
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
