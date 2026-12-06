"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Button, Card, CardContent, FormControlLabel, Stack, Switch, Typography } from "@mui/material";

export function AppearanceSettings() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <Card component="section" aria-labelledby="appearance-title">
    <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography id="appearance-title" component="h2" variant="h6">Appearance</Typography>
      <Typography color="text.secondary" variant="body2" sx={{ mt: 0.5, mb: 2 }}>
        Choose a light or dark workspace. Your choice is saved on this device and applies immediately.
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
        <FormControlLabel label="Dark theme" control={<Switch
          checked={mounted && resolvedTheme === "dark"} disabled={!mounted}
          onChange={(_, dark) => setTheme(dark ? "dark" : "light")}
          inputProps={{ "aria-label": "Dark theme" }}
        />} />
        <Button type="button" variant="outlined" disabled={!mounted} aria-pressed={mounted && theme === "system"}
          onClick={() => setTheme("system")}>Use device theme</Button>
      </Stack>
      <Typography role="status" color="text.secondary" variant="body2" sx={{ mt: 1.5 }}>
        {mounted ? theme === "system" ? "Following your device’s appearance." : resolvedTheme === "dark" ? "Dark theme is on." : "Light theme is on." : "Loading appearance…"}
      </Typography>
    </CardContent>
  </Card>;
}
