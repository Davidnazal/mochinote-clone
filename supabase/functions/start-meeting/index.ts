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

    let body: Record<string, any> = {};
    try {
      body = await req.json();
    } catch {
      // optional body
    }

    const title = body?.title || "Rapat Tim Mochi";
    const source = body?.source || "esp32";
    const nowIso = new Date().toISOString();

    // Reuse an existing recording session if ESP32 already created one via update-device-status within 10s
    const { data: currentDevice } = await supabaseClient
      .from("device_status")
      .select("active_meeting_id")
      .eq("id", "mochi-01")
      .maybeSingle();

    if (currentDevice?.active_meeting_id) {
      const { data: activeRow } = await supabaseClient
        .from("meetings")
        .select("id, status, started_at")
        .eq("id", currentDevice.active_meeting_id)
        .maybeSingle();

      if (
        activeRow &&
        activeRow.status === "recording" &&
        Math.abs(Date.now() - new Date(activeRow.started_at).getTime()) < 15000
      ) {
        return new Response(
          JSON.stringify({ meeting_id: activeRow.id, status: "recording" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          }
        );
      }
    }

    // 1. Create meeting with status 'recording'
    const { data: meeting, error: mError } = await supabaseClient
      .from("meetings")
      .insert({
        title,
        status: "recording",
        started_at: nowIso,
        transcript: "",
      })
      .select()
      .single();

    if (mError) throw mError;

    // 2. Set device to listening and active meeting
    // Only mark is_online = true if called by the ESP32 hardware itself (not from web)
    const deviceUpdate: Record<string, unknown> = {
      state: "listening",
      active_meeting_id: meeting.id,
    };
    if (source !== "web") {
      deviceUpdate.is_online = true;
      deviceUpdate.updated_at = nowIso;
    }

    const { error: dError } = await supabaseClient
      .from("device_status")
      .update(deviceUpdate)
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
