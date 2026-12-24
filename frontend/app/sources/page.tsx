import type { Metadata } from "next";
import { BilingualTitle, Page } from "../../components/Page";
import { SourceList } from "../../components/SourceList";

export const metadata: Metadata = { title: "Sources officielles" };

export default function SourcesPage() {
  return (
    <Page>
      <BilingualTitle fr="Sources officielles" ar="المصادر الرسمية" />
      <p className="mt-5 max-w-[60ch] text-gris">
        Les réponses viennent uniquement des documents importés depuis ces sites.
      </p>
      <SourceList />
    </Page>
  );
}
