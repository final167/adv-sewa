import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth header");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Get user from JWT
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) throw new Error("Unauthorized");

    const userId = user.id;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Batch delete user data from all related tables
    await Promise.all([
      adminClient.from("order_activity_logs").delete().eq("action_by_user_id", userId),
      adminClient.from("notifications").delete().eq("user_id", userId),
      adminClient.from("support_tickets").delete().eq("user_id", userId),
      adminClient.from("clerk_payment_details").delete().eq("clerk_id", userId),
      adminClient.from("clerk_payment_history").delete().eq("clerk_id", userId),
      adminClient.from("payments_master").delete().eq("paid_by_user_id", userId),
    ]);

    // Delete profile and role
    await Promise.all([
      adminClient.from("profiles").delete().eq("user_id", userId),
      adminClient.from("user_roles").delete().eq("user_id", userId),
    ]);

    // Delete the auth user last
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
