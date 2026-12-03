import { corsHeaders, jsonResponse, requireAuthUser } from "../_shared/cors.ts";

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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await requireAuthUser(req);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return jsonResponse({ error: "Missing Razorpay payment confirmation fields." }, 400);
    }

    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!keySecret) {
      return jsonResponse({ error: "Razorpay secret not configured." }, 500);
    }

    const expectedSig = await hmacSha256Hex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!constantTimeEqualHex(expectedSig, String(razorpay_signature).toLowerCase())) {
      return jsonResponse({ error: "Invalid payment signature." }, 403);
    }

    const { data: applied, error: rpcErr } = await adminClient.rpc("rpc_complete_paid_order", {
      p_order_id: razorpay_order_id,
      p_payment_id: razorpay_payment_id,
      p_user_id: user.id,
    });

    if (rpcErr) {
      return jsonResponse({ error: rpcErr.message }, 500);
    }

    const { data: profile } = await adminClient
      .from("user_profiles")
      .select("credits_seconds")
      .eq("id", user.id)
      .single();

    return jsonResponse({
      verified: true,
      credited: Boolean(applied),
      credits_seconds: profile?.credits_seconds ?? 0,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    return jsonResponse({ error: String(err) }, 500);
  }
});
