"use client";
import { Mimo } from "@/components/layout/mimo";
import { useAuth } from "@/contexts/auth-context";
export default function MimoPage(){const {user,userProfile}=useAuth();return <div className="flex h-[calc(100dvh-10rem)] min-h-[330px] sm:h-[calc(100dvh-9rem)] min-w-0 flex-col"><Mimo key={user?.uid+":"+userProfile?.organizationId} name={userProfile?.displayName||user?.displayName} fullPage/></div>;}
