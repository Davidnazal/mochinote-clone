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

    const body = await req.json();
    const meeting_id = body.meeting_id;
    if (!meeting_id) {
      throw new Error("meeting_id is required");
    }

    const nowIso = new Date().toISOString();

    // 1. Fetch meeting started_at
    const { data: meeting, error: fError } = await supabaseClient
      .from("meetings")
      .select("started_at")
      .eq("id", meeting_id)
      .single();

    if (fError) throw fError;

    const startedAtMs = new Date(meeting.started_at).getTime();
    const durationSeconds = Math.max(1, Math.floor((Date.now() - startedAtMs) / 1000));

    // 2. Update meeting status to 'processing'
    const { error: mError } = await supabaseClient
      .from("meetings")
      .update({
        status: "processing",
        ended_at: nowIso,
        duration_seconds: durationSeconds,
      })
      .eq("id", meeting_id);

    if (mError) throw mError;

    // 3. Update device status state to 'processing'
    const { error: dError } = await supabaseClient
      .from("device_status")
      .update({
        state: "processing",
        updated_at: nowIso,
      })
      .eq("id", "mochi-01");

    if (dError) throw dError;

    return new Response(
      JSON.stringify({
        meeting_id,
        status: "processing",
        duration_seconds: durationSeconds,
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
