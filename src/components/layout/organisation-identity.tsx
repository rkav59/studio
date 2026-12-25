import { Avatar, Box, Stack, Typography } from "@mui/material";
import { BusinessOutlined } from "@mui/icons-material";

export function OrganisationIdentity({ name, tagline, logo }: { name: string; tagline?: string | null; logo?: string | null }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      <Avatar
        variant="rounded"
        src={logo || undefined}
        alt=""
        aria-hidden="true"
        sx={{ width: 44, height: 44, flexShrink: 0, bgcolor: "action.selected", color: "primary.main", "& img": { objectFit: "contain" } }}
      >
        <BusinessOutlined fontSize="small" />
      </Avatar>
      <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        <Typography fontWeight={650}>{name}</Typography>
        {tagline && <Typography variant="body2" color="text.secondary">{tagline}</Typography>}
      </Box>
    </Stack>
  );
}
