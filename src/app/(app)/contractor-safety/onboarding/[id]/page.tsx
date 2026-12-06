"use client";
import { useParams } from "next/navigation";
import { ContractorOnboardingWorkspace } from "@/components/contractor-safety/contractor-onboarding";
export default function Page() { const { id } = useParams<{ id: string }>(); return <ContractorOnboardingWorkspace contractorId={id}/>; }
