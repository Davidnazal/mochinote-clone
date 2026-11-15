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
    const groqApiKey = Deno.env.get("GROQ_API_KEY") || "";

    const body = await req.json();
    const meeting_id = body.meeting_id;
    const is_chunk = Boolean(body.is_chunk);
    const chunk_index = body.chunk_index || 1;
    const skip_device_reset = Boolean(body.skip_device_reset);
    const duration_seconds =
      typeof body.duration_seconds === "number" && body.duration_seconds > 0
        ? Math.round(body.duration_seconds)
        : undefined;
    if (!meeting_id) {
      throw new Error("meeting_id is required");
    }

    let incomingTranscript = (body.transcript_direct || body.text || "").trim();

    // 1. Process Audio with Groq Whisper if audio_base64 provided
    if (body.audio_base64 && groqApiKey) {
      const binaryString = atob(body.audio_base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const mimeType = body.audio_mime_type || "audio/wav";
      const fileName = body.audio_filename || "audio.wav";

      const formData = new FormData();
      const audioBlob = new Blob([bytes], { type: mimeType });
      formData.append("file", audioBlob, fileName);
      formData.append("model", "whisper-large-v3");
      formData.append("language", "id");
      formData.append("response_format", "text");
      // Parameter optimasi berdasarkan rekomendasi jurnal Fathony et al. (ELKOM 2025):
      formData.append("temperature", "0");
      formData.append(
        "prompt",
        "Transkrip percakapan rapat, daily standup, notulensi proyek teknologi, IoT, dan koordinasi tim dalam Bahasa Indonesia formal maupun kasual."
      );

      const whisperRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: formData,
      });

      if (whisperRes.ok) {
        incomingTranscript = (await whisperRes.text()).trim();
      } else {
        console.warn("Groq Whisper API warning:", await whisperRes.text());
      }
    }

    // Fetch existing transcript accumulated in the database (from previous 30s chunks)
    const { data: existingMeeting } = await supabaseClient
      .from("meetings")
      .select("transcript")
      .eq("id", meeting_id)
      .maybeSingle();

    const prevTranscript = (existingMeeting?.transcript || "").trim();
    const combinedTranscript = [prevTranscript, incomingTranscript]
      .filter(Boolean)
      .join("\n");

    // If this is a 30-second live chunk (is_chunk === true), append transcript & keep recording!
    if (is_chunk) {
      await supabaseClient
        .from("meetings")
        .update({ transcript: combinedTranscript })
        .eq("id", meeting_id);

      return new Response(
        JSON.stringify({
          meeting_id,
          chunk_index,
          status: "recording",
          transcript_chunk: incomingTranscript,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        }
      );
    }

    const transcript = combinedTranscript;
    // Strip the default start-meeting placeholder to check if actual conversation exists
    const cleanedSpeechTranscript = transcript
      .replace("[00:01] Sesi standup dimulai. Mochi aktif merekam percakapan.", "")
      .trim();

    let parsedResult = {
      summary: cleanedSpeechTranscript
        ? "Ringkasan rapat sedang diproses atau belum tersedia."
        : "Tidak ada suara percakapan yang terdeteksi pada sesi rapat ini.",
      sentiment: "Netral",
      urgency: "Normal",
      decisions: [] as string[],
      action_items: [] as { task: string; assignee: string }[],
    };

    // 2. Call Groq LLaMA 3 for Structured Summarization if API key & speech transcript are available
    if (groqApiKey && cleanedSpeechTranscript) {
      try {
        const prompt = `Kamu adalah asisten notulensi rapat cerdas. Analisis transkrip percakapan rapat berikut dan hasilkan JSON persis dalam format:
{
  "summary": "ringkasan eksekutif 2-3 paragraf dalam Bahasa Indonesia",
  "sentiment": "Produktif",
  "urgency": "Normal",
  "decisions": ["keputusan 1", "keputusan 2"],
  "action_items": [
    { "task": "deskripsi tugas", "assignee": "nama orang" }
  ]
}

Aturan Penanganan:
- Analisis transkrip secara objektif.
- Jika terdapat kata atau frasa repetitif abnormal (looping hallucination) akibat kebisingan mikrofon atau periode hening, abaikan anomali tersebut dan fokus pada esensi percakapan manusia yang valid.

Transkrip:
${cleanedSpeechTranscript}`;

        const llamaRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: prompt }],
            response_format: { type: "json_object" },
          }),
        });

        if (llamaRes.ok) {
          const llamaJson = await llamaRes.json();
          const content = llamaJson.choices?.[0]?.message?.content;
          if (content) {
            parsedResult = JSON.parse(content);
          }
        }
      } catch (e) {
        console.warn("Groq LLaMA parsing fallback to default template:", e);
      }
    }

    // 3. Update Database in Supabase
    // Update meeting row
    const meetingUpdatePayload: Record<string, unknown> = {
      summary: parsedResult.summary,
      sentiment: parsedResult.sentiment || "Produktif",
      urgency: parsedResult.urgency || "Normal",
      transcript,
      status: "completed",
      ended_at: new Date().toISOString(),
    };
    if (duration_seconds !== undefined) {
      meetingUpdatePayload.duration_seconds = duration_seconds;
    }

    const { error: mError } = await supabaseClient
      .from("meetings")
      .update(meetingUpdatePayload)
      .eq("id", meeting_id);

    if (mError) throw mError;

    // Insert Decisions
    if (parsedResult.decisions && parsedResult.decisions.length > 0) {
      const decisionRows = parsedResult.decisions.map((d: string) => ({
        meeting_id,
        content: d,
      }));
      await supabaseClient.from("decisions").insert(decisionRows);
    }

    // Insert Action Items
    if (parsedResult.action_items && parsedResult.action_items.length > 0) {
      const actionRows = parsedResult.action_items.map((a: any) => ({
        meeting_id,
        task: a.task,
        assignee: a.assignee || "Unassigned",
        is_completed: false,
      }));
      await supabaseClient.from("action_items").insert(actionRows);
    }

    // Reset device state to idle only for hardware / live sessions
    if (!skip_device_reset) {
      await supabaseClient
        .from("device_status")
        .update({
          state: "idle",
          active_meeting_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", "mochi-01");
    }

    return new Response(
      JSON.stringify({
        meeting_id,
        status: "completed",
        decisions_count: parsedResult.decisions?.length || 0,
        action_items_count: parsedResult.action_items?.length || 0,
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
