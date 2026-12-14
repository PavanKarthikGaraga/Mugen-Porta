"use client";
import SamamControlHeader from "@/app/components/admin/samam/SamamControlHeader";
import SamamStudentsClient from "@/app/components/admin/samam/SamamStudentsClient";

const TABS = ["overview", "students", "activities", "submissions", "completed"];

export default function CouncilSamamStudentsPage() {
  return (
    <div className="max-w-[1400px] mx-auto">
      <SamamControlHeader basePath="/dashboard/council/samam" tabs={TABS} />
      <div className="bg-white rounded-md border border-gray-200 shadow-sm p-6">
        <SamamStudentsClient role="council" />
      </div>
    </div>
  );
}
