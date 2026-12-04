import { ArrowUpRight, LifeBuoy, Mail, Phone } from "lucide-react";
import { getSiteSettings } from "@/lib/cms";
import {
  buildWhatsAppLink,
  supportGreeting,
  toSupportSettings,
} from "@/lib/support";
import { WhatsAppGlyph } from "@/components/support/whatsapp-glyph";

/* ────────────────────────────────────────────────────────────────────────
   v2.9.15.27 — PROFILE SUPPORT SECTION — the owner's ask:
   "whatsapp contact karana button eka hama welema show enna right bottom
   eke show wenna danna epa. eka ain karanna. e wenuwata dan hama
   kenektama profile page ekak thiyanawa ne eka yatinma danna support
   kiyala secion ekak eke whatsapp, call, email wage contact support
   karana options tika danna lassanata hadala."

   The persistent corner pill is gone; in its place every profile page
   ends with a tidy Support card: WhatsApp, Call and Email options (each
   hidden when the admin leaves its value empty) reading the SAME
   admin-managed keys the failure toast uses — edited in Admin → Settings
   → Support & contact.

   One component, three dress variants for the three profile surfaces:
   · portal — the student/teacher/parent/principal portals (pt-* vars)
   · admin  — the main Admin Studio profile (dark + gold)
   · lms    — the LMS Admin Studio profile (la-* vars)
   ──────────────────────────────────────────────────────────────────────── */

type SupportVariant = "portal" | "admin" | "lms";

type SupportOption = {
  key: string;
  label: string;
  value: string;
  href: string;
  external: boolean;
  icon: React.ReactNode;
};

async function readSupportOptions(): Promise<SupportOption[]> {
  const settings = await getSiteSettings("published");
  const s = toSupportSettings(settings);
  const waLink = buildWhatsAppLink(s.digits, supportGreeting());
  const options: SupportOption[] = [];
  if (waLink) {
    options.push({
      key: "whatsapp",
      label: "WhatsApp",
      value: s.displayNumber,
      href: waLink,
      external: true,
      icon: <WhatsAppGlyph size={18} />,
    });
  }
  if (s.callHref && s.callDisplay) {
    options.push({
      key: "call",
      label: "Call",
      value: s.callDisplay,
      href: s.callHref,
      external: false,
      icon: <Phone size={17} aria-hidden="true" />,
    });
  }
  if (s.emailHref && s.emailDisplay) {
    options.push({
      key: "email",
      label: "Email",
      value: s.emailDisplay,
      href: s.emailHref,
      external: false,
      icon: <Mail size={17} aria-hidden="true" />,
    });
  }
  return options;
}

function OptionCards({
  options,
  variant,
}: {
  options: SupportOption[];
  variant: SupportVariant;
}) {
  const tileCls =
    variant === "portal"
      ? {
          whatsapp: "bg-[var(--pt-good-bg)] text-[var(--pt-good-text)]",
          call: "bg-[var(--pt-chip)] text-[var(--pt-chip-text)]",
          email: "bg-[var(--pt-chip)] text-[var(--pt-chip-text)]",
        }
      : variant === "admin"
        ? {
            whatsapp: "bg-emerald-500/15 text-emerald-300",
            call: "bg-white/[0.06] text-white/70",
            email: "bg-white/[0.06] text-white/70",
          }
        : {
            whatsapp: "bg-[var(--la-good-bg)] text-[var(--la-good-text)]",
            call: "bg-[var(--la-tint-blue)] text-[var(--la-blue-text)]",
            email: "bg-[var(--la-tint-blue)] text-[var(--la-blue-text)]",
          };

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {options.map((opt) => (
        <a
          key={opt.key}
          href={opt.href}
          {...(opt.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          aria-label={`${opt.label}: ${opt.value}`}
          className={`group flex min-h-11 items-center gap-3.5 rounded-xl border p-3.5 transition-colors ${
            variant === "portal"
              ? "border-[var(--pt-border)] bg-[var(--pt-panel-soft)] hover:border-[var(--pt-border-strong)]"
              : variant === "admin"
                ? "border-white/10 bg-white/[0.02] hover:border-white/25"
                : "border-[var(--la-border)] bg-[var(--la-panel-soft)] hover:border-[var(--la-border-strong)]"
          }`}
        >
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
              variant === "admin" && opt.key === "whatsapp"
                ? "group-hover:bg-emerald-500/25"
                : ""
            } ${tileCls[opt.key as "whatsapp" | "call" | "email"] ?? ""}`}
          >
            {opt.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${
                variant === "portal"
                  ? "text-[var(--pt-body)]"
                  : variant === "admin"
                    ? "text-white/40"
                    : "text-[var(--la-body)]"
              }`}
            >
              {opt.label}
            </span>
            <span
              className={`mt-0.5 block truncate text-[13.5px] font-semibold ${
                variant === "portal"
                  ? "text-[var(--pt-heading)]"
                  : variant === "admin"
                    ? "text-white/85"
                    : "text-[var(--la-heading)]"
              }`}
            >
              {opt.value}
            </span>
          </span>
          <ArrowUpRight
            size={15}
            aria-hidden="true"
            className={
              variant === "portal"
                ? "shrink-0 text-[var(--pt-body)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                : variant === "admin"
                  ? "shrink-0 text-white/30 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/70"
                  : "shrink-0 text-[var(--la-faint)] transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--la-accent-text)]"
            }
          />
        </a>
      ))}
    </div>
  );
}

export async function ProfileSupportSection({
  variant,
}: {
  variant: SupportVariant;
}) {
  const options = await readSupportOptions();
  if (options.length === 0) return null;

  if (variant === "portal") {
    return (
      <section
        id="support"
        aria-label="Support"
        className="pt-panel-shadow rounded-3xl border border-[var(--pt-border)] bg-[var(--pt-panel)] p-5 transition-colors duration-300 hover:border-[var(--pt-border-strong)] sm:p-6"
      >
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-display text-[17px] font-semibold tracking-[-0.01em] text-[var(--pt-heading)] sm:text-[18px]">
            <LifeBuoy size={16} aria-hidden="true" className="text-[var(--pt-accent-text)]" />
            Support
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--pt-body)]">
            Stuck anywhere in the portal? Reach the college office directly —
            no waiting, no forms.
          </p>
        </div>
        <OptionCards options={options} variant="portal" />
      </section>
    );
  }

  if (variant === "admin") {
    return (
      <section
        id="support"
        aria-label="Support"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7"
      >
        <div className="flex items-center gap-2.5">
          <LifeBuoy size={16} className="text-[#ffd444]" />
          <h2 className="font-display text-xl font-semibold tracking-[-0.01em]">
            Support
          </h2>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/45">
          Stuck anywhere in the studio? Reach the college office directly.
        </p>
        <div className="mt-5">
          <OptionCards options={options} variant="admin" />
        </div>
      </section>
    );
  }

  return (
    <section
      id="support"
      aria-label="Support"
      className="rounded-3xl border border-[var(--la-border)] bg-[var(--la-panel)] p-5 sm:p-6"
    >
      <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-[-0.01em] text-[var(--la-heading)]">
        <LifeBuoy size={15} aria-hidden="true" className="text-[var(--la-accent-text)]" />
        Support
      </h2>
      <p className="mt-0.5 text-[12.5px] text-[var(--la-body)]">
        Stuck anywhere in the studio? Reach the college office directly.
      </p>
      <div className="mt-4">
        <OptionCards options={options} variant="lms" />
      </div>
    </section>
  );
}
