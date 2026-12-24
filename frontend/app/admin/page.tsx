import type { Metadata } from "next";
import { AdminPanel } from "../../components/AdminPanel";
import { BilingualTitle, Page } from "../../components/Page";

export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false },
};

export default function AdminPage() {
  return (
    <Page>
      <BilingualTitle fr="Administration" ar="الإدارة" />
      <AdminPanel />
    </Page>
  );
}
