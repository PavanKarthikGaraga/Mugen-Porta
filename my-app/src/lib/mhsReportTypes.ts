/** Shape of GET /api/dashboard/admin/dev/mhs-report, shared by the page and the PDF builder. */

export type MhsActivityStatus =
    | 'completed'        // attendance locked by the lead
    | 'upcoming'         // approved, date today or later
    | 'awaiting'         // approved, date passed, attendance not locked yet
    | 'unscheduled'      // approved, no date set
    | 'pending_approval';

export type MhsClubStatus = 'active' | 'listing_only' | 'inactive';

export interface MhsLead {
    username: string;
    name: string;
    year: string | null;
    branch: string | null;
    email: string | null;
    phone: string | null;
    /** true when this club is the lead's parent club, false when it is an additional (child) club */
    primary: boolean;
}

export interface MhsActivity {
    code: string;
    title: string;
    category: string | null;
    date: string | null; // YYYY-MM-DD
    status: MhsActivityStatus;
    registered: number;
    present: number;
    reportGenerated: boolean;
}

export interface MhsClubCounts {
    listed: number;          // approved activities (includes completed)
    completed: number;
    upcoming: number;
    awaiting: number;
    unscheduled: number;
    pendingApproval: number;
    reportsGenerated: number;
    participations: number;  // students marked present across completed activities
}

export interface MhsClub extends MhsClubCounts {
    id: string;
    name: string;
    department: string;
    memberLimit: number;
    registrationOpen: boolean;
    students: number;
    studentsByYear: Record<string, number>;
    leads: MhsLead[];
    status: MhsClubStatus;
    lastCompletedDate: string | null;
    activities: MhsActivity[];
}

export interface MhsDepartmentTotals extends MhsClubCounts {
    clubs: number;
    activeClubs: number;
    listingOnlyClubs: number;
    inactiveClubs: number;
    clubsWithLead: number;
    clubsWithoutLead: number;
    students: number;
    capacity: number;
    studentsByYear: Record<string, number>;
}

export interface MhsDepartment {
    name: string;
    totals: MhsDepartmentTotals;
    clubs: MhsClub[];
}

export interface MhsReport {
    generatedAt: string; // ISO timestamp
    today: string;       // YYYY-MM-DD, database date the statuses were computed against
    summary: MhsDepartmentTotals & { departments: number; leads: number };
    departments: MhsDepartment[];
}
