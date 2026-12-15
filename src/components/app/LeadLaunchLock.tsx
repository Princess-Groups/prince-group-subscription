import { Lock, PartyPopper, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLeadLaunch } from "@/hooks/useLeadLaunch";

const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${((i * 13) % 20) / 10}s`,
  duration: `${2.6 + ((i * 7) % 14) / 10}s`,
  tone: i % 3,
}));
const BURSTS = [
  { left: "14%", top: "22%", delay: "0s" },
  { left: "50%", top: "12%", delay: "0.6s" },
  { left: "86%", top: "24%", delay: "1.2s" },
];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

type Launch = ReturnType<typeof useLeadLaunch>;

/**
 * New Year 2027 lock screen. It opens only when a paid member tries to unlock
 * leads before launch; nothing about the launch shows anywhere else.
 */
export function LeadLaunchLock({
  launch,
  open,
  onOpenChange,
}: {
  launch: Launch;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { loading, unlocked, parts, finalCountdown, unlockLabel } = launch;
  const units = [
    { label: "Days", value: parts.days },
    { label: "Hours", value: parts.hours },
    { label: "Minutes", value: parts.minutes },
    { label: "Seconds", value: parts.seconds },
  ];

  return (
    <Dialog open={open && launch.eligible} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="lead-launch-lock"
        className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden overflow-y-auto rounded-[1.75rem] border border-accent/30 bg-gradient-olive p-0 text-cream shadow-lift sm:rounded-[1.75rem] [&>button]:text-cream [&>button]:opacity-100 [&>button]:data-[state=open]:bg-transparent"
      >
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {BURSTS.map((burst) => (
            <span key={burst.left} className="ny-burst" style={{ left: burst.left, top: burst.top, animationDelay: burst.delay }} />
          ))}
          {unlocked &&
            CONFETTI.map((piece, i) => (
              <span
                key={i}
                className={`ny-confetti ny-confetti-${piece.tone}`}
                style={{ left: piece.left, animationDelay: piece.delay, animationDuration: piece.duration }}
              />
            ))}
        </div>

        {unlocked ? (
          <div className="relative px-6 py-14 text-center" aria-live="polite">
            <PartyPopper className="mx-auto size-10 text-accent" aria-hidden="true" />
            <DialogTitle className="mt-4 font-display text-3xl font-bold text-cream sm:text-5xl">
              Happy New Year 2027!
            </DialogTitle>
            <DialogDescription className="mx-auto mt-3 max-w-md text-base text-cream/95">
              Lead Unlocking is now live. Your purchased leads are ready.
            </DialogDescription>
            <Button variant="hero" className="mt-7" onClick={() => onOpenChange(false)}>
              Open my leads
            </Button>
          </div>
        ) : (
          <div className="relative px-5 py-10 text-center sm:px-8 sm:py-12">
            <p className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-accent">
              <Sparkles className="size-3.5" aria-hidden="true" /> New Year 2027 Launch
            </p>
            <p className="ny-year mt-5 font-display font-bold" aria-hidden="true">
              2027
            </p>
            <DialogTitle className="mt-2 font-display text-2xl font-bold text-cream sm:text-4xl">
              Something Big is Coming!
            </DialogTitle>
            <DialogDescription className="mx-auto mt-2 max-w-xl text-sm text-cream/95 sm:text-base">
              Lead Unlocking Goes Live on {unlockLabel ?? "New Year 2027"}.
            </DialogDescription>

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
                className="mx-auto mt-7 grid max-w-xl grid-cols-4 gap-2 sm:gap-4"
              >
                {units.map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-2xl border border-cream/15 bg-cream/10 px-1 py-4 backdrop-blur-md sm:py-5"
                  >
                    <p data-testid={`countdown-${unit.label.toLowerCase()}`} className="font-display text-3xl font-bold tabular-nums text-accent sm:text-5xl">
                      {loading ? "--" : pad(unit.value)}
                    </p>
                    <p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-widest text-cream/95 sm:text-xs">
                      {unit.label}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-7 inline-flex items-center justify-center gap-2 text-xs text-cream/95 sm:text-sm">
              <Lock className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              Your plan is active. Your leads unlock automatically at launch (Indian Standard Time).
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
