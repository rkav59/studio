import { LibraryRetrievalSettings } from '@/components/ai-recommendations/library-retrieval-settings';
import { AiStatus } from '@/components/ai-recommendations/ai-status';
import { BackButton } from '@/components/ui/back-button';
import { PageHeading } from '@/components/ui/page-heading';
export default function AiSettings() { return <div className="mx-auto min-w-0 max-w-3xl space-y-6"><BackButton href="/settings" label="Back to Settings" /><PageHeading>AI assistant</PageHeading><AiStatus /><p className="text-sm text-muted-foreground">Open Mimo from the toolbar to ask a question or upload documents. In AI forms, use Upload document beside the field to extract relevant information, then review it before applying.</p><LibraryRetrievalSettings /></div>; }
