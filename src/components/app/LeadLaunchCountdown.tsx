import { Lock, PartyPopper, Sparkles } from "lucide-react";

import { useLeadLaunch } from "@/hooks/useLeadLaunch";
import { LEAD_UNLOCK_LABEL } from "@/lib/lead-launch";

const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${((i * 13) % 20) / 10}s`,
  duration: `${2.6 + ((i * 7) % 14) / 10}s`,
  tone: i % 3,
}));
const BURSTS = [
  { left: "18%", top: "30%", delay: "0s" },
  { left: "50%", top: "18%", delay: "0.5s" },
  { left: "82%", top: "34%", delay: "1s" },
];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** New Year launch countdown shown on member pages until Lead Unlocking goes live. */
export function LeadLaunchCountdown() {
  const { loading, unlocked, justUnlocked, parts, finalCountdown } = useLeadLaunch();

  if (unlocked && !justUnlocked) return null;

  if (unlocked) {
    return (
      <section
        aria-label="New Year launch"
        aria-live="polite"
        className="relative mb-8 overflow-hidden rounded-[1.75rem] bg-gradient-olive px-6 py-12 text-center text-cream shadow-lift"
      >
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {BURSTS.map((burst) => (
            <span key={burst.left} className="ny-burst" style={{ left: burst.left, top: burst.top, animationDelay: burst.delay }} />
          ))}
          {CONFETTI.map((piece, i) => (
            <span
              key={i}
              className={`ny-confetti ny-confetti-${piece.tone}`}
              style={{ left: piece.left, animationDelay: piece.delay, animationDuration: piece.duration }}
            />
          ))}
        </div>
        <PartyPopper className="relative mx-auto size-10 text-accent" aria-hidden="true" />
        <h2 className="relative mt-4 font-display text-3xl font-bold sm:text-5xl">Happy New Year 2027!</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-base text-cream/95">
          Lead Unlocking is now live. Claim your monthly leads below.
        </p>
      </section>
    );
  }

  const units = [
    { label: "Days", value: parts.days },
    { label: "Hours", value: parts.hours },
    { label: "Minutes", value: parts.minutes },
    { label: "Seconds", value: parts.seconds },
  ];

  return (
    <section
      aria-label="New Year launch countdown"
      className="relative mb-8 overflow-hidden rounded-[1.75rem] bg-gradient-olive px-5 py-8 text-cream shadow-lift sm:px-8 sm:py-10"
    >
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-accent">
          <Sparkles className="size-3.5" aria-hidden="true" /> New Year 2027 Launch
        </p>
        <h2 className="mt-4 font-display text-2xl font-bold sm:text-4xl">Something Big is Coming!</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-cream/95 sm:text-base">
          Lead Unlocking Goes Live on {LEAD_UNLOCK_LABEL}.
        </p>

        {finalCountdown ? (
          <div className="mt-7" role="timer" aria-live="assertive" aria-label="Final countdown">
            <p key={parts.totalSeconds} className="ny-final-number font-display font-bold text-accent">
              {parts.totalSeconds}
            </p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-cream/95">Get ready…</p>
          </div>
        ) : (
          <div
            role="timer"
            aria-label="Time until Lead Unlocking goes live"
            className="mx-auto mt-7 grid max-w-2xl grid-cols-4 gap-2 sm:gap-4"
          >
            {units.map((unit) => (
              <div
                key={unit.label}
                className="rounded-2xl border border-cream/15 bg-cream/10 px-1 py-4 backdrop-blur-md sm:py-5"
              >
                <p className="font-display text-3xl font-bold tabular-nums text-accent sm:text-5xl">
                  {loading ? "--" : pad(unit.value)}
                </p>
                <p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-widest text-cream/95 sm:text-xs">
                  {unit.label}
                </p>
              </div>
            ))}
          </div>
        )}

        <p className="mt-6 inline-flex items-center justify-center gap-2 text-xs text-cream/95 sm:text-sm">
          <Lock className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          Your plan and dashboard are active. Lead access opens automatically at launch (IST).
        </p>
      </div>
    </section>
  );
}
