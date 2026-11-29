import { BackButton } from "@/components/ui/back-button";
import { PageHeading } from "@/components/ui/page-heading";
import Link from "next/link";

/** Clinical data entry is deliberately unavailable pending a verified, separately authorised workflow. */
export default function MedicalRecordsRestrictedPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6" role="main">
      <PageHeading className="">Medical records temporarily restricted</PageHeading>
      <p>To protect employee confidentiality, clinical test results and medical record editing are unavailable while the occupational health privacy controls are being upgraded.</p>
      <p>Existing records have not been deleted. Contact your organisation's authorised occupational health provider for clinical records and fitness-for-work assessments.</p>
      <BackButton href="/health-monitoring" label="Back to Health Monitoring" />
    </main>
  );
}

