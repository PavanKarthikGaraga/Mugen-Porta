import { useState } from "react";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { branchNames } from "../../../../Data/branches";
import { countryCodes } from "../../../../Data/coutries";
import type { RegisterErrors, RegisterForm } from "../validation";

const CAMPUSES = ["KLU - Vaddeswaram", "KLH - Bachupally", "KLH - Aziz Nagar", "KLH - GBS"];
const YEARS = ["1st", "2nd", "3rd", "4th", "5th", "6th"];
const CAREERS = ["Placement", "Higher Education", "Entrepreneurship", "Research & Development (R&D)", "Civil Services", "Social Service / NGOs", "Overseas Career"];

interface StepProps { formData: RegisterForm; updateFormData: (data: RegisterForm) => void; errors: RegisterErrors }

export default function PersonalDetails({ formData, updateFormData, errors }: StepProps) {
    const [isOtherBranch, setIsOtherBranch] = useState(
        () => !!formData.branch && !branchNames.some((b) => b.name === formData.branch)
    );
    const set = (key: string) => (e: { target: { value: string } }) => updateFormData({ [key]: e.target.value });

    return (
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
            <FormField name="username" label="University ID" required error={errors.username} hint="Your 10 or 11 digit ID. You will sign in with this.">
                {(c) => (
                    <Input
                        {...c}
                        name="username"
                        inputMode="numeric"
                        autoComplete="username"
                        maxLength={11}
                        placeholder="e.g. 2400030188"
                        value={formData.username || ""}
                        onChange={(e) => {
                            const value = e.target.value.trim();
                            if (!/^\d{0,11}$/.test(value)) return;
                            updateFormData({ username: value, email: value ? `${value}@kluniversity.in` : "" });
                        }}
                    />
                )}
            </FormField>

            <FormField name="email" label="Email address" hint="Filled in from your ID.">
                {(c) => <Input {...c} type="email" readOnly tabIndex={-1} className="bg-gray-50 text-gray-500" placeholder="your-id@kluniversity.in" value={formData.email || ""} />}
            </FormField>

            <FormField name="name" label="Full name" required error={errors.name} hint="As it should appear on certificates. Letters and spaces only.">
                {(c) => (
                    <Input
                        {...c}
                        name="name"
                        autoComplete="name"
                        maxLength={100}
                        value={formData.name || ""}
                        onChange={(e) => { if (/^[A-Za-z\s]*$/.test(e.target.value)) updateFormData({ name: e.target.value }); }}
                    />
                )}
            </FormField>

            <FormField name="phoneNumber" label="Phone number" required error={errors.phoneNumber}>
                {(c) => (
                    <div className="flex gap-2">
                        <div className="w-28 shrink-0">
                            <NativeSelect
                                aria-label="Country code"
                                name="countryCode"
                                value={formData.countryCode || "+91"}
                                onChange={(e) => updateFormData({
                                    countryCode: e.target.value,
                                    countryName: countryCodes.find((x) => x.dial_code === e.target.value)?.name || "",
                                })}
                            >
                                {countryCodes.map((country, i) => (
                                    <option key={`${country.code}-${i}`} value={country.dial_code}>{country.dial_code} {country.name}</option>
                                ))}
                            </NativeSelect>
                        </div>
                        <Input
                            {...c}
                            type="tel"
                            name="phoneNumber"
                            inputMode="numeric"
                            autoComplete="tel-national"
                            maxLength={10}
                            placeholder="10-digit number"
                            value={formData.phoneNumber || ""}
                            onChange={(e) => { if (/^\d{0,10}$/.test(e.target.value)) updateFormData({ phoneNumber: e.target.value }); }}
                        />
                    </div>
                )}
            </FormField>

            <FormField name="campus" label="Campus" required error={errors.campus}>
                {(c) => (
                    <NativeSelect
                        {...c}
                        value={formData.campus || ""}
                        // The clubs on offer depend on the campus, so an earlier pick no longer counts.
                        onChange={(e) => updateFormData({ campus: e.target.value, selectedDomain: "", selectedClub: "", selectedClubName: "", pathway: "" })}
                    >
                        <option value="">Select campus</option>
                        {CAMPUSES.map((x) => <option key={x} value={x}>{x}</option>)}
                    </NativeSelect>
                )}
            </FormField>

            <FormField name="year" label="Academic year" required error={errors.year}>
                {(c) => (
                    <NativeSelect {...c} value={formData.year || ""} onChange={set("year")}>
                        <option value="">Select year</option>
                        {YEARS.map((x) => <option key={x} value={x}>{x} Year</option>)}
                    </NativeSelect>
                )}
            </FormField>

            <FormField name="branch" label="Branch" required error={errors.branch}>
                {(c) => (
                    <div className="space-y-2">
                        <NativeSelect
                            {...c}
                            value={isOtherBranch ? "Other" : (formData.branch || "")}
                            onChange={(e) => {
                                const other = e.target.value === "Other";
                                setIsOtherBranch(other);
                                updateFormData({ branch: other ? "" : e.target.value });
                            }}
                        >
                            <option value="">Select branch</option>
                            {branchNames.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
                            <option value="Other">Other</option>
                        </NativeSelect>
                        {isOtherBranch && (
                            <Input aria-label="Branch name" autoFocus placeholder="Type your branch name" value={formData.branch || ""} onChange={set("branch")} />
                        )}
                    </div>
                )}
            </FormField>

            <FormField name="gender" label="Gender" required error={errors.gender}>
                {(c) => (
                    <NativeSelect
                        {...c}
                        value={formData.gender || ""}
                        // Hostels are listed by gender.
                        onChange={(e) => updateFormData({ gender: e.target.value, hostelName: "" })}
                    >
                        <option value="">Select gender</option>
                        {["Male", "Female", "Other"].map((x) => <option key={x} value={x}>{x}</option>)}
                    </NativeSelect>
                )}
            </FormField>

            <FormField name="careerChoice" label="Career choice" required error={errors.careerChoice} className="sm:col-span-2" hint="Used to suggest activities that fit your plans.">
                {(c) => (
                    <NativeSelect {...c} value={formData.careerChoice || ""} onChange={set("careerChoice")}>
                        <option value="">Select career choice</option>
                        {CAREERS.map((x) => <option key={x} value={x}>{x}</option>)}
                    </NativeSelect>
                )}
            </FormField>
        </div>
    );
}
