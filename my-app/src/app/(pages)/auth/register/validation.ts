export type RegisterForm = Record<string, any>;
export type RegisterErrors = Record<string, string>;

const KLH_CAMPUSES = ["KLH - Bachupally", "KLH - Aziz Nagar", "KLH - GBS"];
export const isKLH = (campus?: string) => KLH_CAMPUSES.includes(campus || "");

/** What is missing or wrong on one step. Mirrors the checks in /api/auth/register. */
export function validateStep(step: number, f: RegisterForm): RegisterErrors {
    const e: RegisterErrors = {};
    const need = (key: string, message: string) => { if (!String(f[key] ?? "").trim()) e[key] = message; };

    if (step === 3 && !f.agreedToTerms) {
        e.agreedToTerms = "Tick the box to agree before you continue.";
    }

    if (step === 4) {
        need("campus", "Choose your campus.");
        need("branch", "Choose your branch.");
        need("gender", "Choose an option.");
        need("year", "Choose your academic year.");
        need("careerChoice", "Choose a career path.");
        if (!/^\d{10,11}$/.test(f.username || "")) {
            e.username = f.username ? `Your ID has 10 or 11 digits. You entered ${f.username.length}.` : "Enter your university ID.";
        }
        if ((f.name || "").trim().length < 2) e.name = "Enter your full name.";
        if (!/^\d{7,15}$/.test(f.phoneNumber || "")) e.phoneNumber = f.phoneNumber ? "This number looks too short." : "Enter your phone number.";
    }

    if (step === 5) {
        const klh = isKLH(f.campus);
        if (!f.selectedClub) {
            // Only the message for the control on screen is shown.
            e.selectedClub = "Choose a club.";
            if (!klh && !f.selectedDomain) {
                e.clubType = "Choose a club type.";
                e.selectedDomain = "Choose a domain.";
            }
        } else if (f.selectedClub === "ESO01" && !f.pathway) e.pathway = "Choose a pathway for the SVR club.";
    }

    if (step === 6) {
        need("country", "Choose your country.");
        need("state", "Enter your state.");
        need("district", "Enter your district.");
        need("pincode", "Enter your PIN code.");
        need("residenceType", "Choose where you stay.");
        if (!isKLH(f.campus)) {
            if (f.residenceType === "Hostel") need("hostelName", "Choose your hostel.");
            if (f.residenceType === "Day Scholar") need("busRoute", "Choose a bus route, or Own Transport.");
        }
    }
    return e;
}
