"use client";

import { useQuery } from "@tanstack/react-query";
import { Box, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from "@mui/material";

type NewsItem = { title: string; url: string; date: string; source: string; sourceCountry: string };
type NewsFeed = { global: NewsItem[]; local: NewsItem[]; globalError: boolean; localError: boolean; updatedAt: string };

async function loadNews(): Promise<NewsFeed> {
  const response = await fetch("/api/news");
  if (!response.ok) throw new Error("News is temporarily unavailable.");
  return response.json() as Promise<NewsFeed>;
}

function NewsList({ items, failed }: { items: NewsItem[]; failed: boolean }) {
  if (!items.length) return <Typography variant="body2" color="text.secondary">{failed ? "This feed is temporarily unavailable." : "No matching reports in the past seven days."}</Typography>;
  return <Stack component="ul" spacing={1.5} sx={{ listStyle: "none", p: 0, m: 0 }}>
    {items.map(item => <Box component="li" key={item.url} sx={{ borderBottom: "1px solid #EEF1F5", pb: 1.5, minWidth: 0 }}>
      <Typography component="a" href={item.url} target="_blank" rel="noopener noreferrer" sx={{ display: "block", color: "text.primary", fontWeight: 650, fontSize: 14, lineHeight: 1.4, textDecoration: "none", overflowWrap: "anywhere", '&:hover': { color: "primary.main", textDecoration: "underline" }, '&:focus-visible': { outline: "2px solid", outlineColor: "primary.main" } }}>{item.title}</Typography>
      <Typography variant="caption" color="text.secondary">{item.source} � {new Date(item.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</Typography>
    </Box>)}
  </Stack>;
}

export function SheNews() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({ queryKey: ["she-news"], queryFn: loadNews, staleTime: 60 * 60 * 1000, retry: 1 });
  return <Card sx={{ borderRadius: "16px", bgcolor: "#fff", boxShadow: "0 7px 32px rgba(37,64,97,0.055)" }}>
    <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "flex-start", sm: "center" }} gap={1} sx={{ mb: 2 }}>
        <Box><Typography variant="h6">SHE news and events</Typography><Typography variant="body2" color="text.secondary">Recent reporting on health, safety and environmental issues.</Typography></Box>
        <Button size="small" disabled={isFetching} onClick={() => void refetch()}>Refresh news</Button>
      </Stack>
      {isLoading ? <Stack direction="row" alignItems="center" gap={2} role="status"><CircularProgress size={20} /><Typography variant="body2">Loading news.</Typography></Stack>
      : isError ? <Typography variant="body2" color="text.secondary">News is temporarily unavailable. Try refreshing.</Typography>
      : <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 3 }}>
          <Box component="section" aria-label="Zimbabwe news"><Chip label="Zimbabwe" size="small" sx={{ mb: 2 }} /><NewsList items={data?.local ?? []} failed={!!data?.localError} /></Box>
          <Box component="section" aria-label="Global news"><Chip label="Global" size="small" sx={{ mb: 2 }} /><NewsList items={data?.global ?? []} failed={!!data?.globalError} /></Box>
        </Box>}
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>Headlines via <a href="https://gnews.io/" target="_blank" rel="noopener noreferrer">GNews</a>. Free plan results may be delayed. Open the original source to verify details; this feed is not an emergency alert service.</Typography>
    </CardContent>
  </Card>;
}

