"use client";
import { PageHeading } from "@/components/ui/page-heading";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription as UiAlertDescription, AlertTitle as UiAlertTitle } from "@/components/ui/alert";
import { ArrowLeft, AlertCircle, FileText, Landmark, Tag, BookOpen, Search, ShieldAlert } from "lucide-react";
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { doc, getDoc } from "@/lib/supabase/records";
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, GenerateLegalRegisterOutput, LegalRegisterItem } from '@/lib/types';
import { generateLegalRegister } from '@/ai/client';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';

const USER_PROFILES_COLLECTION = 'userProfiles';

const isUserCancellation = (error: unknown): boolean => {
  const values: string[] = [];
  if (typeof error === "string") {
    values.push(error);
  } else if (error && typeof error === "object") {
    const details = error as Record<string, unknown>;
    for (const key of ["name", "code", "message", "reason", "type"]) {
      if (typeof details[key] === "string") values.push(details[key] as string);
    }
  }

  const normalized = values.map((value) =>
    value.trim().toLowerCase().replace(/[_-]+/g, " "),
  );
  const knownCancellationValues = new Set([
    "aborterror",
    "abort err",
    "cancel",
    "cancelled",
    "canceled",
    "user cancel",
    "user cancelled",
    "user canceled",
    "user rejected",
    "user declined",
    "user denied",
    "confirmation cancelled",
    "confirmation canceled",
    "confirmation rejected",
    "confirmation declined",
    "confirmation discarded",
    "confirmation dismissed",
    "review discarded",
    "review dismissed",
    "user dismissed",
    "request cancelled",
    "request canceled",
    "action cancelled",
    "action canceled",
    "discarded",
    "discarded by user",
  ]);

  if (normalized.some((value) => knownCancellationValues.has(value))) return true;

  const message = normalized.join(" ");
  const outcome = "cancel(?:led|ed|lation)?|dismiss(?:ed|al)?|reject(?:ed|ion)?|declin(?:ed|ation)?|discard(?:ed)?|den(?:ied|ial|y)";
  return (
    new RegExp(
      `\\b(?:user|confirmation|approval|request|action|draft|review)\\b.{0,50}\\b(?:${outcome})\\b`,
      "i",
    ).test(message) ||
    new RegExp(
      `\\b(?:${outcome})\\b.{0,50}\\b(?:by user|by the user|user|confirmation|approval|draft|review)\\b`,
      "i",
    ).test(message)
  );
};

const highlightText = (text: string, highlight: string) => {
  if (!highlight.trim()) {
    return text;
  }
  const regex = new RegExp(`(${highlight})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <span key={i} className="bg-yellow-200 dark:bg-yellow-700 font-bold">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  );
};


export default function LegalRegisterPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [legalRegister, setLegalRegister] = useState<GenerateLegalRegisterOutput | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingRegister, setIsLoadingRegister] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (user?.uid) {
      const fetchUserProfile = async () => {
        setIsLoadingProfile(true);
        setError(null);
        try {
          const userProfileRef = doc(db, USER_PROFILES_COLLECTION, user.uid);
          const docSnap = await getDoc(userProfileRef);
          if (docSnap.exists()) {
            setUserProfile({ id: docSnap.id, ...docSnap.data() } as UserProfile);
          } else {
            setError("User profile not found. Please ensure your country is set in your profile (re-signup might be needed if country was not captured).");
            toast({ title: "Profile Error", description: "User profile or country information missing.", variant: "destructive" });
          }
        } catch (e) {
          console.error("Error fetching user profile:", e);
          setError("Failed to load user profile.");
          toast({ title: "Error", description: "Could not load user profile.", variant: "destructive" });
        }
        setIsLoadingProfile(false);
      };
      fetchUserProfile();
    } else {
      setIsLoadingProfile(false);
    }
  }, [user?.uid, toast]);

  const fetchLegalRegister = async () => {
    if (!userProfile?.country) {
      setError("Country information is missing from your profile. Cannot generate legal register.");
      toast({ title: "Missing Information", description: "Country is required to generate the legal register.", variant: "destructive" });
      return;
    }
    setIsLoadingRegister(true);
    setError(null);
    try {
      const result = await generateLegalRegister({ country: userProfile.country });
      setLegalRegister(result);
    } catch (e) {
      if (isUserCancellation(e)) {
        setError(null);
      } else {
        console.error("Error generating legal register:", e);
        setError("Failed to generate legal register. The AI service might be temporarily unavailable or encountered an issue.");
        toast({ title: "Generation Failed", description: "Could not generate the legal register.", variant: "destructive" });
      }
    } finally {
      setIsLoadingRegister(false);
    }
  };

  useEffect(() => {
    if (userProfile?.country && !legalRegister && !isLoadingRegister && !error && !isLoadingProfile) {
      fetchLegalRegister();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile, isLoadingProfile]);
  
  const filteredLegalItems = useMemo(() => {
    if (!legalRegister?.legalItems) return [];
    if (!searchTerm.trim()) return legalRegister.legalItems;
    
    const lowercasedTerm = searchTerm.toLowerCase();
    
    return legalRegister.legalItems.filter(item => 
      item.title.toLowerCase().includes(lowercasedTerm) ||
      item.summary.toLowerCase().includes(lowercasedTerm) ||
      item.relevanceToSheq.toLowerCase().includes(lowercasedTerm) ||
      (item.keywords && item.keywords.some(kw => kw.toLowerCase().includes(lowercasedTerm)))
    );
  }, [legalRegister, searchTerm]);

  const renderLegalItem = (item: LegalRegisterItem) => (
    <Card key={item.title} className="shadow-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold text-primary flex items-center gap-2">
          <FileText className="h-5 w-5" /> {highlightText(item.title, searchTerm)}
        </CardTitle>
        <CardDescription className="text-xs">
          <strong>Type:</strong> {item.type}
          {item.issuingBody && <> | <strong>Issuing Body:</strong> {item.issuingBody}</>}
          {item.jurisdiction && <> | <strong>Jurisdiction:</strong> {item.jurisdiction}</>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div>
          <p className="font-medium text-muted-foreground">Summary:</p>
          <p className="whitespace-pre-wrap text-xs">{highlightText(item.summary, searchTerm)}</p>
        </div>
        <div>
          <p className="font-medium text-muted-foreground">Relevance to SHEQ:</p>
          <p className="whitespace-pre-wrap text-xs">{highlightText(item.relevanceToSheq, searchTerm)}</p>
        </div>
        {item.keywords && item.keywords.length > 0 && (
          <div>
            <p className="font-medium text-muted-foreground">Keywords:</p>
            <div className="flex flex-wrap gap-1 mt-1">
              {item.keywords.map(kw => <span key={kw} className="text-xs bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-full">{highlightText(kw, searchTerm)}</span>)}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (isLoadingProfile) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <PageLoadingSkeleton />
        <p className="mt-4 text-muted-foreground">Loading user profile...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 gap-4 print-hide">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button variant="outline" size="icon" onClick={() => router.push('/risk-management')} aria-label="Back to Risk Management">
            <ArrowLeft className="h-4 w-4" />
            </Button>
            <PageHeading className="flex items-center gap-2">
            SHEQ Legal Register
            </PageHeading>
        </div>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Country-Specific Legal Requirements</CardTitle>
          <CardDescription>
            AI-generated list of potential SHEQ legal and regulatory items for {userProfile?.country || "your country"}.
            {userProfile?.country ? ` This list is tailored for ${userProfile.country}.` : " Country not found in profile."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && !isLoadingRegister && (
            <Alert variant="destructive" className="mb-4 print-hide">
              <AlertCircle className="h-4 w-4" />
              <UiAlertTitle>Error</UiAlertTitle>
              <UiAlertDescription>{error}</UiAlertDescription>
            </Alert>
          )}

          {isLoadingRegister && (
            <div className="flex flex-col items-center justify-center py-8">
              <PageLoadingSkeleton />
              <p className="mt-3 text-muted-foreground">Generating legal register for {userProfile?.country}... This may take a moment.</p>
            </div>
          )}

          {!isLoadingRegister && legalRegister && (
            <>
              <Alert variant="info" className="mb-6 print-hide">
                <ShieldAlert className="h-4 w-4" />
                <UiAlertTitle>Important Disclaimer</UiAlertTitle>
                <UiAlertDescription>{legalRegister.disclaimer}</UiAlertDescription>
              </Alert>

              <div className="relative mb-4">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Highlight keywords (e.g., risk, hazard, noise)..."
                  className="pl-8 w-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              
              <ScrollArea className="h-[60vh] -mx-6 px-6">
                <div className="space-y-4 pr-4">
                  {filteredLegalItems.length > 0 ? (
                    filteredLegalItems.map(renderLegalItem)
                  ) : (
                    <p className="text-muted-foreground text-center py-4">
                        {searchTerm ? 'No matching legal items found.' : 'No specific legal items were identified by the AI.'}
                    </p>
                  )}
                </div>
              </ScrollArea>
              <div className="mt-4 text-center print-hide">
                <Button onClick={fetchLegalRegister} disabled={isLoadingRegister || !userProfile?.country} variant="default">
                  {isLoadingRegister && <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />}
                  {legalRegister.legalItems.length > 0 ? 'Refresh Register' : 'Generate Register'}
                </Button>
              </div>
            </>
          )}
          {!isLoadingProfile && !userProfile?.country && !isLoadingRegister && !legalRegister && (
            <div className="text-muted-foreground text-center py-4 print-hide">
              <p className="mb-2">Please set your country in your user profile to generate a legal register.</p>
              <Button onClick={() => router.push('/user-profile')} variant="secondary">Go to Profile</Button>
            </div>
           )}
           {!isLoadingProfile && userProfile?.country && !isLoadingRegister && !legalRegister && (
             <div className="text-center py-4 print-hide">
                <Button onClick={fetchLegalRegister} disabled={isLoadingRegister} variant="default">
                    {error ? "Retry Legal Register" : `Generate Legal Register for ${userProfile.country}`}
                </Button>
             </div>
           )}
        </CardContent>
      </Card>
    </div>
  );
}

