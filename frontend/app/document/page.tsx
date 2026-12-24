import type { Metadata } from "next";
import { DocumentExplainer } from "../../components/DocumentExplainer";
import { BilingualTitle, Page } from "../../components/Page";

export const metadata: Metadata = { title: "Comprendre un document" };

export default function DocumentPage() {
  return (
    <Page>
      <BilingualTitle fr="Comprendre un document" ar="فهم وثيقة" />
      <DocumentExplainer />
    </Page>
  );
}
