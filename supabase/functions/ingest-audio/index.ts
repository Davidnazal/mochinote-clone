import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const YOUTUBE_HALLUCINATION_REGEX =
  /^(terima kasih telah menonton!?|terima kasih sudah menonton!?|subtitle oleh.*|subtitles by.*|rino jaya\.?)$/i;

function cleanWhisperSegments(whisperPayload: any): string {
  if (typeof whisperPayload === "string") {
    return whisperPayload
      .replace(/Terima kasih telah menonton!?/gi, "")
      .replace(/(?:\s*Terima kasih\.){2,}\s*$/gi, "")
      .trim();
  }

  if (Array.isArray(whisperPayload?.segments) && whisperPayload.segments.length > 0) {
    const validTexts: string[] = [];
    for (const seg of whisperPayload.segments) {
      const segText = String(seg?.text || "").trim();
      if (!segText) continue;

      const noSpeechProb = Number(seg?.no_speech_prob ?? 0);
      if (YOUTUBE_HALLUCINATION_REGEX.test(segText)) {
        continue;
      }
      // Filter isolated "Terima kasih." when Whisper is uncertain (no_speech_prob > 0.45)
      if (/^terima kasih\.?$/i.test(segText) && noSpeechProb > 0.45) {
        continue;
      }
      validTexts.push(segText);
    }
    return validTexts
      .join(" ")
      .replace(/Terima kasih telah menonton!?/gi, "")
      .replace(/(?:\s*Terima kasih\.){2,}\s*$/gi, "")
      .trim();
  }

  return String(whisperPayload?.text || "")
    .replace(/Terima kasih telah menonton!?/gi, "")
    .replace(/(?:\s*Terima kasih\.){2,}\s*$/gi, "")
    .trim();
}

function buildSummarizerInput(fullText: string, maxChars = 22000): string {
  if (fullText.length <= maxChars) return fullText;
  // Distribute 8 even segments across the entire transcript so every topic is captured
  const segmentsCount = 8;
  const segLen = Math.floor(maxChars / segmentsCount);
  const step = Math.floor((fullText.length - segLen) / (segmentsCount - 1));
  const parts: string[] = [];
  for (let i = 0; i < segmentsCount; i++) {
    const start = i * step;
    parts.push(fullText.slice(start, start + segLen));
  }
  return parts.join("\n...\n");
}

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
    let meeting_id = body.meeting_id;
    const is_chunk = Boolean(body.is_chunk);
    const chunk_index = body.chunk_index || 1;
    const skip_device_reset = Boolean(body.skip_device_reset);
    let duration_seconds =
      typeof body.duration_seconds === "number" && body.duration_seconds > 0
        ? Math.round(body.duration_seconds)
        : undefined;

    // Auto-resolve meeting_id for standalone ESP32 operation if not explicitly provided
    if (!meeting_id || meeting_id === "mochi-01") {
      const { data: devRow } = await supabaseClient
        .from("device_status")
        .select("active_meeting_id")
        .eq("id", "mochi-01")
        .maybeSingle();

      if (devRow?.active_meeting_id) {
        meeting_id = devRow.active_meeting_id;
      } else {
        const { data: recRow } = await supabaseClient
          .from("meetings")
          .select("id")
          .eq("status", "recording")
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (recRow?.id) {
          meeting_id = recRow.id;
        } else {
          const { data: createdRow } = await supabaseClient
            .from("meetings")
            .insert({
              title: "Rekaman Alat Mochi",
              status: "recording",
              started_at: new Date().toISOString(),
              transcript: "",
            })
            .select("id")
            .single();
          meeting_id = createdRow?.id;
        }
      }
    }

    if (!meeting_id) {
      throw new Error("meeting_id is required");
    }

    let incomingTranscript = (body.transcript_direct || body.text || "").trim();

    // 1. Process Audio with Groq Whisper-Large-V3-Turbo if audio_base64 provided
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
      formData.append("model", "whisper-large-v3-turbo");
      formData.append("language", "id");
      formData.append("response_format", "verbose_json");
      formData.append("temperature", "0");
      formData.append(
        "prompt",
        "Percakapan rapat, diskusi tim, dan obrolan dalam Bahasa Indonesia."
      );

      const whisperRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: formData,
      });

      if (whisperRes.ok) {
        const contentType = whisperRes.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const whisperJson = await whisperRes.json();
          incomingTranscript = cleanWhisperSegments(whisperJson);
        } else {
          incomingTranscript = cleanWhisperSegments(await whisperRes.text());
        }
      } else {
        console.warn("Groq Whisper API warning:", await whisperRes.text());
      }
    }

    // Fetch existing transcript and started_at accumulated in the database
    const { data: existingMeeting } = await supabaseClient
      .from("meetings")
      .select("transcript, started_at, duration_seconds")
      .eq("id", meeting_id)
      .maybeSingle();

    if (
      duration_seconds === undefined &&
      (!existingMeeting?.duration_seconds || existingMeeting.duration_seconds === 0) &&
      existingMeeting?.started_at
    ) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(existingMeeting.started_at).getTime()) / 1000
      );
      if (elapsedSec > 0) {
        duration_seconds = elapsedSec;
      }
    }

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

    // 2. Call Groq LLM for Structured Summarization if API key & speech transcript are available
    if (groqApiKey && cleanedSpeechTranscript) {
      const condensedForPrompt = buildSummarizerInput(cleanedSpeechTranscript, 22000);
      const prompt = `Kamu adalah notulis rapat profesional. Tugasmu adalah menyusun notulensi rapat yang LENGKAP, MENDALAM, dan DETAIL dalam Bahasa Indonesia berdasarkan transkrip berikut.

JANGAN hanya menulis "Rapat ini membahas tentang X dan Y". Kamu WAJIB menguraikan ISI PEMBAHASAN secara mendalam: apa saja poin penting yang disampaikan pembicara, latar belakang masalah, argumen/penjelasan, contoh kasus, data/angka yang disebutkan, hingga kesimpulan pada setiap topik.

Hasilkan JSON valid persis dengan struktur berikut:
{
  "summary": "Tuliskan ringkasan mendalam dengan format terstruktur berikut (gunakan baris baru \\n):\n\nRingkasan Utama:\n[1 paragraf padat yang merangkum konteks, tujuan, dan benang merah keseluruhan pembicaraan]\n\n1. [Nama Topik / Bahasan Pertama]\n- [Poin penting 1: jelaskan detail isi bahasan, alasan, contoh, atau masalah yang diungkapkan]\n- [Poin penting 2: jelaskan argumen, tanggapan, atau rincian teknis yang dibahas]\n- [Poin penting 3: jelaskan solusi atau pandangan yang disampaikan pada topik ini]\n\n2. [Nama Topik / Bahasan Kedua]\n- [Poin penting 1 beserta penjelasan detailnya]\n- [Poin penting 2 beserta penjelasan detailnya]\n\n(Buat seluruh topik yang dibahas di transkrip secara berurutan, misalnya 3 sampai 6 topik sesuai isi percakapan)",
  "sentiment": "Produktif / Kondusif / Kritis / Informatif",
  "urgency": "Low / Normal / Urgent",
  "decisions": [
    "Tuliskan kesimpulan, kesepakatan, atau poin prinsip penting secara spesifik dan jelas konteksnya"
  ],
  "action_items": [
    {
      "task": "Deskripsi tindakan atau langkah konkret yang perlu dilakukan beserta detailnya",
      "assignee": "Nama orang, peran, atau Tim terkait"
    }
  ]
}

Aturan Penting:
1. Jangan membuat ringkasan yang terlalu singkat atau terlalu umum. Setiap topik harus memiliki rincian poin-poin pembahasannya secara jelas dan konkret.
2. Abaikan pengulangan kata akibat jeda mikrofon atau kesalahan ucap, namun jangan melewatkan substansi pembicaraan.
3. Pastikan keluaran berupa objek JSON yang valid.

Transkrip Percakapan:
${condensedForPrompt}`;

      const modelsToTry = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
      for (const modelName of modelsToTry) {
        try {
          const llamaRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${groqApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: modelName,
              messages: [{ role: "user", content: prompt }],
              response_format: { type: "json_object" },
            }),
          });

          if (llamaRes.ok) {
            const llamaJson = await llamaRes.json();
            const content = llamaJson.choices?.[0]?.message?.content;
            if (content) {
              const rawParsed = JSON.parse(content);
              if (Array.isArray(rawParsed.summary)) {
                rawParsed.summary = rawParsed.summary.join("\n\n");
              } else if (rawParsed.summary && typeof rawParsed.summary === "object") {
                rawParsed.summary = Object.entries(rawParsed.summary)
                  .map(([k, v]) => `${k}:\n${Array.isArray(v) ? v.map((i) => `- ${i}`).join("\n") : v}`)
                  .join("\n\n");
              }
              parsedResult = rawParsed;
              break;
            }
          }
        } catch (e) {
          console.warn(`Groq LLaMA (${modelName}) fallback warning:`, e);
        }
      }
    }

    // 3. Update Database in Supabase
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

    if (parsedResult.decisions && parsedResult.decisions.length > 0) {
      await supabaseClient.from("decisions").delete().eq("meeting_id", meeting_id);
      const decisionRows = parsedResult.decisions.map((d: string) => ({
        meeting_id,
        content: d,
      }));
      await supabaseClient.from("decisions").insert(decisionRows);
    }

    if (parsedResult.action_items && parsedResult.action_items.length > 0) {
      await supabaseClient.from("action_items").delete().eq("meeting_id", meeting_id);
      const actionRows = parsedResult.action_items.map((a: any) => ({
        meeting_id,
        task: a.task,
        assignee: a.assignee || "Unassigned",
        is_completed: false,
      }));
      await supabaseClient.from("action_items").insert(actionRows);
    }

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
