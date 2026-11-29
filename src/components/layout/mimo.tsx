"use client";
import * as React from "react";
import { AiConnections } from "@/components/ai-recommendations/ai-connections";
/** Kept as the layout entry point while AI execution lives in external assistants. */
export function Mimo(_props: { name?: string | null }) {
  return <div className="min-h-0 flex-1 overflow-y-auto p-4"><AiConnections /></div>;
}