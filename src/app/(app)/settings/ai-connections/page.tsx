import { AiConnections } from "@/components/ai-recommendations/ai-connections";
import { PageHeading } from "@/components/ui/page-heading";
import Link from "next/link";
export default function ConnectionsPage() { return <div className="mx-auto max-w-4xl space-y-6"><Link href="/settings" className="inline-flex min-h-11 items-center text-primary underline">Back to Settings</Link><PageHeading>AI connections</PageHeading><AiConnections /></div>; }
