"use client";
import { Suspense, useState, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import StudentManager, { type SamamClubOption } from "./StudentManager";
import { exportRowsToXlsx } from "@/lib/excelExport";

interface FilterState {
  search: string;
  level: string;
  year: string;
  domains: string[];
  clubIds: string[];
}

function SamamStudentsInner({ role }: { role: string }) {
  const searchParams = useSearchParams();

  const [students, setStudents] = useState<any[]>([]);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [studentsPage, setStudentsPage] = useState(1);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [search, setSearch] = useState("");
  const [filterLevel, setFilterLevel] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const [filterDomains, setFilterDomains] = useState<string[]>([]);
  const [filterClubIds, setFilterClubIds] = useState<string[]>([]);
  const [availableDomains, setAvailableDomains] = useState<string[]>([]);
  const [availableClubs, setAvailableClubs] = useState<SamamClubOption[]>([]);

  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [studentDetail, setStudentDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const buildQueryParams = useCallback(
    (overrides?: Partial<FilterState>) => {
      const effective: FilterState = {
        search: overrides?.search ?? search,
        level: overrides?.level ?? filterLevel,
        year: overrides?.year ?? filterYear,
        domains: overrides?.domains ?? filterDomains,
        clubIds: overrides?.clubIds ?? filterClubIds,
      };
      const q = new URLSearchParams();
      if (effective.search) q.set("search", effective.search);
      if (effective.level) q.set("level", effective.level);
      if (effective.year) q.set("year", effective.year);
      if (effective.domains.length > 0) q.set("domain", effective.domains.join(","));
      if (effective.clubIds.length > 0) q.set("clubId", effective.clubIds.join(","));
      return q;
    },
    [search, filterLevel, filterYear, filterDomains, filterClubIds]
  );

  const fetchStudents = useCallback(
    async (page = 1, overrides?: Partial<FilterState>) => {
      setStudentsLoading(true);
      try {
        const q = buildQueryParams(overrides);
        q.set("page", String(page));
        q.set("limit", "20");
        const res = await fetch(`/api/dashboard/admin/samam/students?${q}`);
        if (res.ok) {
          const data = await res.json();
          setStudents(data.students || []);
          setStudentsTotal(data.total || 0);
          setStudentsPage(page);
          if (data.filterOptions) {
            setAvailableDomains(data.filterOptions.domains || []);
            setAvailableClubs(data.filterOptions.clubs || []);
          }
          return data.students || [];
        }
      } finally {
        setStudentsLoading(false);
      }
      return [];
    },
    [buildQueryParams]
  );

  const fetchStudentDetail = useCallback(async (username: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/dashboard/admin/samam/students/${username}`);
      if (res.ok) setStudentDetail(await res.json());
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openStudent = useCallback(
    async (s: any) => {
      setSelectedStudent(s);
      setStudentDetail(null);
      await fetchStudentDetail(s.username);
    },
    [fetchStudentDetail]
  );

  // Deep-link support: /dashboard/<role>/samam/students?username=X opens
  // that student's detail panel directly from the Overview leaderboard.
  useEffect(() => {
    const username = searchParams.get("username");
    if (username) {
      setSearch(username);
      fetchStudents(1, { search: username }).then((list) => {
        const match = list.find((s: any) => s.username === username);
        if (match) openStudent(match);
      });
    } else {
      fetchStudents(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDomainsChange = (nextDomains: string[]) => {
    const prunedClubIds =
      nextDomains.length > 0
        ? filterClubIds.filter((id) => {
            const club = availableClubs.find((c) => c.id === id);
            return club && nextDomains.includes(club.domain);
          })
        : filterClubIds;
    setFilterDomains(nextDomains);
    setFilterClubIds(prunedClubIds);
    fetchStudents(1, { domains: nextDomains, clubIds: prunedClubIds });
  };

  const handleClubIdsChange = (nextClubIds: string[]) => {
    setFilterClubIds(nextClubIds);
    fetchStudents(1, { clubIds: nextClubIds });
  };

  const handleLevelChange = (nextLevel: string) => {
    setFilterLevel(nextLevel);
    fetchStudents(1, { level: nextLevel });
  };

  const handleYearChange = (nextYear: string) => {
    setFilterYear(nextYear);
    fetchStudents(1, { year: nextYear });
  };

  const handleClearFilters = () => {
    setSearch("");
    setFilterLevel("");
    setFilterYear("");
    setFilterDomains([]);
    setFilterClubIds([]);
    fetchStudents(1, {
      search: "",
      level: "",
      year: "",
      domains: [],
      clubIds: [],
    });
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const q = buildQueryParams();
      q.set("all", "true");
      const res = await fetch(`/api/dashboard/admin/samam/students?${q}`);
      if (!res.ok) throw new Error("Failed to fetch students");
      const data = await res.json();
      const allStudents: any[] = data.students || [];
      if (allStudents.length === 0) {
        toast.error("No students to export");
        return;
      }

      await exportRowsToXlsx({
        sheetName: "SAMAM Students",
        fileName: `samam_students_${role}_${new Date().toISOString().split("T")[0]}.xlsx`,
        columns: [
          { header: "S.No", key: "sno", width: 8 },
          { header: "Username", key: "username", width: 16 },
          { header: "Name", key: "name", width: 26 },
          { header: "Email", key: "email", width: 30 },
          { header: "Phone", key: "phone", width: 14 },
          { header: "Campus", key: "campus", width: 20 },
          { header: "Branch", key: "branch", width: 14 },
          { header: "Year", key: "year", width: 8 },
          { header: "Domain", key: "domain", width: 14 },
          { header: "Club", key: "club", width: 26 },
          { header: "Residence Type", key: "residenceType", width: 16 },
          { header: "Level", key: "level", width: 14 },
          { header: "Total Points", key: "points", width: 14 },
          { header: "Recognitions", key: "badges", width: 14 },
          { header: "Last Active", key: "lastActive", width: 14 },
        ],
        rows: allStudents.map((s, idx) => ({
          sno: idx + 1,
          username: s.username,
          name: s.name,
          email: s.email || "N/A",
          phone: s.phoneNumber || "N/A",
          campus: s.campus || "N/A",
          branch: s.branch || "N/A",
          year: s.year || "N/A",
          domain: s.selectedDomain || s.clubDomain || "N/A",
          club: s.clubName || "Not Assigned",
          residenceType: s.residenceType || "N/A",
          level: s.level || "Explorer",
          points: Number(s.total_points || 0),
          badges: Number(s.badge_count || 0),
          lastActive: s.last_activity
            ? new Date(s.last_activity).toLocaleDateString()
            : "Never",
        })),
      });

      toast.success(`Exported ${allStudents.length} students to Excel`);
    } catch (err) {
      console.error("SAMAM students Excel export error:", err);
      toast.error("Failed to export Excel file");
    } finally {
      setExporting(false);
    }
  };

  return (
    <StudentManager
      students={students}
      studentsTotal={studentsTotal}
      studentsPage={studentsPage}
      studentsLoading={studentsLoading}
      search={search}
      setSearch={setSearch}
      filterLevel={filterLevel}
      setFilterLevel={setFilterLevel}
      filterYear={filterYear}
      setFilterYear={setFilterYear}
      filterDomains={filterDomains}
      onDomainsChange={handleDomainsChange}
      filterClubIds={filterClubIds}
      onClubIdsChange={handleClubIdsChange}
      availableDomains={availableDomains}
      availableClubs={availableClubs}
      onLevelChange={handleLevelChange}
      onYearChange={handleYearChange}
      onClearFilters={handleClearFilters}
      fetchStudents={(p = 1) => fetchStudents(p)}
      onExportExcel={handleExportExcel}
      exporting={exporting}
      selectedStudent={selectedStudent}
      setSelectedStudent={setSelectedStudent}
      studentDetail={studentDetail}
      setStudentDetail={setStudentDetail}
      detailLoading={detailLoading}
      openStudent={openStudent}
      role={role}
    />
  );
}

export default function SamamStudentsClient({ role }: { role: string }) {
  return (
    <Suspense fallback={null}>
      <SamamStudentsInner role={role} />
    </Suspense>
  );
}
