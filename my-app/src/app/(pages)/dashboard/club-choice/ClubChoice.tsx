"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FiAlertCircle, FiArrowLeft, FiUsers } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import SamamLogo from "@/components/SamamLogo";
import ClubSelection from "@/app/(pages)/auth/register/steps/ClubSelection";
import { validateStep } from "@/app/(pages)/auth/register/validation";

const CLUB_STEP = 5; // the club step of the registration form
const EMPTY = { selectedDomain: "", selectedClub: "", pathway: "" };

interface Props {
    club: { id: string; name: string } | null;
    campus: string;
}

export default function ClubChoice({ club, campus }: Props) {
    const [changing, setChanging] = useState(!club);
    const [form, setForm] = useState<Record<string, any>>({ campus, ...EMPTY });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState<"continue" | "change" | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    // A new key reloads the club list, so seat numbers are current again.
    const [listVersion, setListVersion] = useState(0);
    const headingRef = useRef<HTMLHeadingElement>(null);

    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) { firstRender.current = false; return; }
        window.scrollTo({ top: 0 });
        headingRef.current?.focus({ preventScroll: true });
    }, [changing]);

    const update = (data: Record<string, any>) => {
        setForm(prev => ({ ...prev, ...data }));
        setErrors({});
        setSaveError(null);
    };

    const show = (change: boolean) => {
        update(EMPTY);
        setChanging(change);
    };

    const save = async (choice: "continue" | "change") => {
        setSaving(choice);
        setSaveError(null);
        try {
            const response = await fetch("/api/student/club-choice", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(choice === "change" ? { choice, clubId: form.selectedClub, pathway: form.pathway } : { choice }),
            });
            const data = await response.json().catch(() => ({}));
            // A full page load, so nothing on the dashboard still shows the old
            // club. NOT_PENDING means it was answered already, e.g. in another tab.
            if (response.ok || data.code === "NOT_PENDING") {
                window.location.replace("/dashboard/student");
                return;
            }
            if (response.status === 401) {
                window.location.replace("/auth/login");
                return;
            }
            setSaveError(data.error || "Your answer was not saved. Please try again.");
            if (["CLUB_FULL", "CLUB_CLOSED", "CLUB_NOT_ALLOWED"].includes(data.code)) {
                setForm(prev => ({ ...prev, ...EMPTY }));
                setListVersion(v => v + 1);
            }
        } catch {
            setSaveError("Couldn't reach the server. Check your connection and try again.");
        }
        setSaving(null);
    };

    const submitChange = (e: FormEvent) => {
        e.preventDefault();
        const found = validateStep(CLUB_STEP, form);
        setErrors(found);
        if (Object.keys(found).length === 0) save("change");
    };

    const signOut = async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        window.location.replace("/auth/login");
    };

    const errorBox = saveError && (
        <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <FiAlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /> {saveError}
        </p>
    );

    return (
        <div className="flex min-h-dvh flex-col bg-gray-50">
            <header className="border-b border-t-[3px] border-b-gray-200 border-t-brand bg-white">
                <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
                    <span className="flex items-center gap-2.5">
                        <SamamLogo className="h-9 w-9" />
                        <span className="text-xl font-extrabold tracking-tight text-gray-900">SAMAM</span>
                    </span>
                    <button type="button" onClick={signOut} className="-mr-2 h-11 px-2 text-sm font-semibold text-gray-600 hover:text-brand">Sign out</button>
                </div>
            </header>

            <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
                    {club && !changing ? (
                        <>
                            <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-gray-900 outline-none">
                                Do you want to continue in the same club?
                            </h1>
                            <p className="mt-1 text-sm text-gray-600">Choose your club for this semester.</p>

                            <div className="mt-6 flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-red-800"><FiUsers size={20} aria-hidden /></span>
                                <div className="min-w-0">
                                    <p className="text-sm text-gray-600">Your club last semester</p>
                                    <p className="break-words text-lg font-bold text-gray-900">{club.name}</p>
                                </div>
                            </div>

                            {errorBox}

                            <div className="mt-6 grid gap-3 sm:grid-cols-2">
                                <Button type="button" className="h-12" disabled={saving !== null} onClick={() => save("continue")}>
                                    {saving ? <><Spinner className="size-4" /> Saving...</> : "Yes, continue"}
                                </Button>
                                <Button type="button" variant="outline" className="h-12" disabled={saving !== null} onClick={() => show(true)}>
                                    No, change my club
                                </Button>
                            </div>
                            <p className="mt-4 text-sm text-gray-500">You can answer this only once this semester.</p>
                        </>
                    ) : (
                        <form noValidate onSubmit={submitChange}>
                            <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-gray-900 outline-none">
                                {club ? "Choose your new club" : "Choose your club"}
                            </h1>
                            <p className="mb-6 mt-1 text-sm text-gray-600">
                                {club
                                    ? <>You are in <strong className="text-gray-900">{club.name}</strong> now. You can change only once this semester. Your points, certificates and past activities stay with you.</>
                                    : "You are not in a club yet. Choose one to open your dashboard."}
                            </p>

                            <ClubSelection key={listVersion} formData={form} updateFormData={update} errors={errors} currentClubId={club?.id} />

                            {errorBox}

                            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                                {club && (
                                    <Button type="button" variant="outline" className="h-12 px-5" disabled={saving !== null} onClick={() => show(false)}>
                                        <FiArrowLeft aria-hidden /> Back
                                    </Button>
                                )}
                                <Button type="submit" className="h-12 px-6 sm:ml-auto" disabled={saving !== null}>
                                    {saving ? <><Spinner className="size-4" /> Saving...</> : club ? "Save my new club" : "Save my club"}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </main>
        </div>
    );
}
