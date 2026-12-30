"use client";
import SamamControlHeader from "@/app/components/admin/samam/SamamControlHeader";
import SamamStudentsClient from "@/app/components/admin/samam/SamamStudentsClient";

const TABS = ["overview", "students", "activities", "tasks", "submissions", "completed"];

export default function LeadSamamStudentsPage() {
  return (
    <div className="max-w-[1400px] mx-auto">
      <SamamControlHeader
        basePath="/dashboard/lead/samam"
        tabs={TABS}
        title="SAMAM Dashboard"
        subtitle="Manage activities, submissions, and track student achievements."
      />
      <div className="bg-white rounded-md border border-gray-200 shadow-sm p-6">
        <SamamStudentsClient role="lead" />
      </div>
    </div>
  );
}
