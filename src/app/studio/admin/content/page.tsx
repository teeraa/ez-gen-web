import { HomeContent } from "@/components/admin/home-content";

export const metadata = { title: "จัดการเนื้อหา — Story Flow" };

// Admin only: the API refuses every call from other roles and the page then says so.
export default function AdminHomePage() {
  return <HomeContent />;
}
