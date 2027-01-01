import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/apiSecurity";
import { getPendingClubChoiceSafely } from "@/lib/clubChoice";
import StudentShell from "./StudentShell";

// Students who still have to say whether they keep their club are sent to that
// question from every student page.
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  if (await getPendingClubChoiceSafely(await getSessionUser())) redirect("/dashboard/club-choice");
  return <StudentShell>{children}</StudentShell>;
}
