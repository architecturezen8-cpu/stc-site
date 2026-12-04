import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { guardApi } from "@/lib/admin-auth";
import { getSiteSettings, updateSiteSettings } from "@/lib/cms";
import type { AdminModule } from "@/lib/admin-roles";

export async function GET() {
  const admin = await guardApi("settings", "read");
  if (admin instanceof NextResponse) return admin;
  return NextResponse.json({ settings: await getSiteSettings("draft") });
}

/**
 * v2.9.15.20 — WHICH FEATURE owns which settings key.
 *
 * The settings blob is ONE shared row (`site_identity`), and several
 * managers save through it: the Footer manager (footer* keys) and the
 * Preloaders manager (sitePreloader* / cadetIntro* / routeLoader* keys)
 * PATCH the same endpoint that the Settings form uses. Until now a single
 * `settings:edit` grant unlocked EVERYONE'S keys — the owner caught it:
 * an account given READ-ONLY on Footer / Preloaders could still edit them
 * through the settings blob (and the mirror leak: settings:edit alone
 * could rewrite footer + preloaders).
 *
 * The fix: every CHANGED key (diffed against the freshest draft — managers
 * legitimately re-send untouched keys) must be owned by a module the actor
 * can EDIT. Unchanged keys pass through so a footer:edit-only account can
 * still save the footer without holding settings:edit.
 */
function moduleForKey(key: string): AdminModule {
  /* v2.9.15.23 — the launch countdown joins the preloaders family (edited
     in the same manager). v2.9.15.29 — the launch music player rides the
     same family (its card lives right under the launch timer's). */
  if (/^(sitePreloader|cadetIntro|routeLoader|siteLaunchTimer|siteMusic)/.test(key) || key === "falconImage" || key === "falconScale") {
    return "preloaders";
  }
  /* v2.9.15.27 — the support-contact keys moved OUT of the footer family:
     they now edit in their own "Support & contact" card on this Settings
     page, so they are owned by the settings module. */
  if (/^support(WhatsappNumber|CallNumber|Email|ToastTitle|ToastMessage)$/.test(key)) {
    return "settings";
  }
  if (key.startsWith("footer")) return "footer";
  return "settings";
}

export async function PATCH(req: Request) {
  const admin = await guardApi("settings", "edit");
  if (admin instanceof NextResponse) return admin;
  try {
    const { data, publish = false } = await req.json();
    if (!data || typeof data !== "object") {
      return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    }
    /* Merge the incoming patch over the FRESHEST draft — callers (e.g. the
       preloader manager) send only their own keys, and updateSiteSettings
       blanks any default key that is missing. Without this merge, saving one
       manager's section wiped every other site setting. */
    const current = await getSiteSettings("draft");
    /* v2.8.60.0 — the school crest is NO LONGER edited through settings.
       The central registry (Admin → Logos & Crests) is the ONE source; the
       old sync below used to replay a STALE settings value over whatever
       the registry held — exactly the "everything corrupts" loop the owner
       kept hitting. The key is ignored here on purpose. */
    const { schoolLogo: _ignoredSchoolLogo, ...patch } = data as Record<string, unknown>;
    /* v2.9.15.20 — PER-MODULE WRITE ENFORCEMENT: only the keys whose value
       actually changes count; every one of them must belong to a module the
       actor holds EDIT on. guardApi re-resolves the session, so each extra
       module is one cheap check and the denial shape stays identical. */
    const touchedModules = new Set<AdminModule>();
    for (const [key, value] of Object.entries(patch)) {
      if (key in current && String(current[key]) === String(value)) continue;
      touchedModules.add(moduleForKey(key));
    }
    touchedModules.delete("settings"); /* already enforced above */
    for (const mod of touchedModules) {
      const denied = await guardApi(mod, "edit");
      if (denied instanceof NextResponse) return denied;
    }
    await updateSiteSettings({
      data: { ...current, ...patch } as Record<string, string>,
      publish: Boolean(publish),
      userId: admin.id,
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unable to save settings." }, { status: 400 });
  }
}
