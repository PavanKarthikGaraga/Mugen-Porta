import pool from './db';
import { CREATE_SAMAM_TASKS, CREATE_SAMAM_TASK_SUBMISSIONS } from './samamTaskRules.mjs';

// Module-level flag: migrations only run once per process lifetime
let _done = false;

async function addColumnIfMissing(table: string, column: string, definition: string) {
    try {
        await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch (e: any) {
        if (e.code !== 'ER_DUP_FIELDNAME') throw e; // already exists → fine
    }
}

export async function ensureActivitySchema() {
    if (_done) return;

    // New columns on activity_catalogue needed for approval workflow
    await addColumnIfMissing('activity_catalogue', 'approval_status', "VARCHAR(20) NOT NULL DEFAULT 'active'");
    await addColumnIfMissing('activity_catalogue', 'submitted_by', 'VARCHAR(100) DEFAULT NULL');
    await addColumnIfMissing('activity_catalogue', 'rejection_note', 'TEXT DEFAULT NULL');

    // The SAMAM level activities used to carry. Levels now belong to SAMAM
    // Tasks, so nothing writes this any more; it is kept for the public feeds
    // and for scripts/samam-restart.mjs, which moves levelled activities over.
    await addColumnIfMissing('activity_catalogue', 'samam_level', 'VARCHAR(20) DEFAULT NULL');

    // Scheduling + venue, shown to students in the catalogue and My Activities.
    await addColumnIfMissing('activity_catalogue', 'activity_date', 'DATE DEFAULT NULL');
    await addColumnIfMissing('activity_catalogue', 'start_time', 'TIME DEFAULT NULL');
    await addColumnIfMissing('activity_catalogue', 'end_time', 'TIME DEFAULT NULL');
    await addColumnIfMissing('activity_catalogue', 'venue', 'VARCHAR(255) DEFAULT NULL');
    await addColumnIfMissing('activity_catalogue', 'poster_url', 'VARCHAR(500) DEFAULT NULL');

    // Registration gate. Defaults to open so existing activities keep their
    // current behaviour; when closed, the activity disappears from the
    // student catalogue and enrolment is refused server-side.
    await addColumnIfMissing('activity_catalogue', 'registration_open', 'TINYINT(1) NOT NULL DEFAULT 1');
    
    // Visibility setting for who can see the activity in the catalogue
    await addColumnIfMissing('activity_catalogue', 'visibility', "VARCHAR(50) NOT NULL DEFAULT 'club_members_only'");

    // Table for admin → club → activity mappings
    // club_id is VARCHAR because clubs.id is a manually assigned code (not auto-increment INT)
    await pool.query(`
        CREATE TABLE IF NOT EXISTS club_activity_mappings (
            id          INT AUTO_INCREMENT PRIMARY KEY,
            club_id     VARCHAR(100) NOT NULL,
            activity_code VARCHAR(50) NOT NULL,
            created_by  VARCHAR(100) DEFAULT NULL,
            created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_club_activity (club_id, activity_code)
        )
    `);

    // Fix existing tables that were created with INT club_id
    try {
        await pool.query(`ALTER TABLE club_activity_mappings MODIFY COLUMN club_id VARCHAR(100) NOT NULL`);
    } catch (e: any) {
        // Ignore if already correct type or table doesn't exist
    }

    // Ensure academic year supports 5th and 6th years
    try {
        await pool.query(`ALTER TABLE students MODIFY COLUMN year ENUM('1st', '2nd', '3rd', '4th', '5th', '6th') NOT NULL`);
    } catch (e: any) {}
    try {
        await pool.query(`ALTER TABLE leads MODIFY COLUMN year ENUM('1st', '2nd', '3rd', '4th', '5th', '6th') NOT NULL`);
    } catch (e: any) {}

    // Ensure username supports 10-11 digit IDs
    try {
        await pool.query(`ALTER TABLE users MODIFY COLUMN username VARCHAR(20) NOT NULL`);
    } catch (e: any) {}
    try {
        await pool.query(`ALTER TABLE students MODIFY COLUMN username VARCHAR(20) NOT NULL`);
    } catch (e: any) {}

    bustTableColumnCache('activity_catalogue');
    _done = true;
}

/**
 * SELECT expression for an activity's level. Read-only feeds use this so they
 * keep working on a database where the column couldn't be added yet.
 */
export async function activityLevelColumn(alias = ''): Promise<string> {
    try {
        await ensureActivitySchema();
    } catch (e) {
        console.error('Activity schema migration failed (continuing):', e);
    }
    const columns = await getTableColumns('activity_catalogue');
    return columns.has('samam_level') ? `${alias ? `${alias}.` : ''}samam_level` : 'NULL AS samam_level';
}

let _samamTasksDone = false;

/** SAMAM Tasks and their submissions. Only creates empty tables; moves no data. */
export async function ensureSamamTaskTables() {
    if (_samamTasksDone) return;
    await pool.query(CREATE_SAMAM_TASKS);
    await pool.query(CREATE_SAMAM_TASK_SUBMISSIONS);
    _samamTasksDone = true;
}

let _notificationsDone = false;

/**
 * The `notifications` table was never created by any migration -- every
 * route that reads/writes it (admin send, student list, mark-as-read)
 * assumed it already existed. Sending a notification threw ER_NO_SUCH_TABLE
 * (500); the student GET route happened to catch that specific error and
 * fell back to an empty list, which is what made it look like notifications
 * were silently vanishing/never marking as read, rather than surfacing the
 * real "table doesn't exist" cause.
 */
export async function ensureNotificationsTable() {
    if (_notificationsDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS notifications (
            id         BIGINT AUTO_INCREMENT PRIMARY KEY,
            username   VARCHAR(10) NOT NULL,
            type       VARCHAR(20) NOT NULL DEFAULT 'system',
            title      VARCHAR(200) NOT NULL,
            message    TEXT NOT NULL,
            is_read    TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_username (username)
        )
    `);
    _notificationsDone = true;
}

let _activityReportsDone = false;

/**
 * One draft/generated row per activity a lead has started a KL SAC activity
 * report for. The PDF itself is generated client-side (jsPDF, matching the
 * existing badge/certificate export pattern in credentialExport.ts) and
 * never stored server-side -- this table only holds the form data and
 * uploaded image URLs (poster, permission letter, gallery, attendance
 * sheets) needed to regenerate it.
 */
export async function ensureActivityReportsTable() {
    if (_activityReportsDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS activity_reports (
            id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
            activity_code         VARCHAR(50) NOT NULL,
            club_id               VARCHAR(20) NOT NULL,
            submitted_by          VARCHAR(10) NOT NULL,
            hod_name              VARCHAR(200) DEFAULT NULL,
            hod_designation       VARCHAR(200) DEFAULT NULL,
            faculty_name          VARCHAR(200) DEFAULT NULL,
            faculty_id            VARCHAR(50) DEFAULT NULL,
            student_lead_name     VARCHAR(200) DEFAULT NULL,
            student_lead_id       VARCHAR(50) DEFAULT NULL,
            academic_year         VARCHAR(20) DEFAULT NULL,
            time_slot             VARCHAR(100) DEFAULT NULL,
            venue                 VARCHAR(255) DEFAULT NULL,
            students_participated INT DEFAULT NULL,
            poster_url            VARCHAR(500) DEFAULT NULL,
            permission_letter_url VARCHAR(500) DEFAULT NULL,
            overview              TEXT,
            objectives            TEXT,
            proceedings           TEXT,
            key_highlights        TEXT,
            learning_outcomes     TEXT,
            conclusion            TEXT,
            gallery               JSON,
            attendance_sheets     JSON,
            status                VARCHAR(20) NOT NULL DEFAULT 'draft',
            generated_at          TIMESTAMP NULL DEFAULT NULL,
            created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_activity_report (activity_code)
        )
    `);

    try {
        await pool.query(`ALTER TABLE activity_reports ADD COLUMN hod_name VARCHAR(200) DEFAULT NULL, ADD COLUMN hod_designation VARCHAR(200) DEFAULT NULL;`);
    } catch (e: any) {
        if (e.code !== 'ER_DUP_FIELDNAME') console.error('Failed to add hod columns to activity_reports:', e);
    }
    
    await addColumnIfMissing('activity_reports', 'report_pdf_url', 'VARCHAR(500) DEFAULT NULL');

    _activityReportsDone = true;
}

let _iqacDone = false;

export async function ensureIqacTables() {
    if (_iqacDone) return;

    await pool.query(`
        CREATE TABLE IF NOT EXISTS iqac_activities (
            id            BIGINT AUTO_INCREMENT PRIMARY KEY,
            activity_code VARCHAR(50) NOT NULL UNIQUE,
            title         VARCHAR(200) NOT NULL,
            activity_date DATE NOT NULL,
            start_time    TIME NOT NULL,
            end_time      TIME NOT NULL,
            venue         VARCHAR(255) NOT NULL,
            created_by    VARCHAR(100) NOT NULL,
            created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS iqac_activity_reports (
            id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
            activity_code         VARCHAR(50) NOT NULL UNIQUE,
            submitted_by          VARCHAR(10) NOT NULL,
            organizing_entity     VARCHAR(200) DEFAULT 'SAC (Student Activity Center)',
            director_name         VARCHAR(200) DEFAULT 'Er. P Sai Vijay',
            director_title        VARCHAR(200) DEFAULT 'Director-SAC',
            faculty_name          VARCHAR(200) DEFAULT '',
            faculty_id            VARCHAR(50) DEFAULT NULL,
            faculty_title         VARCHAR(200) DEFAULT 'Faculty Mentor',
            student_lead_name     VARCHAR(200) DEFAULT NULL,
            academic_year         VARCHAR(20) DEFAULT NULL,
            time_slot             VARCHAR(100) DEFAULT NULL,
            venue                 VARCHAR(255) DEFAULT NULL,
            students_participated INT DEFAULT NULL,
            poster_url            VARCHAR(500) DEFAULT NULL,
            permission_letter_url VARCHAR(500) DEFAULT NULL,
            overview              TEXT,
            objectives            TEXT,
            proceedings           TEXT,
            key_highlights        TEXT,
            learning_outcomes     TEXT,
            conclusion            TEXT,
            gallery               JSON,
            attendance_sheets     JSON,
            status                VARCHAR(20) NOT NULL DEFAULT 'draft',
            generated_at          TIMESTAMP NULL DEFAULT NULL,
            created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
    `);

    await addColumnIfMissing('iqac_activity_reports', 'report_pdf_url', 'VARCHAR(500) DEFAULT NULL');

    _iqacDone = true;
}

let _roadmapCacheDone = false;

/**
 * career_roadmap_cache stores each student's generated roadmap plus how many
 * times they've generated one. Students get exactly 1 generation by default;
 * generation_count tracks usage and extra_allowed is how many additional
 * generations an admin has granted via the CR Access page (see
 * /dashboard/admin/dev/cr-access) -- allowed total = 1 + extra_allowed.
 */
export async function ensureCareerRoadmapCacheTable() {
    if (_roadmapCacheDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS career_roadmap_cache (
            id               INT AUTO_INCREMENT PRIMARY KEY,
            username         VARCHAR(100) NOT NULL UNIQUE,
            roadmap_result   LONGTEXT     NOT NULL,
            generation_count INT          NOT NULL DEFAULT 0,
            extra_allowed    INT          NOT NULL DEFAULT 0,
            generated_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            generation_time_ms INT        DEFAULT NULL
        )
    `);
    // Installs that predate the usage-limit feature already have this table
    // without these columns.
    await addColumnIfMissing('career_roadmap_cache', 'generation_count', 'INT NOT NULL DEFAULT 0');
    await addColumnIfMissing('career_roadmap_cache', 'extra_allowed', 'INT NOT NULL DEFAULT 0');
    await addColumnIfMissing('career_roadmap_cache', 'generation_time_ms', 'INT DEFAULT NULL');
    _roadmapCacheDone = true;
}

let _clubsSchemaDone = false;
export async function ensureClubsSchema() {
    if (_clubsSchemaDone) return;
    await addColumnIfMissing('clubs', 'registration_open', 'TINYINT(1) NOT NULL DEFAULT 1');
    _clubsSchemaDone = true;
}


let _assignmentSubmissionStatusDone = false;

/**
 * activity_assignment_submissions (per-task file uploads on the student
 * Tasks tab) originally had no review workflow at all -- a lead/admin had no
 * way to approve or reject a task submission. These columns add that,
 * mirroring the status/reason shape already used by internal_submissions.
 */
export async function ensureAssignmentSubmissionStatusColumns() {
    if (_assignmentSubmissionStatusDone) return;
    await addColumnIfMissing('activity_assignment_submissions', 'status', "VARCHAR(20) NOT NULL DEFAULT 'pending'");
    await addColumnIfMissing('activity_assignment_submissions', 'reason', 'TEXT DEFAULT NULL');
    await addColumnIfMissing('activity_assignment_submissions', 'reviewed_by', 'VARCHAR(10) DEFAULT NULL');
    await addColumnIfMissing('activity_assignment_submissions', 'reviewed_at', 'TIMESTAMP NULL DEFAULT NULL');
    _assignmentSubmissionStatusDone = true;
}

/**
 * The set of columns that actually exist on a table, read from
 * INFORMATION_SCHEMA.
 *
 * Activity editing has broken twice now because the form submitted a field
 * whose column was missing in production (journey_level, then the new
 * schedule columns), and mysql2 fails the whole UPDATE on the first unknown
 * column. Callers use this to drop unknown fields instead of 500ing, so a
 * schema that's behind the code degrades to "that one field didn't save"
 * rather than "nothing saves at all".
 *
 * Cached per process, with an explicit bust so a caller can re-read after
 * running a migration.
 */
const _columnCache = new Map<string, Set<string>>();

export async function getTableColumns(table: string): Promise<Set<string>> {
    const cached = _columnCache.get(table);
    if (cached) return cached;
    try {
        const [rows]: any = await pool.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
            [table]
        );
        const set = new Set<string>((rows as any[]).map((r: any) => r.COLUMN_NAME));
        _columnCache.set(table, set);
        return set;
    } catch {
        // If introspection itself fails, return an empty set and let callers
        // treat that as "unknown — don't filter", rather than blocking writes.
        return new Set<string>();
    }
}

export function bustTableColumnCache(table: string) {
    _columnCache.delete(table);
}

let _aiUsageLogDone = false;

/**
 * One row per successful AI call, so token spend is attributable per
 * student and per feature (see the AI Logs admin page at
 * /dashboard/admin/dev/ai-logs). "feature" values: 'career_roadmap',
 * 'role_matches', 'role_fit' -- the first two Career Dashboard panels plus
 * the separate Career Roadmap questionnaire -- and 'monthly_sheet', the
 * admin Consolidated Monthly Sheet.
 */
export async function ensureAiUsageLogTable() {
    if (_aiUsageLogDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS ai_usage_log (
            id                BIGINT AUTO_INCREMENT PRIMARY KEY,
            username          VARCHAR(10)  NOT NULL,
            feature           VARCHAR(30)  NOT NULL,
            provider          VARCHAR(20)  NOT NULL,
            model             VARCHAR(80)  DEFAULT NULL,
            prompt_tokens     INT          NOT NULL DEFAULT 0,
            completion_tokens INT          NOT NULL DEFAULT 0,
            total_tokens      INT          NOT NULL DEFAULT 0,
            created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_username (username),
            INDEX idx_feature (feature)
        )
    `);
    _aiUsageLogDone = true;
}

/** Non-fatal: a logging failure should never break the student-facing AI call it's logging. */
export async function logAiUsage(entry: {
    username: string;
    feature: 'career_roadmap' | 'role_matches' | 'role_fit' | 'monthly_sheet';
    provider: string;
    model: string | null;
    usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
}) {
    try {
        await ensureAiUsageLogTable();
        await pool.execute(
            `INSERT INTO ai_usage_log (username, feature, provider, model, prompt_tokens, completion_tokens, total_tokens)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                entry.username,
                entry.feature,
                entry.provider,
                entry.model,
                entry.usage?.promptTokens || 0,
                entry.usage?.completionTokens || 0,
                entry.usage?.totalTokens || 0,
            ]
        );
    } catch (err) {
        console.error('AI usage log insert failed (non-fatal):', err);
    }
}

let _monthlySheetAnalysisDone = false;

/**
 * Saved AI analysis of activity reports for the Consolidated Monthly Sheet, so
 * each report is analysed once. report_hash is a fingerprint of the report
 * text: when the report is edited it no longer matches and is analysed again.
 * domain is only set for central activities, which have no domain of their own.
 */
export async function ensureMonthlySheetAnalysisTable() {
    if (_monthlySheetAnalysisDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS monthly_sheet_analysis (
            source        VARCHAR(10) NOT NULL,
            activity_code VARCHAR(50) NOT NULL,
            domain        VARCHAR(10) DEFAULT NULL,
            gist          TEXT        NOT NULL,
            report_hash   CHAR(64)    NOT NULL,
            updated_at    TIMESTAMP   DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (source, activity_code)
        )
    `);
    _monthlySheetAnalysisDone = true;
}

let _userLogsDone = false;

export async function ensureUserLogsTable() {
    if (_userLogsDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS user_logs (
            id         BIGINT AUTO_INCREMENT PRIMARY KEY,
            username   VARCHAR(50)  NOT NULL,
            role       VARCHAR(20)  NOT NULL,
            action     VARCHAR(200) NOT NULL,
            method     VARCHAR(10)  NOT NULL,
            url        VARCHAR(500) NOT NULL,
            details    JSON         DEFAULT NULL,
            created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_username (username),
            INDEX idx_role (role)
        )
    `);
    _userLogsDone = true;
}

let _clubGroupMappingsDone = false;

export async function ensureClubGroupMappingsTable() {
    if (_clubGroupMappingsDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS club_group_mappings (
            id INT AUTO_INCREMENT PRIMARY KEY,
            group_type VARCHAR(50) NOT NULL,
            group_name VARCHAR(100) NOT NULL,
            club_id VARCHAR(50) NOT NULL,
            UNIQUE KEY uq_group_club (group_type, group_name, club_id)
        )
    `);
    _clubGroupMappingsDone = true;
}

let _clubChoicesDone = false;

/**
 * One row per student per semester: whether they stayed in their club or
 * changed it (see src/lib/clubChoice.ts). The old club, domain and pathway are
 * kept so a change can be traced and undone. Only creates an empty table.
 */
export async function ensureClubChoicesTable() {
    if (_clubChoicesDone) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS club_choices (
            id          BIGINT AUTO_INCREMENT PRIMARY KEY,
            username    VARCHAR(20)  NOT NULL,
            semester    VARCHAR(50)  NOT NULL,
            choice      VARCHAR(10)  NOT NULL,
            old_club_id VARCHAR(20)  DEFAULT NULL,
            new_club_id VARCHAR(20)  NOT NULL,
            old_domain  VARCHAR(50)  DEFAULT NULL,
            new_domain  VARCHAR(50)  DEFAULT NULL,
            old_pathway VARCHAR(255) DEFAULT NULL,
            new_pathway VARCHAR(255) DEFAULT NULL,
            decided_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_club_choice (username, semester)
        )
    `);
    _clubChoicesDone = true;
}
