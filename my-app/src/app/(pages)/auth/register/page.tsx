// @ts-nocheck
"use client"
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from 'next/link'
import { FiArrowLeft, FiArrowRight, FiCheck, FiLock } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import SamamLogo from "@/components/SamamLogo";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";


// Import step components
import Overview from "./steps/Overview";
import Rules from "./steps/Rules";
import Undertaking from "./steps/Undertaking";
import PersonalDetails from "./steps/PersonalDetails";
import ClubSelection from "./steps/ClubSelection";
import AddressDetails from "./steps/AddressDetails";
import Confirmation from "./steps/Confirmation";
import { validateStep } from "./validation";

export default function Register() {
    const [currentStep, setCurrentStep] = useState(1);
    const [formData, setFormData] = useState({
        // Personal Details
        username: "",
        name: "",
        email: "",
        phoneNumber: "",
        branch: "",
        gender: "",
        year: "",
        password: "",
        confirmPassword: "",
        role: "student",
        campus: "",
        careerChoice: "",

        // Address Details
        country: "IN", // Default to India
        state: "",
        district: "",
        pincode: "",
        residenceType: "",
        hostelName: "",
        busRoute: "",

        // Club Selection
        selectedDomain: "",
        selectedClub: "",
        pathway: "",

        // Undertaking
        agreedToTerms: false,
        agreedToRules: false,

        // ERP Fee Receipt
        erpFeeReceiptRef: "",
    });
    const [loading, setLoading] = useState(false);
    const [registrationsEnabled, setRegistrationsEnabled] = useState(null);
    const [checkingStatus, setCheckingStatus] = useState(true);
    const [showSuccessDialog, setShowSuccessDialog] = useState(false);
    const [generatedPassword, setGeneratedPassword] = useState("");

    // Check if registrations are enabled
    useEffect(() => {
        const checkRegistrationsStatus = async () => {
            try {
                const response = await fetch('/api/dashboard/admin/controls');
                if (response.ok) {
                    const data = await response.json();
                    setRegistrationsEnabled(data.registrationsEnabled);
                } else {
                    // Default to enabled if we can't check
                    setRegistrationsEnabled(true);
                }
            } catch (error) {
                console.error('Error checking registration status:', error);
                // Default to enabled if there's an error
                setRegistrationsEnabled(true);
            } finally {
                setCheckingStatus(false);
            }
        };

        checkRegistrationsStatus();
    }, []);

    const router = useRouter();

    const steps = [
        { id: 1, name: "Overview", title: "Welcome to SAC", description: "What the Student Achievement Ecosystem is about.", component: Overview },
        { id: 2, name: "Rules", title: "Guidelines and rules", description: "Guidelines & Rules for Students, AY 2026–27.", component: Rules },
        { id: 3, name: "Undertaking", title: "Undertaking", description: "Read the declaration and agree to continue.", component: Undertaking },
        { id: 4, name: "Personal", title: "Personal details", description: "Used for program messages and your certificates.", component: PersonalDetails },
        { id: 5, name: "Club", title: "Choose your club", description: "The clubs you see depend on your campus.", component: ClubSelection },
        { id: 6, name: "Address", title: "Address details", description: "Used for official messages and verification.", component: AddressDetails },
        { id: 7, name: "Review", title: "Review and submit", description: "Check everything before you submit.", component: Confirmation },
    ];

    // Highest step reached, so finished steps can be reopened from the progress bar.
    const [furthestStep, setFurthestStep] = useState(1);
    const [errors, setErrors] = useState({});
    const headingRef = useRef(null);

    const updateFormData = (newData) => {
        setFormData(prev => ({ ...prev, ...newData }));
        // An edited field stops showing its old error.
        setErrors(prev => {
            const next = { ...prev };
            for (const key of Object.keys(newData)) delete next[key];
            return next;
        });
    };

    // Start each step at its top, with focus on its heading.
    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) { firstRender.current = false; return; }
        window.scrollTo({ top: 0 });
        headingRef.current?.focus({ preventScroll: true });
    }, [currentStep]);

    const checkStep = (step) => {
        const found = validateStep(step, formData);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (!first) return true;
        // Wait for the messages to render, then take the student to the first one on the page.
        setTimeout(() => {
            const field = document.querySelector(Object.keys(found).map((k) => `#field-${k}`).join(","));
            if (!field) { toast.error(found[first]); return; }
            field.scrollIntoView({ block: "center" });
            field.querySelector("input, select")?.focus({ preventScroll: true });
        }, 0);
        return false;
    };

    const goToStep = (step) => {
        setErrors({});
        setCurrentStep(step);
    };

    const handleNext = () => {
        if (!checkStep(currentStep)) return;
        const next = Math.min(currentStep + 1, steps.length);
        setFurthestStep(prev => Math.max(prev, next));
        goToStep(next);
    };

    // Jumping ahead still checks every step in between.
    const handleStepClick = (step) => {
        for (let s = currentStep; s < step; s++) {
            if (Object.keys(validateStep(s, formData)).length > 0) {
                if (s === currentStep) checkStep(s);
                else goToStep(s);
                return;
            }
        }
        goToStep(step);
    };

    const handleSubmit = async () => {
        // Going back can undo an earlier answer, so check every step again.
        const incomplete = steps.find((s) => Object.keys(validateStep(s.id, formData)).length > 0);
        if (incomplete) {
            goToStep(incomplete.id);
            setErrors(validateStep(incomplete.id, formData));
            toast.error(`Please complete "${incomplete.title}" first.`);
            return;
        }

        setLoading(true);
        try {
            // Prepare form data for submission
            let submissionData = { ...formData };

            const response = await fetch("/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(submissionData)
            });

            if (response.ok) {
                // Generate password pattern for display
                const last4Digits = formData.phoneNumber.slice(-4);
                const passwordPattern = `${formData.username}${last4Digits}`;
                setGeneratedPassword(passwordPattern);
                setShowSuccessDialog(true);
                toast.success("Registration Successful!");
            } else {
                const error = await response.json();
                // Handle structured error responses
                if (error.errorType === "PROJECT_FULL") {
                    toast.error(`${error.message}\n${error.suggestion}`, {
                        duration: 5000, // Show longer for important messages
                    });
                } else if (error.errorType === "CLUB_FULL") {
                    toast.error(`Club Full: ${error.message}\n${error.suggestion}`, {
                        duration: 5000,
                    });
                } else {
                    const message = error.message || "Registration failed";
                    toast.error(message);
                    // Already registered: go back to the field that needs changing.
                    if (response.status === 409) {
                        setCurrentStep(4);
                        setErrors({ [/phone/i.test(message) ? "phoneNumber" : "username"]: message });
                    }
                }
            }
        } catch (error) {
            console.error("Registration error:", error);
            toast.error("An error occurred during registration");
        } finally {
            setLoading(false);
        }
    };

    const step = steps[currentStep - 1];
    const CurrentStepComponent = step.component;

    const header = (
        <header className="border-b border-t-[3px] border-b-gray-200 border-t-brand bg-white">
            <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
                <Link href="/" className="flex min-w-0 items-center gap-2.5">
                    <SamamLogo className="h-9 w-9" />
                    <span className="text-xl font-extrabold tracking-tight text-gray-900">SAMAM</span>
                    <span className="hidden border-l border-gray-200 pl-2.5 text-xs font-semibold text-gray-500 sm:inline">Student Activity Center</span>
                </Link>
                <p className="text-sm text-gray-600">
                    <span className="hidden sm:inline">Already registered? </span>
                    <Link href="/auth/login" className="font-semibold text-brand hover:underline">Sign in</Link>
                </p>
            </div>
        </header>
    );

    const footer = (
        <footer className="px-4 py-6 text-center text-xs text-gray-500">
            © {new Date().getFullYear()} KL University SAC Activities. All Rights Reserved. Designed and Developed by{" "}
            <a href="https://sac.kluniversity.in/" target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-700 hover:text-brand hover:underline">Student Activity Center (SAC)</a>
        </footer>
    );

    // Show loading while checking registration status
    if (checkingStatus) {
        return (
            <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-gray-50">
                <Spinner className="size-8 text-brand" />
                <p className="text-sm text-gray-600">Checking registration status...</p>
            </div>
        );
    }

    // Show message if registrations are disabled
    if (registrationsEnabled === false) {
        return (
            <div className="flex min-h-dvh flex-col bg-gray-50">
                {header}
                <main className="flex flex-1 items-center justify-center px-4 py-10">
                    <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-red-800"><FiLock size={24} aria-hidden /></span>
                        <h1 className="mt-4 text-xl font-bold text-gray-900">Registrations are closed</h1>
                        <p className="mt-2 text-sm text-gray-600">
                            Please wait for further notice from the SAC Activities team.
                        </p>
                        <div className="mt-6 space-y-2">
                            <Button className="h-11 w-full" onClick={() => router.push('/auth/login')}>Go to sign in</Button>
                            <Button variant="outline" className="h-11 w-full" onClick={() => window.location.reload()}>Check again</Button>
                        </div>
                    </div>
                </main>
                {footer}
            </div>
        );
    }

    return (
        <div className="flex min-h-dvh flex-col bg-gray-50">
            {header}

            <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
                <nav aria-label="Registration progress">
                    <div className="sm:hidden">
                        <div className="flex justify-between text-xs font-medium text-gray-600">
                            <span>Step {currentStep} of {steps.length}</span>
                            <span>{currentStep < steps.length ? `Next: ${steps[currentStep].name}` : "Last step"}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
                            <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(currentStep / steps.length) * 100}%` }} />
                        </div>
                    </div>
                    <ol className="hidden gap-2 sm:grid sm:grid-cols-7">
                        {steps.map((s) => {
                            const active = s.id === currentStep;
                            const done = s.id < furthestStep && !active;
                            return (
                                <li key={s.id}>
                                    <button
                                        type="button"
                                        disabled={s.id > furthestStep || active}
                                        aria-current={active ? "step" : undefined}
                                        onClick={() => handleStepClick(s.id)}
                                        className={`w-full border-t-[3px] pt-2 text-left text-xs font-semibold transition-colors ${
                                            active ? "border-brand text-brand" : done ? "border-brand/40 text-gray-700 hover:text-brand" : "border-gray-200 text-gray-500 enabled:hover:text-brand"
                                        }`}
                                    >
                                        <span className="flex items-center gap-1">
                                            {done ? <FiCheck size={13} aria-label="Done" /> : `${s.id}.`} {s.name}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </nav>

                <form
                    noValidate
                    className="mt-6"
                    onSubmit={(e) => { e.preventDefault(); if (currentStep < steps.length) handleNext(); else handleSubmit(); }}
                >
                    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-8">
                        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-gray-900 outline-none">{step.title}</h1>
                        <p className="mb-6 mt-1 text-sm text-gray-500">{step.description}</p>
                        <CurrentStepComponent formData={formData} updateFormData={updateFormData} errors={errors} goToStep={goToStep} />
                    </div>

                    <div className="sticky bottom-0 -mx-4 mt-4 flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
                        <Button type="button" variant="outline" className="h-11 px-5" disabled={currentStep === 1 || loading} onClick={() => goToStep(currentStep - 1)}>
                            <FiArrowLeft aria-hidden /> Back
                        </Button>
                        <Button type="submit" className="h-11 px-6" disabled={loading}>
                            {currentStep < steps.length
                                ? <>Next <FiArrowRight aria-hidden /></>
                                : loading ? <><Spinner className="size-4" /> Submitting...</> : "Submit registration"}
                        </Button>
                    </div>
                </form>
            </main>
            {footer}

            {/* Success Dialog */}
            <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-center text-xl">
                            Registration successful
                        </DialogTitle>
                        <DialogDescription className="text-center text-gray-600">
                            Welcome to KL University SAC Activities
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="text-center">
                            <p className="text-sm text-gray-700 mb-2">
                                Your registration has been completed successfully. You can now access your dashboard.
                            </p>
                        </div>

                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                            <h4 className="text-sm font-semibold text-gray-900 mb-2">Your sign-in details</h4>
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Username:</span>
                                    <span className="font-mono font-medium text-gray-900">{formData.username}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Password:</span>
                                    <span className="font-mono font-medium text-gray-900">{generatedPassword}</span>
                                </div>
                            </div>
                            <p className="text-xs text-gray-500 mt-2">
                                Password = Username + Last 4 digits of phone number
                            </p>
                        </div>

                        <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
                            <p className="text-xs text-yellow-800">
                                Check your email for confirmation and additional details about your club activities.
                            </p>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <Button
                                onClick={() => router.push("/auth/login")}
                                className="h-11 flex-1"
                            >
                                Go to sign in
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
