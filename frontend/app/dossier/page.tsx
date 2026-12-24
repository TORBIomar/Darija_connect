import type { Metadata } from "next";
import { DossierBuilder } from "../../components/DossierBuilder";
import { BilingualTitle, Page } from "../../components/Page";

export const metadata: Metadata = { title: "Préparer un dossier" };

export default function DossierPage() {
  return (
    <Page>
      <BilingualTitle fr="Préparer un dossier" ar="إعداد ملف" />
      <DossierBuilder />
    </Page>
  );
}
