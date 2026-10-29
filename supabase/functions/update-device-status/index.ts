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
    const state = body.state || "idle";
    const wifi_rssi = typeof body.wifi_rssi === "number" ? body.wifi_rssi : -60;

    const { error } = await supabaseClient
      .from("device_status")
      .update({
        state,
        wifi_rssi,
        is_online: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", "mochi-01");

    if (error) throw error;

    return new Response(JSON.stringify({ status: "ok", state, wifi_rssi }), {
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
