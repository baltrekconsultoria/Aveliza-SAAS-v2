import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

type Profile = {
  id: string;
  role: string | null;
  is_active: boolean;
};

const requiredVariableNames = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "AVELIZA_QA_ADMIN_EMAIL",
  "AVELIZA_QA_ADMIN_PASSWORD",
  "AVELIZA_QA_TARGET_USER_ID",
] as const;

const targetUserId = process.env.AVELIZA_QA_TARGET_USER_ID?.trim() ?? "";
const apply = process.argv.slice(2).includes("--apply");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(message: string): never {
  throw new Error(message);
}

function printProfile(label: string, profile: Profile): void {
  console.log(`${label} UUID: ${profile.id}`);
  console.log(`${label} role: ${profile.role ?? "null"}`);
  console.log(`${label} is_active: ${profile.is_active}`);
}

function provisioningState(profile: Profile): "new" | "provisioned" | "blocked" {
  if (profile.role === null && profile.is_active === false) return "new";
  if (profile.role === "qa_viewer" && profile.is_active === true) return "provisioned";
  return "blocked";
}

async function readProfile(
  // This CLI deliberately uses the public runtime schema rather than a
  // generated database type; its allowed surface is kept narrow below.
  client: any,
  userId: string,
  label: string,
): Promise<Profile> {
  const { data, error } = await client
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (error) fail(`Could not read ${label} profile.`);
  if (!data) fail(`${label} profile was not found.`);
  return data as Profile;
}

async function main(): Promise<void> {
  const missing = requiredVariableNames.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) fail(`Missing required environment variables: ${missing.join(", ")}.`);
  if (!uuidPattern.test(targetUserId)) fail("AVELIZA_QA_TARGET_USER_ID must be a UUID.");

  const client = createClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  let signedIn = false;
  try {
    console.log(apply ? "MODE: APPLY" : "MODE: CHECK ONLY");
    const { data: signInData, error: signInError } = await client.auth.signInWithPassword({
      email: process.env.AVELIZA_QA_ADMIN_EMAIL!,
      password: process.env.AVELIZA_QA_ADMIN_PASSWORD!,
    });
    if (signInError || !signInData.user) fail("Administrator sign-in failed.");
    signedIn = true;

    const caller = await readProfile(client, signInData.user.id, "Caller");
    if (caller.role !== "administrator" || caller.is_active !== true) {
      fail("Caller must be an active administrator.");
    }

    const target = await readProfile(client, targetUserId, "Target");
    printProfile("Target", target);
    const state = provisioningState(target);

    if (!apply) {
      console.log(
        state === "new"
          ? "Target is ready for provisioning. Re-run with --apply to make changes."
          : state === "provisioned"
            ? "Target is already provisioned; no changes are needed."
            : "Target is not eligible for provisioning; no changes were made.",
      );
      return;
    }

    if (state === "provisioned") {
      console.log("Target is already provisioned; no changes were made.");
      return;
    }
    if (state !== "new") fail("Target is not eligible for provisioning.");

    const correlationId = randomUUID();
    const { error: roleError } = await client.rpc("admin_set_user_role", {
      target_user_id: targetUserId,
      new_role: "qa_viewer",
      correlation_id: correlationId,
    });
    if (roleError) fail("Could not assign qa_viewer role.");

    const { error: activeError } = await client.rpc("admin_set_user_active", {
      target_user_id: targetUserId,
      active: true,
      correlation_id: correlationId,
    });
    if (activeError) fail("Could not activate target profile.");

    const provisioned = await readProfile(client, targetUserId, "Target");
    printProfile("Target", provisioned);
    if (provisioned.role !== "qa_viewer" || provisioned.is_active !== true) {
      fail("Post-condition failed: target was not provisioned as qa_viewer and active.");
    }
    console.log("Target provisioned successfully.");
  } finally {
    if (signedIn) {
      await client.auth.signOut().catch(() => undefined);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Provisioning failed.");
  process.exitCode = 1;
});
