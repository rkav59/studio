import { OnlineMeetingDetail } from "@/components/she-meetings/online-meetings";

export default async function OnlineMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OnlineMeetingDetail id={id} />;
}
