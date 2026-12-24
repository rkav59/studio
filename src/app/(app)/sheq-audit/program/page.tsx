import SheqAuditPage from "../page";

export default async function AuditProgramPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const from = Number(params.from), to = Number(params.to);
  const dashboardPeriod = Number.isFinite(new Date(from).getTime()) &&
    Number.isFinite(new Date(to).getTime()) && from > 0 && to >= from ? { from, to } : undefined;
  return <SheqAuditPage recordView="program" dashboardPeriod={dashboardPeriod} />;
}
