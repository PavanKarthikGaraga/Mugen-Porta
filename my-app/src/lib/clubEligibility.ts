/**
 * Which clubs a student may join, by campus. Shared by the registration form
 * (ClubSelection) and the server check behind /dashboard/club-choice.
 */

export const KLH_CAMPUSES = ['KLH - Bachupally', 'KLH - Aziz Nagar', 'KLH - GBS'];
export const KLH_CLUB_IDS = ['KLH01', 'KLH02', 'KLH03', 'KLH04', 'KLH05', 'KLH06', 'KLH07', 'KLH08', 'KLH09'];
export const VADDESWARAM = 'KLU - Vaddeswaram';

const SAC_DOMAINS = ['TEC', 'LCH', 'ESO', 'IIE', 'HWB'];

/**
 * KLH campuses only have the KLH clubs. Department and MHS clubs are only for
 * Vaddeswaram. SAC clubs are for every campus except KLH.
 */
export function isClubForCampus(campus: string, club: { id: string; domain: string }): boolean {
    if (KLH_CAMPUSES.includes(campus)) return KLH_CLUB_IDS.includes(club.id);
    if (club.id.startsWith('KLH')) return false;
    if (campus === VADDESWARAM) return true;
    return SAC_DOMAINS.includes(club.domain) && !club.id.startsWith('DEP');
}

/**
 * The campus to list clubs for. Students with no campus saved are placed by
 * their current club: a KLH club means KLH, anything else the main campus.
 */
export function campusForClubs(campus: string | null, clubId: string | null): string {
    return campus?.trim() || (clubId?.startsWith('KLH') ? KLH_CAMPUSES[0] : VADDESWARAM);
}
