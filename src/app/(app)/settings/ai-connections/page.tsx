
import { BackButton } from "@/components/ui/back-button";
import { AiConnections } from "@/components/ai-recommendations/ai-connections";
import { PageHeading } from "@/components/ui/page-heading";
import Link from "next/link";
export default function ConnectionsPage() { return <div className="mx-auto max-w-4xl space-y-6"><BackButton href="/settings" label="Back to Settings" /><PageHeading>AI connections</PageHeading><AiConnections /></div>; }
