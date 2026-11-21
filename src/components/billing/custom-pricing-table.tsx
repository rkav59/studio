
"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export function CustomPricingTable() {

    return (
        <Card>
            <CardHeader>
                <CardTitle>Workspace access</CardTitle>
            </CardHeader>
            <CardContent>
                <CardDescription>
                    Your account and role determine which workspace features you can use.
                </CardDescription>
            </CardContent>
        </Card>
    );
}
