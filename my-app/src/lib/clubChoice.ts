import pool from '@/lib/db';
import { ensureClubChoicesTable, ensureClubsSchema } from '@/lib/dbMigrate';
import { campusForClubs, isClubForCampus } from '@/lib/clubEligibility';

/**
 * The once-a-semester question for already registered students: stay in last
 * semester's club, or change it. Asked on /dashboard/club-choice.
 *
 * ── FOR THE NEXT SEMESTER ──────────────────────────────────────────────────
 * Change both values. `semester` is the name answers are saved under, so a new
 * name asks everyone again. Students who registered on or after
 * `registeredBefore` picked their club for this semester and are not asked.
 */
export const CLUB_CHOICE = {
    semester: 'Even Semester 2026-27',
    registeredBefore: '2027-01-01T00:00:00+05:30',
};

const SVR_CLUB_ID = 'ESO01'; // the only club with a pathway
const DEFAULT_MEMBER_LIMIT = 50; // same fallback as registration

export interface PendingClubChoice {
    /** null when the student has no club and must choose one. */
    club: { id: string; name: string } | null;
    campus: string;
}

type Session = { username: string; role: string; isProxy?: boolean };

/**
 * The question this person still has to answer, or null.
 *
 * Never asked of leads (by their role in the database, so an old student login
 * doesn't count), or of an admin or lead viewing a student's dashboard.
 */
export async function getPendingClubChoice(user: Session): Promise<PendingClubChoice | null> {
    if (user.role !== 'student' || user.isProxy) return null;
    await ensureClubChoicesTable();
    const [rows]: any = await pool.execute(
        `SELECT s.campus, c.id AS clubId, c.name AS clubName
         FROM students s
         JOIN users u ON u.username = s.username
         LEFT JOIN clubs c ON c.id = s.clubId
         WHERE s.username = ? AND u.role = 'student'
           AND COALESCE(UNIX_TIMESTAMP(s.created_at), 0) < ?
           AND NOT EXISTS (SELECT 1 FROM club_choices cc WHERE cc.username = ? AND cc.semester = ?)`,
        [user.username, Date.parse(CLUB_CHOICE.registeredBefore) / 1000, user.username, CLUB_CHOICE.semester]
    );
    const student = rows[0];
    if (!student) return null;

    const campus = campusForClubs(student.campus, student.clubId);
    if (student.clubId) return { club: { id: student.clubId, name: student.clubName }, campus };
    // With no club to stay in and none to join, asking would lock them out.
    return (await hasOpenClub(campus)) ? { club: null, campus } : null;
}

/** For pages: a database problem must not lock students out of their dashboard. */
export async function getPendingClubChoiceSafely(user: Session | null): Promise<PendingClubChoice | null> {
    if (!user) return null;
    try {
        return await getPendingClubChoice(user);
    } catch (error) {
        console.error('Club choice check failed (letting the student in):', error);
        return null;
    }
}

async function hasOpenClub(campus: string): Promise<boolean> {
    await ensureClubsSchema();
    const [clubs]: any = await pool.execute(
        `SELECT c.id, c.domain, c.memberLimit, COUNT(s.id) AS members
         FROM clubs c LEFT JOIN students s ON s.clubId = c.id
         WHERE c.registration_open = 1 GROUP BY c.id, c.domain, c.memberLimit`
    );
    return clubs.some((c: any) => isClubForCampus(campus, c) && Number(c.members) < (c.memberLimit || DEFAULT_MEMBER_LIMIT));
}

export type ClubChoiceAnswer = { choice: 'continue' } | { choice: 'change'; clubId: string; pathway: string | null };
export type ClubChoiceResult = { ok: true; clubName: string } | { ok: false; status: number; code: string; message: string };

const refuse = (status: number, code: string, message: string): ClubChoiceResult => ({ ok: false, status, code, message });
const ALREADY_ANSWERED = refuse(409, 'NOT_PENDING', 'Your club for this semester is already saved.');

/** Saves the answer and, for a change, moves the student. All or nothing. */
export async function saveClubChoice(user: Session, answer: ClubChoiceAnswer): Promise<ClubChoiceResult> {
    if (!(await getPendingClubChoice(user))) return ALREADY_ANSWERED;
    await ensureClubsSchema();

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const result = await applyAnswer(connection, user.username, answer);
        if (result.ok) await connection.commit();
        else await connection.rollback();
        return result;
    } catch (e: any) {
        await connection.rollback();
        // Two answers at once: the unique key lets only the first one in.
        if (e.code === 'ER_DUP_ENTRY') return ALREADY_ANSWERED;
        throw e;
    } finally {
        connection.release();
    }
}

/**
 * Every read before the seat count must be a locking one. MySQL fixes what a
 * transaction can see at its first plain SELECT, so an earlier one would hide
 * members who joined while this waited for the club's lock.
 */
async function applyAnswer(connection: any, username: string, answer: ClubChoiceAnswer): Promise<ClubChoiceResult> {
    const [students]: any = await connection.execute(
        'SELECT clubId, selectedDomain, pathway, campus FROM students WHERE username = ? FOR UPDATE', [username]
    );
    const student = students[0];
    if (!student) return refuse(404, 'NO_STUDENT', 'Student record not found.');

    let next = { clubId: student.clubId, domain: student.selectedDomain, pathway: student.pathway };
    let clubName = '';

    if (answer.choice === 'continue') {
        if (!student.clubId) return refuse(400, 'NO_CLUB', 'You are not in a club yet. Please choose one.');
    } else {
        if (answer.clubId === student.clubId) {
            return refuse(400, 'SAME_CLUB', 'You are already in this club. Choose a different one, or go back and continue in it.');
        }
        // Locks the club, so two students can't both take its last seat.
        const [clubs]: any = await connection.execute(
            'SELECT id, name, domain, memberLimit, registration_open FROM clubs WHERE id = ? FOR UPDATE', [answer.clubId]
        );
        const club = clubs[0];
        if (!club || !isClubForCampus(campusForClubs(student.campus, student.clubId), club)) {
            return refuse(400, 'CLUB_NOT_ALLOWED', 'This club is not open to students of your campus. Please select a different club.');
        }
        if (!Number(club.registration_open)) {
            return refuse(409, 'CLUB_CLOSED', `${club.name} is closed right now. Please select a different club.`);
        }
        const [[{ members }]]: any = await connection.execute('SELECT COUNT(*) AS members FROM students WHERE clubId = ?', [club.id]);
        if (Number(members) >= (club.memberLimit || DEFAULT_MEMBER_LIMIT)) {
            return refuse(409, 'CLUB_FULL', `${club.name} is full. Please select a different club.`);
        }
        if (club.id === SVR_CLUB_ID && !answer.pathway) {
            return refuse(400, 'PATHWAY_REQUIRED', 'Choose a pathway for the SVR club.');
        }
        next = { clubId: club.id, domain: club.domain, pathway: club.id === SVR_CLUB_ID ? answer.pathway : null };
        clubName = club.name;
        await connection.execute(
            'UPDATE students SET clubId = ?, selectedDomain = ?, pathway = ? WHERE username = ?',
            [next.clubId, next.domain, next.pathway, username]
        );
    }

    await connection.execute(
        `INSERT INTO club_choices
            (username, semester, choice, old_club_id, new_club_id, old_domain, new_domain, old_pathway, new_pathway)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [username, CLUB_CHOICE.semester, answer.choice, student.clubId, next.clubId,
            student.selectedDomain, next.domain, student.pathway, next.pathway]
    );
    return { ok: true, clubName };
}
