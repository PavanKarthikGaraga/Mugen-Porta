"use client";
import SamamControlHeader from "@/app/components/admin/samam/SamamControlHeader";
import SamamStudentsClient from "@/app/components/admin/samam/SamamStudentsClient";

const TABS = ["overview", "students", "activities", "tasks", "submissions", "completed", "notifications", "settings"];

export default function AdminSamamStudentsPage() {
  return (
    <div className="max-w-[1400px] mx-auto">
      <SamamControlHeader basePath="/dashboard/admin/samam" tabs={TABS} />
      <div className="bg-white rounded-md border border-gray-200 shadow-sm p-6">
        <SamamStudentsClient role="admin" />
      </div>
    </div>
  );
}
