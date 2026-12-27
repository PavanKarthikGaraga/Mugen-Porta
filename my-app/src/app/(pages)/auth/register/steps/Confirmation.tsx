import { FiEdit2 } from "react-icons/fi";
import { countryCodes } from "../../../../Data/coutries";
import { isKLH, type RegisterForm } from "../validation";

interface StepProps { formData: RegisterForm; goToStep: (step: number) => void }

export default function Confirmation({ formData: f, goToStep }: StepProps) {
    const sections: { title: string; step: number; rows: [string, string | undefined][] }[] = [
        {
            title: "Personal details", step: 4, rows: [
                ["University ID", f.username], ["Full name", f.name], ["Email", f.email],
                ["Phone", f.phoneNumber && `${f.countryCode || "+91"} ${f.phoneNumber}`],
                ["Campus", f.campus], ["Branch", f.branch], ["Year", f.year && `${f.year} Year`],
                ["Gender", f.gender], ["Career choice", f.careerChoice],
            ],
        },
        {
            title: "Club", step: 5, rows: [
                ["Domain", f.selectedDomain], ["Club", f.selectedClubName || f.selectedClub],
                ...(f.selectedClub === "ESO01" ? [["Pathway", f.pathway] as [string, string]] : []),
            ],
        },
        {
            title: "Address", step: 6, rows: [
                ["Country", countryCodes.find((c) => c.code === f.country)?.name || f.country],
                ["State", f.state], ["District", f.district], ["PIN code", f.pincode], ["Stay", f.residenceType],
                ...(!isKLH(f.campus) && f.residenceType === "Hostel" ? [["Hostel", f.hostelName] as [string, string]] : []),
                ...(!isKLH(f.campus) && f.residenceType === "Day Scholar" ? [["Bus route", f.busRoute] as [string, string]] : []),
            ],
        },
    ];

    return (
        <div className="space-y-5">
            {sections.map((s) => (
                <section key={s.title} className="rounded-xl border border-gray-200">
                    <header className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
                        <h2 className="text-sm font-bold text-gray-900">{s.title}</h2>
                        <button type="button" onClick={() => goToStep(s.step)} aria-label={`Edit ${s.title.toLowerCase()}`} className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-brand hover:bg-brand-soft">
                            <FiEdit2 size={13} aria-hidden /> Edit
                        </button>
                    </header>
                    <dl className="grid gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-2">
                        {s.rows.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <dt className="text-xs text-gray-500">{label}</dt>
                                <dd className="break-words text-sm font-medium text-gray-900">{value || "Not provided"}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            ))}

            <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700">
                <p className="font-semibold text-gray-900">By submitting, you confirm that:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                    <li>All information provided is accurate and complete</li>
                    <li>You agree to participate actively in the program</li>
                    <li>You understand the program requirements and commitments</li>
                    <li>You accept the terms and conditions of the program</li>
                </ul>
                <p className="mt-3 text-gray-600">Once submitted, you will receive a confirmation email. The selection process will begin, and you will be notified about the results within 7-10 business days.</p>
            </div>
        </div>
    );
}
