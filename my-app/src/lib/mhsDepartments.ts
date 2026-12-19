/**
 * MHS (Management, Humanities & Sciences) department grouping for clubs in the
 * 'MHS. CLUBS' domain.
 *
 * A club's department comes from the admin Dept. Mapper (club_group_mappings,
 * group_type = 'MHS_DEPARTMENT'). Clubs that have not been mapped fall back to
 * their ID prefix -- the same fallback the registration form uses -- and
 * anything left over lands in "Other MHS Clubs".
 */

export const MHS_DOMAIN = 'MHS. CLUBS';
export const MHS_GROUP_TYPE = 'MHS_DEPARTMENT';
export const MHS_OTHER_DEPARTMENT = 'Other MHS Clubs';

// Order matters: the first matching prefix wins (BBA before BA).
export const MHS_FALLBACK_PREFIXES: { label: string; prefix: string }[] = [
    { label: 'Agriculture', prefix: 'AGR' },
    { label: 'Architecture', prefix: 'ARC' },
    { label: 'BBA', prefix: 'BBA' },
    { label: 'BCA & MCA', prefix: 'BCA' },
    { label: 'Commerce', prefix: 'COM' },
    { label: 'Law', prefix: 'LAW' },
    { label: 'MBA', prefix: 'MBA' },
    { label: 'Fine Arts', prefix: 'FIN' },
    { label: 'Pharmacy', prefix: 'PHR' },
    { label: 'BA IAS', prefix: 'BA' },
    { label: 'Food Technology', prefix: 'FOT' },
];

export function resolveMhsDepartment(clubId: string, mapped: Map<string, string>): string {
    const fromMapper = mapped.get(clubId);
    if (fromMapper) return fromMapper;
    const upper = clubId.toUpperCase();
    const hit = MHS_FALLBACK_PREFIXES.find(p => upper.startsWith(p.prefix));
    return hit ? hit.label : MHS_OTHER_DEPARTMENT;
}
