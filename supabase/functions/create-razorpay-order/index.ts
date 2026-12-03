import { corsHeaders, jsonResponse, requireAuthUser } from "../_shared/cors.ts";
import { CREDIT_PACKS } from "../_shared/packs.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await requireAuthUser(req);
    const { pack_id } = await req.json();
    const pack = CREDIT_PACKS[pack_id];
    if (!pack) {
      return jsonResponse({ error: "Invalid credit pack selected." }, 400);
    }

    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!keyId || !keySecret) {
      return jsonResponse({ error: "Razorpay keys are not configured on the server." }, 500);
    }

    const authToken = btoa(`${keyId}:${keySecret}`);
    const receipt = `vc_${user.id.slice(0, 8)}_${Date.now()}`;
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: pack.amountPaise,
        currency: "INR",
        receipt,
        notes: {
          user_id: user.id,
          pack_id: pack.id,
          credits_seconds: String(pack.creditsSeconds),
        },
      }),
    });

    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok || !rzpOrder.id) {
      return jsonResponse({ error: rzpOrder?.error?.description || "Failed creating Razorpay order" }, 502);
    }

    const { error: insertErr } = await adminClient.from("payment_orders").insert({
      user_id: user.id,
      razorpay_order_id: rzpOrder.id,
      pack_id: pack.id,
      amount_inr_paise: pack.amountPaise,
      credits_seconds: pack.creditsSeconds,
      status: "created",
    });

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 500);
    }

    return jsonResponse({
      order_id: rzpOrder.id,
      amount: pack.amountPaise,
      currency: "INR",
      key_id: keyId,
      pack,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    return jsonResponse({ error: String(err) }, 500);
  }
});
