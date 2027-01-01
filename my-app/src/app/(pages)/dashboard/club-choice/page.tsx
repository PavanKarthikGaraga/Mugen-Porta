import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/apiSecurity";
import { getPendingClubChoiceSafely } from "@/lib/clubChoice";
import ClubChoice from "./ClubChoice";

export const metadata = { title: "Your club this semester | KL SAC Activities Portal" };

export default async function ClubChoicePage() {
    const pending = await getPendingClubChoiceSafely(await getSessionUser());
    if (!pending) redirect("/dashboard/student");
    return <ClubChoice club={pending.club} campus={pending.campus} />;
}
