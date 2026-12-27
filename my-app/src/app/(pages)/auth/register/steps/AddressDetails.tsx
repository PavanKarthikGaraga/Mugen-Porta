import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { countryCodes } from "../../../../Data/coutries";
import { stateNames } from "../../../../Data/states";
import { districtNames } from "../../../../Data/districts";
import { girlHostels, boyHostels, busRoutes } from "../../../../Data/locations";
import { isKLH, type RegisterErrors, type RegisterForm } from "../validation";

interface StepProps { formData: RegisterForm; updateFormData: (data: RegisterForm) => void; errors: RegisterErrors }

export default function AddressDetails({ formData, updateFormData, errors }: StepProps) {
    const country = formData.country || "IN";
    const districts: string[] = (districtNames as Record<string, string[]>)[formData.state] || [];
    const hostels: any[] = formData.gender === "Female" ? girlHostels : formData.gender === "Male" ? boyHostels : [];
    const klh = isKLH(formData.campus);
    const set = (key: string) => (e: { target: { value: string } }) => updateFormData({ [key]: e.target.value });

    return (
        <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
            <FormField name="country" label="Country" required error={errors.country}>
                {(c) => (
                    <NativeSelect {...c} value={country} onChange={(e) => updateFormData({ country: e.target.value, state: "", district: "" })}>
                        {countryCodes.map((x, i) => <option key={`${x.code}-${i}`} value={x.code}>{x.name}</option>)}
                    </NativeSelect>
                )}
            </FormField>

            <FormField name="state" label="State" required error={errors.state}>
                {(c) => country === "IN" ? (
                    <NativeSelect {...c} value={formData.state || ""} onChange={(e) => updateFormData({ state: e.target.value, district: "" })}>
                        <option value="">Select state</option>
                        {stateNames.map((x) => <option key={x} value={x}>{x}</option>)}
                    </NativeSelect>
                ) : (
                    <Input {...c} placeholder="State or province" value={formData.state || ""} onChange={set("state")} />
                )}
            </FormField>

            <FormField name="district" label="District" required error={errors.district}>
                {(c) => country === "IN" && districts.length > 0 ? (
                    <NativeSelect {...c} value={formData.district || ""} onChange={set("district")}>
                        <option value="">Select district</option>
                        {districts.map((x) => <option key={x} value={x}>{x}</option>)}
                    </NativeSelect>
                ) : (
                    <Input {...c} placeholder={country === "IN" && !formData.state ? "Choose a state first" : "Enter your district"} value={formData.district || ""} onChange={set("district")} />
                )}
            </FormField>

            <FormField name="pincode" label="PIN code" required error={errors.pincode}>
                {(c) => <Input {...c} autoComplete="postal-code" maxLength={10} placeholder="e.g. 522302" value={formData.pincode || ""} onChange={set("pincode")} />}
            </FormField>

            <FormField name="residenceType" label="Where do you stay?" required group error={errors.residenceType} className="sm:col-span-2">
                {() => (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {[["Hostel", "I live in a university hostel"], ["Day Scholar", "I travel to campus"]].map(([value, text]) => (
                            <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 transition-colors hover:border-gray-300 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                                <input
                                    type="radio"
                                    name="residenceType"
                                    className="h-4 w-4 shrink-0"
                                    checked={formData.residenceType === value}
                                    onChange={() => updateFormData({ residenceType: value, hostelName: "", busRoute: "" })}
                                />
                                <span>
                                    <span className="block text-sm font-semibold text-gray-900">{value}</span>
                                    <span className="block text-xs text-gray-500">{text}</span>
                                </span>
                            </label>
                        ))}
                    </div>
                )}
            </FormField>

            {formData.residenceType === "Hostel" && !klh && (
                <FormField name="hostelName" label="Hostel" required error={errors.hostelName} className="sm:col-span-2"
                    hint={hostels.length === 0 ? "No hostels are listed for the gender you chose. Contact the SAC office for help." : undefined}>
                    {(c) => (
                        <NativeSelect {...c} value={formData.hostelName || ""} onChange={set("hostelName")}>
                            <option value="">Select hostel</option>
                            {hostels.map((h) => <option key={h["S.No"]} value={h.hostelName}>{h.hostelName.trim()} - {h["Location of the Hostel"]}</option>)}
                        </NativeSelect>
                    )}
                </FormField>
            )}

            {formData.residenceType === "Day Scholar" && !klh && (
                <FormField name="busRoute" label="Bus route" required error={errors.busRoute} className="sm:col-span-2" hint="Not using the university bus? Choose Own Transport.">
                    {(c) => (
                        <NativeSelect {...c} value={formData.busRoute || ""} onChange={set("busRoute")}>
                            <option value="">Select bus route</option>
                            <option value="Own Transport">Own Transport</option>
                            {busRoutes.map((r: any) => (
                                <option key={r["S.No"]} value={`${r["Route ID"]} - ${r.Route}`}>{r["Route ID"]} - {r.Route} ({r.Location})</option>
                            ))}
                        </NativeSelect>
                    )}
                </FormField>
            )}
        </div>
    );
}
