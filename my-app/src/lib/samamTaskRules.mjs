/**
 * The rules and tables behind SAMAM Tasks.
 *
 * Plain JavaScript on purpose: the app imports it, and so does
 * scripts/samam-restart.mjs, which runs with bare `node` on the server.
 */

/**
 * ── THE LEVEL LOCK ─────────────────────────────────────────────────────────
 * One entry per SAMAM level. To open a level for students, set `open: true`
 * and give it its points and limit. Nothing else needs changing.
 *
 *   open      students at this level can see and submit its tasks
 *   points    what one approved task is worth (null = not decided yet)
 *   maxTasks  how many tasks a club can have at this level (null = no limit)
 *
 * Limits are per club: 10 Explorer tasks x 50 = 500, where Foundation starts,
 * and 10 Foundation tasks x 75 = 750 more, which reaches Practitioner at 1250.
 */
export const SAMAM_TASK_LEVELS = {
    Explorer:     { open: true,  points: 50,   maxTasks: 10 },
    Foundation:   { open: true,  points: 75,   maxTasks: 10 },
    Practitioner: { open: false, points: null, maxTasks: null },
    Leader:       { open: false, points: null, maxTasks: null },
    Innovator:    { open: false, points: null, maxTasks: null },
    Fellow:       { open: false, points: null, maxTasks: null },
};

/** Ledger category for the points of one approved task. */
export const taskPointsCategory = (taskId) => `SAMAM Task: ${taskId}`;

/** approval_status of an activity that was moved to SAMAM Tasks. */
export const MOVED_TO_TASKS = 'moved_to_tasks';

/** samam_tasks.deleted_by when the migration was undone (not removed by a person). */
export const UNDONE_BY_MIGRATION = 'migration-undo';

/** Holds every points row from before the restart. Created by scripts/samam-restart.mjs. */
export const PREVIOUS_POINTS_TABLE = 'sdc_transactions_previous';

/**
 * Tasks belong to a club. opens_at / due_at are Indian time, as typed.
 * Removing a task only sets deleted_at: submissions and points stay.
 */
export const CREATE_SAMAM_TASKS = `
    CREATE TABLE IF NOT EXISTS samam_tasks (
        id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
        club_id              VARCHAR(20)  NOT NULL,
        level                VARCHAR(20)  NOT NULL,
        title                VARCHAR(200) NOT NULL,
        description          TEXT         DEFAULT NULL,
        opens_at             DATETIME     DEFAULT NULL,
        due_at               DATETIME     DEFAULT NULL,
        created_by           VARCHAR(100) DEFAULT NULL,
        created_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        deleted_at           DATETIME     DEFAULT NULL,
        deleted_by           VARCHAR(100) DEFAULT NULL,
        source_activity_code VARCHAR(50)  DEFAULT NULL,
        source_assignment_id VARCHAR(50)  DEFAULT NULL,
        UNIQUE KEY uq_task_source (club_id, source_activity_code, source_assignment_id),
        INDEX idx_task_club_level (club_id, level),
        INDEX idx_task_source (source_activity_code)
    )
`;

export const CREATE_SAMAM_TASK_SUBMISSIONS = `
    CREATE TABLE IF NOT EXISTS samam_task_submissions (
        id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
        task_id              BIGINT       NOT NULL,
        username             VARCHAR(20)  NOT NULL,
        file_url             VARCHAR(500) NOT NULL,
        file_name            VARCHAR(255) DEFAULT NULL,
        status               VARCHAR(20)  NOT NULL DEFAULT 'pending',
        reason               TEXT         DEFAULT NULL,
        points_awarded       INT          DEFAULT NULL,
        reviewed_by          VARCHAR(20)  DEFAULT NULL,
        reviewed_at          DATETIME     DEFAULT NULL,
        submitted_at         DATETIME     NOT NULL,
        source_submission_id BIGINT       DEFAULT NULL,
        UNIQUE KEY uq_task_submission (task_id, username),
        INDEX idx_task_submission_user (username),
        INDEX idx_task_submission_status (status),
        INDEX idx_task_submission_source (source_submission_id)
    )
`;
