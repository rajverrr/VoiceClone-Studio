import { createClient } from "npm:@supabase/supabase-js@2";

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const secret = Deno.env.get("WORKER_WEBHOOK_SECRET");
  if (!secret) {
    return new Response("Missing webhook secret", { status: 500 });
  }

  const rawBody = await req.text();
  const sigHeader = (req.headers.get("X-Worker-Signature") || "").toLowerCase();
  const expectedSig = await hmacSha256Hex(secret, rawBody);
  if (!constantTimeEqualHex(expectedSig, sigHeader)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(rawBody);
  const jobId = String(payload.job_id || "");
  const status = String(payload.status || "");

  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: job } = await adminClient
    .from("clone_jobs")
    .select("*")
    .eq("id", jobId)
    .single();

  if (!job || job.status === "completed" || job.status === "failed") {
    return new Response(JSON.stringify({ ok: true, idempotent: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (status === "completed") {
    const actualSec = Math.max(1, Math.ceil(Number(payload.duration_sec || job.credits_reserved)));
    const charged = Math.min(job.credits_reserved, actualSec);
    const refund = Math.max(0, job.credits_reserved - charged);
    if (refund > 0) {
      await adminClient.rpc("rpc_adjust_credits", {
        p_user_id: job.user_id,
        p_delta_seconds: refund,
      });
    }

    await adminClient
      .from("clone_jobs")
      .update({
        status: "completed",
        ref_text: payload.ref_text ?? job.ref_text,
        duration_sec: payload.duration_sec,
        credits_charged: charged,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  } else {
    // Full refund on failure
    if (job.credits_reserved > 0) {
      await adminClient.rpc("rpc_adjust_credits", {
        p_user_id: job.user_id,
        p_delta_seconds: job.credits_reserved,
      });
    }
    await adminClient
      .from("clone_jobs")
      .update({
        status: "failed",
        credits_charged: 0,
        error_message: String(payload.error || "Worker failed").slice(0, 500),
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);
  }

  // Delete one-off temporary uploads not linked to a saved voice_profile to stay under 1 GB free tier
  const { count, error: profileLookupError } = await adminClient
    .from("voice_profiles")
    .select("id", { count: "exact", head: true })
    .eq("user_id", job.user_id)
    .eq("ref_storage_path", job.ref_storage_path);

  if (!profileLookupError && count === 0) {
    await adminClient.storage.from("voice-uploads").remove([job.ref_storage_path, ...(job.additional_ref_paths ?? [])]);
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
