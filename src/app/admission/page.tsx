import type { Metadata } from "next";
import { AdmissionCatalog } from "@/components/admission/admission-catalog";

export const metadata: Metadata = { title: "Абитуриенту — СКУ им. М. Козыбаева" };

/** Каталог специальностей для абитуриентов — открыт без входа. */
export default function AdmissionPage() {
  return <AdmissionCatalog />;
}
