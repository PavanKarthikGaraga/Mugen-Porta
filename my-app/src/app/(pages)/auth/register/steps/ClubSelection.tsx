import React, { useState, useEffect, useCallback } from "react";
import { FormField } from "@/components/ui/form-field";
import { NativeSelect } from "@/components/ui/native-select";
import { toast } from "sonner";
import { FiCheckCircle } from "react-icons/fi";
import { KLH_CAMPUSES, KLH_CLUB_IDS, VADDESWARAM } from "@/lib/clubEligibility";

// Also used by /dashboard/club-choice, which passes the student's current club
// so it can't be picked as the new one.
export default function ClubSelection({ formData, updateFormData, errors, currentClubId = "" }) {
    const [clubType, setClubType] = useState(() => {
        if (formData.selectedDomain === 'DEPT. CLUBS') return 'DEPARTMENT';
        if (formData.selectedDomain === 'MHS. CLUBS') return 'MHS_DEPARTMENT';
        if (formData.selectedDomain) return 'SAC';
        return "";
    });
    const [selectedDomain, setSelectedDomain] = useState(formData.selectedDomain || "");
    const [selectedClub, setSelectedClub] = useState(formData.selectedClub || "");
    const [availableClubs, setAvailableClubs] = useState([]);
    const [clubMappings, setClubMappings] = useState([]);
    const [loading, setLoading] = useState(true);

    // Domain categories
    const allDomains = [
        { id: "TEC", name: "Technical", description: "Technology and Engineering projects" },
        { id: "LCH", name: "Liberal Arts, Cultural and Hobbies", description: "Arts, Literature and Cultural preservation" },
        { id: "ESO", name: "Extension & Social Outreach", description: "Community service and social initiatives" },
        { id: "IIE", name: "Innovation, Incubation & Entrepreneurship", description: "Startup and Innovation projects" },
        { id: "HWB", name: "Health & Well-being", description: "Health, fitness and wellness programs" }
    ];

    const isKLHCampus = KLH_CAMPUSES.includes(formData.campus);
    const isVaddeswaramCampus = formData.campus === VADDESWARAM;
    const klhClubIds = KLH_CLUB_IDS;
    const isMHSDept = clubType === 'MHS_DEPARTMENT';
    const isDeptClub = clubType === 'DEPARTMENT';

    const [loadFailed, setLoadFailed] = useState(false);

    const fetchRegistrationData = useCallback(async () => {
        setLoading(true);
        setLoadFailed(false);
        try {
            const response = await fetch('/api/register-data');
            if (!response.ok) throw new Error(`Status ${response.status}`);
            const data = await response.json();
            setAvailableClubs(data.clubs || []);
            setClubMappings(data.mappings || []);
        } catch (error) {
            console.error('Error fetching registration data:', error);
            setLoadFailed(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchRegistrationData(); }, [fetchRegistrationData]);

    const handleClubTypeChange = (type) => {
        setClubType(type);
        setSelectedDomain("");
        setSelectedClub("");
        
        updateFormData({
            selectedDomain: "",
            selectedClub: "",
            pathway: ""
        });
    };

    const handleDomainChange = (domainId) => {
        setSelectedDomain(domainId);
        setSelectedClub("");

        updateFormData({
            selectedDomain: domainId,
            selectedClub: "",
            pathway: ""
        });
    };

    const handleClubChange = (clubId) => {
        // Check if the selected club is full
        const selectedClubData = availableClubs.find(club => club.id === clubId);
        if (!selectedClubData) return;

        if (selectedClubData.isFull) {
            if (selectedClubData.registration_open === false) {
                toast.error(`Registrations for this club are currently closed. Please select a different club.`);
            } else {
                toast.error(`This club is already full (${selectedClubData.memberCount}/${selectedClubData.memberLimit} members). Please select a different club.`);
            }
            return; // Don't proceed with selection
        }

        setSelectedClub(clubId);
        updateFormData({
            selectedClub: clubId,
            selectedClubName: selectedClubData.name,
            selectedDomain: selectedClubData.domain, // Auto-set domain
            pathway: "" // reset pathway on club change
        });
    };

    // Pathways for SVR (ESO01)
    const svrPathways = [
        {
            group: "Community Engagement & Service Learning",
            options: ["Community needs assessment", "Volunteerism", "Civic engagement", "Service-learning projects"]
        },
        {
            group: "Rural Development",
            options: ["Village adoption", "Rural infrastructure", "Sustainable village planning", "Rural innovation"]
        },
        {
            group: "Swachh Bharat, Water, Sanitation & Waste Management",
            options: ["Solid waste management", "Plastic-free villages", "Water conservation", "Sanitation campaigns"]
        },
        {
            group: "Health, Nutrition & Community Well-being",
            options: ["Health awareness", "Nutrition", "Preventive healthcare", "Public health campaigns"]
        },
        {
            group: "Education, Literacy & Digital Inclusion",
            options: ["Digital literacy", "School transformation", "Adult literacy", "STEM education", "Educational outreach"]
        },
        {
            group: "Women Empowerment, Child Development & Social Inclusion",
            options: ["Gender equality", "Child rights", "Self-help groups", "Financial inclusion", "Inclusive community development"]
        },
        {
            group: "Environment, Climate Action & Biodiversity",
            options: ["Tree plantation", "Biodiversity conservation", "Climate resilience", "Sustainable lifestyles"]
        },
        {
            group: "Livelihoods, Skill Development & Rural Entrepreneurship",
            options: ["Skill training", "Local enterprises", "Agriculture-based livelihoods", "Rural employment"]
        },
        {
            group: "Disaster Preparedness, Humanitarian Response & Community Resilience",
            options: ["Disaster management", "First response", "Relief coordination", "Climate disaster preparedness"]
        },
        {
            group: "Global Citizenship, SDGs & Social Innovation Fellowship",
            options: ["SDG implementation", "Social innovation", "Public policy for communities", "Global citizenship", "Community leadership fellowship"]
        }
    ];

    // Check if current selection meets constraints for proceeding
    const canProceed = React.useMemo(() => {
        if (isVaddeswaramCampus && !clubType) return false;
        if (!selectedClub) return false;
        
        if (isVaddeswaramCampus && clubType === "SAC" && !selectedDomain) return false;
        if (!isKLHCampus && !isVaddeswaramCampus && !selectedDomain) return false;
        
        if (selectedClub === "ESO01" && !formData.pathway) return false;
        return true;
    }, [selectedClub, selectedDomain, formData.pathway, isKLHCampus, isVaddeswaramCampus, clubType]);

    return (
        <div>
            {loading ? (
                <div className="space-y-4" role="status" aria-label="Loading clubs">
                    <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
                    <div className="h-10 animate-pulse rounded-lg bg-gray-100" />
                </div>
            ) : loadFailed ? (
                <div role="alert" className="rounded-xl border border-gray-200 p-6 text-center">
                    <p className="font-semibold text-gray-900">We couldn&apos;t load the clubs</p>
                    <p className="mt-1 text-sm text-gray-500">Check your connection and try again. Your details are kept.</p>
                    <button type="button" onClick={fetchRegistrationData} className="mt-4 h-10 rounded-lg border border-gray-200 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">Try again</button>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Club Type Selection for Vaddeswaram Campus */}
                    {isVaddeswaramCampus && (
                        <fieldset id={clubType ? undefined : "field-clubType"}>
                            <legend className="mb-1.5 text-sm font-semibold text-gray-800">Club type<span className="ml-0.5 text-red-600" aria-hidden>*</span></legend>
                            <div className="grid gap-3 sm:grid-cols-3">
                                {[['SAC', 'SAC - Clubs'], ['DEPARTMENT', 'Engineering Dept. Clubs'], ['MHS_DEPARTMENT', 'MHS Dept. Clubs']].map(([value, label]) => (
                                    <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 transition-colors hover:border-gray-300 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                                        <input type="radio" name="clubType" value={value} checked={clubType === value} onChange={() => handleClubTypeChange(value)} className="h-4 w-4 shrink-0" />
                                        <span className="text-sm font-semibold text-gray-900">{label}</span>
                                    </label>
                                ))}
                            </div>
                            {!clubType && errors.clubType && <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{errors.clubType}</p>}
                        </fieldset>
                    )}

                    {/* Domain and Club Selection - Side by Side */}
                    <div className={`grid grid-cols-1 ${isKLHCampus || (isVaddeswaramCampus && (clubType === 'DEPARTMENT' || clubType === 'MHS_DEPARTMENT')) ? '' : 'md:grid-cols-2'} gap-6`}>
                        {/* Domain Selection (Hidden for KLH and Department Clubs) */}
                        {!isKLHCampus && (!isVaddeswaramCampus || clubType === 'SAC') && (!isMHSDept) && (!isDeptClub || !isVaddeswaramCampus) && (
                            <FormField name="selectedDomain" label="Domain" required error={errors.selectedDomain}>
                                {(c) => (
                                <NativeSelect {...c}
                                    value={selectedDomain}
                                    onChange={(e) => handleDomainChange(e.target.value)}
                                                                    >
                                    <option value="">Choose a domain...</option>
                                    {allDomains.map((domain) => (
                                        <option key={domain.id} value={domain.id}>
                                            {domain.name}
                                        </option>
                                    ))}
                                </NativeSelect>
                                )}
                            </FormField>
                        )}

                        {/* Club Selection */}
                        {(selectedDomain || isKLHCampus || (isVaddeswaramCampus && (clubType === 'DEPARTMENT' || clubType === 'MHS_DEPARTMENT'))) && (
                            <FormField name="selectedClub" label="Club" required error={errors.selectedClub} hint="Clubs have member limits. Full clubs can't be chosen.">
                                {(c) => (
                                <NativeSelect {...c}
                                    value={selectedClub}
                                    onChange={(e) => handleClubChange(e.target.value)}
                                                                    >
                                    <option value="">Choose a club...</option>
                                    {(() => {
                                        const renderOption = (club) => {
                                            const isFull = club.isFull;
                                            const isClosed = club.registration_open === false;
                                            const isCurrent = club.id === currentClubId;
                                            return (
                                                <option
                                                    key={club.id}
                                                    value={club.id}
                                                    disabled={isFull || isCurrent}
                                                    className={isFull || isCurrent ? 'text-gray-400' : ''}
                                                >
                                                    {club.name} ({club.memberCount}/{club.memberLimit} members){isCurrent ? ' - YOUR CURRENT CLUB' : isClosed ? ' - CLOSED' : (isFull ? ' - FULL' : '')}
                                                </option>
                                            );
                                        };

                                        if (isKLHCampus) {
                                            return availableClubs.filter(club => klhClubIds.includes(club.id)).map(renderOption);
                                        }

                                        if (isVaddeswaramCampus && clubType === 'DEPARTMENT') {
                                            const deptClubs = availableClubs.filter(club => club.domain === 'DEPT. CLUBS' || club.id.startsWith('DEP'));
                                            const deptCategories = clubMappings
                                                .filter(m => m.group_type === 'DEPARTMENT')
                                                .reduce((acc, curr) => {
                                                    const existing = acc.find(c => c.label === curr.group_name);
                                                    if (existing) {
                                                        existing.ids.push(curr.club_id);
                                                    } else {
                                                        acc.push({ label: curr.group_name, ids: [curr.club_id] });
                                                    }
                                                    return acc;
                                                }, []);
                                            
                                            const categorizedIds = new Set(deptCategories.flatMap(c => c.ids));
                                            const others = deptClubs.filter(club => !categorizedIds.has(club.id));
                                            
                                            return (
                                                <>
                                                    {deptCategories.map(({ label, ids }) => {
                                                        const group = deptClubs.filter(club => ids.includes(club.id));
                                                        if (group.length === 0) return null;
                                                        return (
                                                            <optgroup key={label} label={label}>
                                                                {group.map(renderOption)}
                                                            </optgroup>
                                                        );
                                                    })}
                                                    {others.length > 0 && (
                                                        <optgroup key="Others" label="Others">
                                                            {others.map(renderOption)}
                                                        </optgroup>
                                                    )}
                                                </>
                                            );
                                        }

                                        if (isVaddeswaramCampus && clubType === 'MHS_DEPARTMENT') {
                                            const mhsClubs = availableClubs.filter(club => club.domain === 'MHS. CLUBS');
                                            const mappedMhsCategories = clubMappings
                                                .filter(m => m.group_type === 'MHS_DEPARTMENT')
                                                .reduce((acc, curr) => {
                                                    const existing = acc.find(c => c.label === curr.group_name);
                                                    if (existing) {
                                                        existing.ids.push(curr.club_id);
                                                    } else {
                                                        acc.push({ label: curr.group_name, ids: [curr.club_id] });
                                                    }
                                                    return acc;
                                                }, []);
                                                
                                            // Fallback prefix categories for unmapped MHS clubs
                                            const mappedClubIds = new Set(clubMappings.filter(m => m.group_type === 'MHS_DEPARTMENT').map(m => m.club_id));
                                            const unmappedMhsClubs = mhsClubs.filter(c => !mappedClubIds.has(c.id));
                                            
                                            const fallbackPrefixes = [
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

                                            return (
                                                <>
                                                    {mappedMhsCategories.map(({ label, ids }) => {
                                                        const group = mhsClubs.filter(club => ids.includes(club.id));
                                                        if (group.length === 0) return null;
                                                        return (
                                                            <optgroup key={label} label={label}>
                                                                {group.map(renderOption)}
                                                            </optgroup>
                                                        );
                                                    })}
                                                    {fallbackPrefixes.map(({ label, prefix }) => {
                                                        const group = unmappedMhsClubs.filter(club => club.id.startsWith(prefix));
                                                        if (group.length === 0) return null;
                                                        return (
                                                            <optgroup key={`fallback-${prefix}`} label={label}>
                                                                {group.map(renderOption)}
                                                            </optgroup>
                                                        );
                                                    })}
                                                    {/* Any other unmapped MHS clubs */}
                                                    {unmappedMhsClubs.filter(c => !fallbackPrefixes.some(p => c.id.startsWith(p.prefix))).length > 0 && (
                                                        <optgroup key="Other-MHS" label="Other MHS Clubs">
                                                            {unmappedMhsClubs.filter(c => !fallbackPrefixes.some(p => c.id.startsWith(p.prefix))).map(renderOption)}
                                                        </optgroup>
                                                    )}
                                                </>
                                            );
                                        }

                                        // Regular SAC Clubs for the selected domain
                                        return availableClubs.filter(club =>
                                            club.domain === selectedDomain &&
                                            !klhClubIds.includes(club.id) &&
                                            !club.id.startsWith('KLH') &&
                                            club.domain !== 'DEPT. CLUBS' &&
                                            !club.id.startsWith('DEP')
                                        ).map(renderOption);
                                    })()}
                                </NativeSelect>
                                )}
                            </FormField>
                        )}
                    </div>

                    {/* Pathway Selection for SVR (ESO01) */}
                    {selectedClub === "ESO01" && (
                        <FormField name="pathway" label="SVR pathway" required group error={errors.pathway}>
                            {() => (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {svrPathways.map(({ group, options }) => (
                                        <label key={group} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 transition-colors hover:border-gray-300 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                                            <input type="radio" name="pathway" checked={formData.pathway === group} onChange={() => updateFormData({ pathway: group })} className="mt-0.5 h-4 w-4 shrink-0" />
                                            <span>
                                                <span className="block text-sm font-semibold text-gray-900">{group}</span>
                                                <span className="mt-1 block text-xs leading-relaxed text-gray-500">{options.join(' · ')}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </FormField>
                    )}

                    {canProceed && (
                        <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                            <FiCheckCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                            <span>
                                You are joining <strong>{availableClubs.find(c => c.id === formData.selectedClub)?.name}</strong>
                                {formData.pathway ? <> on the <strong>{formData.pathway}</strong> pathway</> : null}.
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
