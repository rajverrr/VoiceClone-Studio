import { corsHeaders, jsonResponse, requireAuthUser } from "../_shared/cors.ts";

function estimateDurationSeconds(script: string): number {
  const scenes = script.matchAll(/^#{1,6}\s+[^|\n]*\|\s*\d{1,3}:\d{2}(?:\.\d{1,3})?\s*[-–—]\s*(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\s*(?:\||$)/gm);
  let timelineEnd = 0;
  for (const [, minutes, seconds] of scenes) {
    timelineEnd = Math.max(timelineEnd, Number(minutes) * 60 + Number(seconds));
  }
  if (timelineEnd > 0 && timelineEnd <= 1800) return Math.max(15, Math.ceil(timelineEnd));

  const words = script.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(15, Math.ceil(words / 2.2) + 8);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await requireAuthUser(req);
    const body = await req.json();

    const script = String(body.script || "").trim();
    const inputPaths: unknown[] = Array.isArray(body.ref_storage_paths)
      ? body.ref_storage_paths
      : [body.ref_storage_path];
    if (inputPaths.length < 1 || inputPaths.length > 4 ||
      !inputPaths.every((path): path is string => typeof path === "string" &&
        path.startsWith(`${user.id}/`) && path.split("/").every((part) => part && part !== "." && part !== ".."))) {
      return jsonResponse({ error: "Select one to four reference files from your account." }, 400);
    }
    const refPaths = [...new Set(inputPaths as string[])];
    const refStoragePath = refPaths[0];
    const refText = refPaths.length === 1 && body.ref_text ? String(body.ref_text).trim() : null;
    const language = String(body.language || "English");
    const rawEngine = String(body.engine || "auto").trim().toLowerCase();
    let engine: "chatterbox" | "qwen3_tts";
    if (rawEngine === "auto" || rawEngine === "") {
      engine = refPaths.length === 1 && language.toLowerCase() === "english" ? "chatterbox" : "qwen3_tts";
    } else if (rawEngine === "chatterbox" || rawEngine === "qwen3_tts") {
      engine = rawEngine;
    } else {
      return jsonResponse({ error: `Unsupported synthesis engine '${rawEngine}'.` }, 400);
    }

    const rawExag = body.exaggeration;
    const exaggeration =
      rawExag != null && rawExag !== "" && Number.isFinite(Number(rawExag))
        ? Math.round(Math.min(Math.max(Number(rawExag), 0.15), 1.0) * 100) / 100
        : null;
    const rawCfg = body.cfg_weight;
    const cfgWeight =
      rawCfg != null && rawCfg !== "" && Number.isFinite(Number(rawCfg))
        ? Math.round(Math.min(Math.max(Number(rawCfg), 0.2), 0.9) * 100) / 100
        : null;

    const consentAttested = body.consent_attested === true;
    const startSec = body.start_sec != null && body.start_sec !== "" ? Number(body.start_sec) : null;
    const endSec = body.end_sec != null && body.end_sec !== "" ? Number(body.end_sec) : null;

    if (!consentAttested) {
      return jsonResponse({ error: "You must confirm voice ownership / explicit speaker consent before cloning." }, 400);
    }
    if (!script || script.length > 15000) {
      return jsonResponse({ error: "Script must be between 1 and 15,000 characters." }, 400);
    }
    if ([startSec, endSec].some((value) => value !== null && (!Number.isFinite(value) || value < 0)) ||
      (endSec !== null && endSec - (startSec ?? 0) < 1.5)) {
      return jsonResponse({ error: "Choose a reference trim of at least 1.5 seconds." }, 400);
    }
    const unlimited = Boolean(user.email_confirmed_at && user.email) &&
      user.email?.toLowerCase() === user.app_metadata.unlimited_generation_email;
    const reservedSeconds = unlimited ? 0 : estimateDurationSeconds(script);
    const refundCredits = async () => {
      if (reservedSeconds > 0) {
        await adminClient.rpc("rpc_adjust_credits", { p_user_id: user.id, p_delta_seconds: reservedSeconds });
      }
    };

    if (reservedSeconds > 0) {
      const { data: reserved, error: reserveErr } = await adminClient.rpc("rpc_reserve_credits", {
        p_user_id: user.id,
        p_seconds: reservedSeconds,
      });
      if (reserveErr) return jsonResponse({ error: reserveErr.message }, 500);
      if (!reserved) {
        return jsonResponse(
          { error: `Insufficient credits. This script needs ~${reservedSeconds}s estimated credit.` },
          402,
        );
      }
    }

    const jobId = crypto.randomUUID();
    const wavPath = `${user.id}/${jobId}.wav`;
    const mp3Path = `${user.id}/${jobId}.mp3`;

    const baseJobRow = {
      id: jobId,
      user_id: user.id,
      status: "queued",
      script,
      ref_storage_path: refStoragePath,
      ...(refPaths.length > 1 ? { additional_ref_paths: refPaths.slice(1) } : {}),
      ref_text: refText,
      language,
      credits_reserved: reservedSeconds,
      consent_attested: true,
      output_wav_path: wavPath,
      output_mp3_path: mp3Path,
    };

    let { error: insertErr } = await adminClient.from("clone_jobs").insert({
      ...baseJobRow,
      engine,
      exaggeration,
      cfg_weight: cfgWeight,
    });

    if (insertErr && /engine|exaggeration|cfg_weight/i.test(insertErr.message)) {
      ({ error: insertErr } = await adminClient.from("clone_jobs").insert(baseJobRow));
    }

    if (insertErr) {
      await refundCredits();
      return jsonResponse({ error: insertErr.message }, 500);
    }

    const [dlRes, wavUpRes, mp3UpRes] = await Promise.all([
      adminClient.storage.from("voice-uploads").createSignedUrls(refPaths, 1800),
      adminClient.storage.from("voice-outputs").createSignedUploadUrl(wavPath),
      adminClient.storage.from("voice-outputs").createSignedUploadUrl(mp3Path),
    ]);

    const references = refPaths.map((path) => ({
      url: dlRes.data?.find((signed) => signed.path === path)?.signedUrl,
      ext: path.match(/\.[a-zA-Z0-9]+$/)?.[0].toLowerCase() || ".mp4",
    }));
    if (dlRes.error || references.some(({ url }) => !url) ||
      wavUpRes.error || mp3UpRes.error) {
      await refundCredits();
      await adminClient.from("clone_jobs").update({ status: "failed", error_message: "Storage URL generation failed" }).eq("id", jobId);
      return jsonResponse({ error: "Failed to prepare storage signed URLs." }, 500);
    }

    const modalUrl = Deno.env.get("MODAL_WORKER_URL");
    const workerToken = Deno.env.get("WORKER_AUTH_TOKEN");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    if (!modalUrl || !workerToken) {
      await refundCredits();
      await adminClient.from("clone_jobs").update({ status: "failed", error_message: "GPU worker not configured" }).eq("id", jobId);
      return jsonResponse({ error: "GPU worker URL/token is not configured on the server." }, 500);
    }

    const modalRes = await fetch(modalUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-worker-token": workerToken,
      },
      body: JSON.stringify({
        job_id: jobId,
        script,
        ref_download_url: references[0].url,
        ref_ext: references[0].ext,
        ...(references.length > 1 ? { references } : {}),
        ref_text: refText,
        language,
        engine,
        exaggeration,
        cfg_weight: cfgWeight,
        start_sec: startSec,
        end_sec: endSec,
        wav_upload_url: wavUpRes.data.signedUrl,
        mp3_upload_url: mp3UpRes.data.signedUrl,
        webhook_url: `${supabaseUrl}/functions/v1/modal-webhook`,
      }),
    }).catch(() => new Response("Could not reach the GPU worker.", { status: 502 }));

    if (!modalRes.ok) {
      const errText = await modalRes.text();
      await refundCredits();
      await adminClient.from("clone_jobs").update({ status: "failed", error_message: errText.slice(0, 400) }).eq("id", jobId);
      return jsonResponse({ error: `Failed dispatching GPU job: ${errText}` }, 502);
    }

    await adminClient.from("clone_jobs").update({ status: "processing" }).eq("id", jobId).eq("status", "queued");
    return jsonResponse({ job_id: jobId, status: "processing", engine, credits_reserved: reservedSeconds });
  } catch (err) {
    if (err instanceof Response) return err;
    return jsonResponse({ error: String(err) }, 500);
  }
});
