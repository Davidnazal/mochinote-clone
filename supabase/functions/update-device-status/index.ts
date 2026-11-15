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
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const state = body.state || "idle";
    const wifi_rssi = typeof body.wifi_rssi === "number" ? body.wifi_rssi : -60;
    const nowIso = new Date().toISOString();

    const { data: currentDevice } = await supabaseClient
      .from("device_status")
      .select("state, active_meeting_id")
      .eq("id", "mochi-01")
      .maybeSingle();

    let activeMeetingId: string | null = currentDevice?.active_meeting_id ?? null;

    // 1. Standalone ESP32 Physical Button Start:
    // If ESP32 transitions to 'listening' via heartbeat/button without an active meeting, auto-create one
    if (state === "listening" && !activeMeetingId) {
      const { data: existingRec } = await supabaseClient
        .from("meetings")
        .select("id")
        .eq("status", "recording")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingRec?.id) {
        activeMeetingId = existingRec.id;
      } else {
        const { data: newMeeting } = await supabaseClient
          .from("meetings")
          .insert({
            title: body.title || "Rekaman Alat Mochi",
            status: "recording",
            started_at: nowIso,
            transcript: "",
          })
          .select("id")
          .single();

        if (newMeeting?.id) {
          activeMeetingId = newMeeting.id;
        }
      }
    }

    // 2. Standalone ESP32 Physical Button Stop:
    // If ESP32 returns to 'idle' while an active meeting is still open, auto-finalize & summarize it
    if (state === "idle" && activeMeetingId && currentDevice?.state !== "idle") {
      const meetingToClose = activeMeetingId;
      activeMeetingId = null;

      try {
        await fetch(`${supabaseUrl}/functions/v1/ingest-audio`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            meeting_id: meetingToClose,
            is_chunk: false,
          }),
        });
      } catch (e) {
        console.warn("Auto-finalize meeting from ESP32 idle transition warning:", e);
      }
    }

    const { error } = await supabaseClient
      .from("device_status")
      .update({
        state,
        wifi_rssi,
        active_meeting_id: activeMeetingId,
        is_online: true,
        updated_at: nowIso,
      })
      .eq("id", "mochi-01");

    if (error) throw error;

    return new Response(
      JSON.stringify({
        status: "ok",
        state,
        wifi_rssi,
        active_meeting_id: activeMeetingId,
        meeting_id: activeMeetingId,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
