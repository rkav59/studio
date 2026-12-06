import { NextRequest, NextResponse } from "next/server";
import { teamsIdentity, teamsDb, teamsToken, graph } from "@/lib/teams/server";
import { teamsJoinUrl } from "@/lib/teams/meeting-url";
export const runtime = "nodejs";
export async function POST(request: NextRequest, context: { params: Promise<{id:string}> }) {
  try {
    const identity = await teamsIdentity(request.headers.get("authorization"));
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"Meeting unavailable."},{status:404});
    const db = teamsDb();
    const lookup = await db.from("online_meeting_schedules").select("*").eq("id",id).eq("host_id",identity.user.id).eq("organization_id",identity.organizationId).single();
    if (lookup.error || !lookup.data) return NextResponse.json({error:"Meeting unavailable."},{status:404});
    const meeting = lookup.data;
    const { token, accountId } = await teamsToken(identity.user.id,identity.organizationId);
    if (meeting.teams_account_id && meeting.teams_account_id !== accountId) throw new Error("Reconnect the Microsoft account that originally created this meeting.");
    if (meeting.cancelled_at) {
      if (meeting.teams_meeting_id) await graph(token,"/me/onlineMeetings/"+encodeURIComponent(meeting.teams_meeting_id),"DELETE");
      const saved = await db.from("online_meeting_schedules").update({ teams_join_url:null,teams_meeting_id:null,teams_synced_version:null,teams_account_id:null }).eq("id",id).eq("version",meeting.version);
      if (saved.error) throw saved.error;
      return NextResponse.json({ cancelled:true });
    }
    if (Date.parse(meeting.ends_at) <= Date.now()) throw new Error("Ended meetings cannot be connected.");
    const created = meeting.teams_meeting_id ? { id:meeting.teams_meeting_id } : await graph(token,"/me/onlineMeetings/createOrGet","POST",{
      externalId:"sheiqpro:"+identity.organizationId+":"+id,subject:meeting.title,startDateTime:meeting.starts_at,endDateTime:meeting.ends_at,
    });
    if (typeof created?.id !== "string") throw new Error("Microsoft did not return a meeting.");
    const synced = await graph(token,"/me/onlineMeetings/"+encodeURIComponent(created.id),"PATCH",{
      subject:meeting.title,startDateTime:meeting.starts_at,endDateTime:meeting.ends_at,
      lobbyBypassSettings:{scope:"organizer",isDialInBypassEnabled:false},allowedPresenters:"organizer",
    });
    const joinUrl = teamsJoinUrl(synced?.joinWebUrl);
    if (!joinUrl) throw new Error("Microsoft did not return a valid Teams link.");
    const saved = await db.from("online_meeting_schedules").update({teams_join_url:joinUrl,teams_meeting_id:created.id,teams_account_id:accountId,teams_synced_version:meeting.version})
      .eq("id",id).eq("host_id",identity.user.id).eq("version",meeting.version).is("cancelled_at",null).select("id");
    if (saved.error || !saved.data?.length) throw new Error("The schedule changed. Refresh and sync Teams again.");
    return NextResponse.json({ connected:true },{headers:{"Cache-Control":"private, no-store"}});
  } catch (error) { return NextResponse.json({error:error instanceof Error ? error.message : "Teams meeting unavailable."},{status:409}); }
}
