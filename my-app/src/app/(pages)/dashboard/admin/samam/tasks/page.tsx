"use client";
import SamamControlHeader from "@/app/components/admin/samam/SamamControlHeader";
import TasksManager from "@/app/components/samam-tasks/TasksManager";

const TABS = ["overview", "students", "activities", "tasks", "submissions", "completed", "notifications", "settings"];

export default function AdminSamamTasksPage() {
  return (
    <div className="max-w-[1400px] mx-auto">
      <SamamControlHeader basePath="/dashboard/admin/samam" tabs={TABS} />
      <div className="bg-white rounded-md border border-gray-200 shadow-sm p-4 sm:p-6">
        <TasksManager />
      </div>
    </div>
  );
}
