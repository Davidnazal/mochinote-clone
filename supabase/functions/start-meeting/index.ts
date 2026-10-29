import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    let body = {};
    try {
      body = await req.json();
    } catch {
      // optional body
    }

    const title = (body as any)?.title || "Daily Standup";
    const nowIso = new Date().toISOString();

    // 1. Create meeting with status 'recording'
    const { data: meeting, error: mError } = await supabaseClient
      .from("meetings")
      .insert({
        title,
        status: "recording",
        started_at: nowIso,
        transcript: "[00:01] Sesi standup dimulai. Mochi aktif merekam percakapan.\n",
      })
      .select()
      .single();

    if (mError) throw mError;

    // 2. Set device to listening and active meeting
    const { error: dError } = await supabaseClient
      .from("device_status")
      .update({
        state: "listening",
        active_meeting_id: meeting.id,
        is_online: true,
        updated_at: nowIso,
      })
      .eq("id", "mochi-01");

    if (dError) throw dError;

    return new Response(JSON.stringify({ meeting_id: meeting.id, status: "recording" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
