import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Webhook } from "npm:svix@1.21.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";

type ClerkEmailAddress = {
  id: string;
  email_address: string;
};

type ClerkUserEvent = {
  type: "user.created" | "user.updated" | "user.deleted";
  data: {
    id: string;
    email_addresses?: ClerkEmailAddress[];
    primary_email_address_id?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    image_url?: string | null;
    public_metadata?: {
      role?: string;
      status?: string;
      institution_id?: string;
    } | null;
  };
};

const VALID_ROLES = new Set(["student", "teacher", "admin"]);
const VALID_STATUSES = new Set(["active", "invited", "suspended"]);

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function primaryEmail(data: ClerkUserEvent["data"]): string | null {
  const addresses = data.email_addresses ?? [];
  const primary = addresses.find((address) => address.id === data.primary_email_address_id);
  return primary?.email_address ?? addresses[0]?.email_address ?? null;
}

function validUuid(value: string | undefined): string | null {
  if (!value) return null;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value)
    ? value
    : null;
}

serve(async (req) => {
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  const webhookSecret = Deno.env.get("CLERK_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    console.error("Missing required environment variables for clerk-webhook");
    return json(500, { error: "Server is not configured" });
  }

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return json(400, { error: "Missing Svix signature headers" });
  }

  const rawBody = await req.text();
  let event: ClerkUserEvent;

  try {
    const webhook = new Webhook(webhookSecret);
    event = webhook.verify(rawBody, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as ClerkUserEvent;
  } catch (error) {
    console.error("Clerk webhook signature verification failed", error);
    return json(400, { error: "Invalid webhook signature" });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { type, data } = event;

  if (type === "user.deleted") {
    const { error } = await supabase
      .from("profiles")
      .update({ deleted_at: new Date().toISOString(), status: "suspended" })
      .eq("clerk_id", data.id);

    if (error) {
      console.error("Failed to soft-delete profile for Clerk user", data.id, error);
      return json(500, { error: "Failed to delete user" });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("clerk_id", data.id)
      .maybeSingle();

    if (profile?.id) {
      await supabase
        .from("students")
        .update({ deleted_at: new Date().toISOString() })
        .eq("profile_id", profile.id);
    }

    return json(200, { received: true });
  }

  if (type !== "user.created" && type !== "user.updated") {
    return json(200, { received: true, ignored: type });
  }

  const clerkId = data.id;
  const email = primaryEmail(data);
  const firstName = data.first_name?.trim() || null;
  const lastName = data.last_name?.trim() || null;
  const avatarUrl = data.image_url || null;
  const publicRole = data.public_metadata?.role?.toLowerCase() ?? null;
  const requestedRole = data.unsafe_metadata?.requested_role?.toLowerCase() ?? null;
  const requestedStatus = data.public_metadata?.status?.toLowerCase() ?? null;
  const requestedInstitutionId = validUuid(data.public_metadata?.institution_id ?? undefined);

  let institutionId = requestedInstitutionId;

  if (!institutionId) {
    const { data: institutions, error } = await supabase
      .from("institutions")
      .select("id")
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(2);

    if (error) {
      console.error("Failed to resolve institution for Clerk user", clerkId, error);
      return json(500, { error: "Failed to resolve institution" });
    }

    if (institutions?.length === 1) {
      institutionId = institutions[0].id;
    } else {
      console.error("Clerk user has no institution_id and multiple active institutions exist", clerkId);
      return json(400, { error: "institution_id is required in Clerk publicMetadata" });
    }
  }

  const { data: existingByClerk, error: existingError } = await supabase
    .from("profiles")
    .select("id, role, email")
    .eq("clerk_id", clerkId)
    .maybeSingle();

  if (existingError) {
    console.error("Failed to look up existing profile", clerkId, existingError);
    return json(500, { error: "Failed to look up user" });
  }

  const safeEmail = email || `${clerkId}@clerk.local`;

  if (existingByClerk) {
    const role = VALID_ROLES.has(publicRole ?? "")
      ? publicRole!
      : ["student", "teacher"].includes(requestedRole ?? "")
        ? requestedRole!
        : existingByClerk.role;

    const status = VALID_STATUSES.has(requestedStatus ?? "")
      ? requestedStatus!
      : !VALID_ROLES.has(publicRole ?? "") && requestedRole === "teacher"
        ? "invited"
        : undefined;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        email: email ?? undefined,
        first_name: firstName ?? undefined,
        last_name: lastName ?? undefined,
        avatar_url: avatarUrl,
        role,
        ...(status ? { status } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existingByClerk.id);

    if (updateError) {
      console.error("Failed to update profile for Clerk user", clerkId, updateError);
      return json(500, { error: "Failed to update user" });
    }

    return json(200, { received: true, action: "updated" });
  }

  // Link a pre-provisioned profile with the same email instead of creating a duplicate.
  const { data: existingByEmail } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("institution_id", institutionId)
    .ilike("email", safeEmail)
    .is("clerk_id", null)
    .maybeSingle();

  const role = VALID_ROLES.has(publicRole ?? "")
    ? publicRole!
    : ["student", "teacher"].includes(requestedRole ?? "")
      ? requestedRole!
      : existingByEmail?.role ?? "student";

  const status = VALID_STATUSES.has(requestedStatus ?? "")
    ? requestedStatus!
    : !VALID_ROLES.has(publicRole ?? "") && requestedRole === "teacher"
      ? "invited"
      : "active";

  if (existingByEmail) {
    const { error: linkError } = await supabase
      .from("profiles")
      .update({
        clerk_id: clerkId,
        first_name: firstName ?? undefined,
        last_name: lastName ?? undefined,
        avatar_url: avatarUrl,
        role,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existingByEmail.id);

    if (linkError) {
      console.error("Failed to link profile for Clerk user", clerkId, linkError);
      return json(500, { error: "Failed to link user" });
    }

    return json(200, { received: true, action: "linked" });
  }

  const profileId = crypto.randomUUID();

  const { error: insertError } = await supabase.from("profiles").insert({
    id: profileId,
    institution_id: institutionId,
    clerk_id: clerkId,
    role,
    first_name: firstName || "New",
    last_name: lastName || "User",
    email: safeEmail,
    avatar_url: avatarUrl,
    status,
  });

  if (insertError) {
    console.error("Failed to insert profile for Clerk user", clerkId, insertError);
    return json(500, { error: "Failed to create user" });
  }

  if (role === "student") {
    const { error: studentError } = await supabase.from("students").insert({
      institution_id: institutionId,
      profile_id: profileId,
      student_number: `STU-${profileId.slice(0, 8).toUpperCase()}`,
      first_name: firstName || "New",
      last_name: lastName || "User",
      email: safeEmail,
      program: "BSc",
      year_level: 1,
    });

    if (studentError) {
      console.error("Failed to create student roster row for Clerk user", clerkId, studentError);
    }
  }

  return json(200, { received: true, action: "created" });
});