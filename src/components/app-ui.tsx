import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Rosary,
  PrayingHands,
  LoaderCircle,
  Menu,
  Square,
  Sun,
  Volume2,
} from "@/components/icons";
import { speak, stopSpeaking, useSpeaking, useVoiceLoading } from "@/lib/speech";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useBackTo } from "@/lib/back";
import { t, type Lang } from "@/lib/lang";
import type { ToastMessage } from "@/lib/toast";
import { Words } from "./words";

const TABS = [
  { to: "/", label: t("Today", "Ngayon"), icon: Sun, exact: true },
  { to: "/bible", label: t("Bible", "Bibliya"), icon: BookOpen, exact: false },
  { to: "/rosary", label: t("Rosary", "Rosaryo"), icon: Rosary, exact: false },
  { to: "/prayers", label: t("Prayers", "Dasal"), icon: PrayingHands, exact: false },
  { to: "/more", label: t("More", "Iba pa"), icon: Menu, exact: false },
] as const;

export function BottomNav() {
  return (
    <nav
      aria-label={t("Main", "Pangunahin")}
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ to, label, icon: Icon, exact }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact }}
              className="group flex min-h-(--nav-height) flex-col items-center justify-center gap-1 text-tab font-medium text-muted-foreground data-[status=active]:text-foreground"
            >
              <span className="flex h-7 w-14 max-w-full items-center justify-center rounded-full group-data-[status=active]:bg-secondary">
                <Icon className="size-5.5 group-data-[status=active]:text-primary" aria-hidden />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Shows the messages of lib/toast.ts, above the navigation or whatever bar is open. */
export function Toaster() {
  const [msg, setMsg] = useState<ToastMessage | null>(null);
  useEffect(() => {
    const on = (e: Event) => setMsg((e as CustomEvent<ToastMessage>).detail);
    window.addEventListener("sc-toast", on);
    return () => window.removeEventListener("sc-toast", on);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => setMsg(null), msg.action ? 7000 : 3000);
    return () => clearTimeout(timer);
  }, [msg]);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(max(var(--above-nav),var(--bottom-bar))+12px)] z-50 flex justify-center px-4"
    >
      {msg && (
        <div className="pointer-events-auto flex max-w-xl items-center gap-1 rounded-3xl bg-foreground px-5 text-background shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]">
          <span className="py-2.5">{msg.text}</span>
          {msg.action && (
            <button
              type="button"
              onClick={() => {
                msg.action?.run();
                setMsg(null);
              }}
              className="-mr-3 min-h-11 shrink-0 px-3 font-semibold underline underline-offset-4"
            >
              {msg.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Goes back to the page this one was opened from, or to its parent `to` (see lib/back.ts). */
export function BackLink({ to, label }: { to?: string | undefined; label: string }) {
  const back = useBackTo(to, label);
  return (
    <button
      type="button"
      onClick={back.go}
      className="-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-lg pr-3 text-muted-foreground"
    >
      <ChevronLeft className="size-5" aria-hidden /> {back.label}
    </button>
  );
}

export function Page({
  title,
  subtitle,
  back,
  action,
  ribbon = false,
  compact = false,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { to?: string | undefined; label: string };
  action?: ReactNode;
  ribbon?: boolean;
  /** A smaller title, for a screen where the prayer matters more than its name. */
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="pt-safe relative mx-auto max-w-xl px-4 pb-32">
      {ribbon && <div className="ribbon right-6" aria-hidden />}
      <header className={compact ? "mb-3 pt-2" : `mb-6 ${back ? "pt-2" : "pt-8"}`}>
        {back && <BackLink to={back.to} label={back.label} />}
        <div className={`flex justify-between gap-3 ${compact ? "items-center" : "items-start"}`}>
          <h1
            className={`min-w-0 font-serif font-semibold leading-[1.1] ${compact ? "text-heading" : "text-page"} ${ribbon ? "pr-10" : ""}`}
          >
            {title}
          </h1>
          {action}
        </div>
        {subtitle && <div className="mt-2 text-muted-foreground">{subtitle}</div>}
      </header>
      {children}
    </main>
  );
}

export function Section({
  title,
  aside,
  children,
  className = "",
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mt-9 ${className}`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="font-serif text-heading font-semibold leading-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`card-surface p-5 ${className}`}>{children}</section>;
}

/** Read-along for a prayer: the reading id and where each spoken part starts (prayerReading). */
export interface PrayerRead {
  rid: string;
  at: Record<string, number>;
}

/** Shows ℣/℟ and parenthesised directions in rubric red, as a missal does. */
function PrayerLine({ line, read, k }: { line: string; read?: PrayerRead | undefined; k: string }) {
  const vr = /^([VR])\.\s*/.exec(line);
  const body = vr ? line.slice(vr[0].length) : line;
  const parts = body.split(/(\([^)]*\))/);
  return (
    <>
      {vr && (
        <span
          className="mr-1 font-semibold text-rubric"
          aria-label={vr[1] === "V" ? t("Leader", "Namumuno") : t("All", "Lahat")}
        >
          {vr[1] === "V" ? "℣." : "℟."}
        </span>
      )}
      {parts.map((p, i) =>
        p.startsWith("(") ? (
          <span key={i} className="text-[0.9em] italic text-rubric">
            {p}
          </span>
        ) : read && read.at[`${k}.${i}`] !== undefined ? (
          <Words key={i} text={p} rid={read.rid} base={read.at[`${k}.${i}`]} />
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function PrayerText({
  text,
  className = "",
  read,
}: {
  text: string;
  className?: string;
  /** Light up words while this prayer is read aloud (see prayerReading). */
  read?: PrayerRead | undefined;
}) {
  return (
    <div className={`scripture space-y-4 ${className}`}>
      {text.split("\n\n").map((para, i) => (
        <p key={i}>
          {para.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              <PrayerLine line={line} read={read} k={`${i}.${j}`} />
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

type BtnVariant = "primary" | "outline" | "ghost" | "quiet";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-primary text-primary-foreground",
  outline: "border border-input bg-card text-foreground",
  ghost: "text-foreground",
  quiet: "bg-secondary text-foreground",
};
const BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-1.5 text-center font-semibold leading-snug transition-transform active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

export function Btn({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return <button type="button" {...props} className={`${BASE} ${BTN[variant]} ${className}`} />;
}

/** For something Undo can't bring back: the first tap asks, the second does it. */
export function ConfirmBtn({
  children,
  ask,
  yes,
  onConfirm,
  className = "",
}: {
  children: ReactNode;
  ask: string;
  yes: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Btn variant="outline" className={className} onClick={() => setAsking(true)}>
        {children}
      </Btn>
    );
  return (
    <div role="group" aria-label={ask} className={className}>
      <p>{ask}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn
          variant="outline"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {yes}
        </Btn>
        <Btn variant="quiet" autoFocus onClick={() => setAsking(false)}>
          {t("Keep it", "Huwag alisin")}
        </Btn>
      </div>
    </div>
  );
}

export const btnClass = (variant: BtnVariant = "primary", extra = "") =>
  `${BASE} ${BTN[variant]} ${extra}`;

export function IconBtn({
  label,
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`inline-flex size-12 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary active:bg-secondary disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function ListenButton({
  id,
  text,
  label = t("Listen", "Pakinggan"),
  lang,
  className = "",
}: {
  id: string;
  text: string;
  label?: string;
  /** Language of `text`; defaults to the app language. Scripture passes "en". */
  lang?: Lang;
  className?: string;
}) {
  const speaking = useSpeaking();
  const on = speaking === id;
  const loading = useVoiceLoading(id);
  return (
    <button
      type="button"
      onClick={() => (on ? stopSpeaking() : speak(id, text, undefined, lang))}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-1 font-semibold leading-snug ${on ? "bg-primary text-primary-foreground" : "bg-secondary"} ${className}`}
      aria-pressed={on}
    >
      {on && loading !== null ? (
        <>
          <LoaderCircle className="size-5" aria-hidden />
          <LoadingLabel done={loading} />
        </>
      ) : (
        <>
          {on ? (
            <Square className="size-4" aria-hidden />
          ) : (
            <Volume2 className="size-5" aria-hidden />
          )}
          {on ? t("Stop", "Ihinto") : label}
        </>
      )}
    </button>
  );
}

/** "Loading voice… 40%": the voice is preparing the reading so it can play without lags. */
export function LoadingLabel({ done }: { done: number }) {
  const pct = Math.round(done * 100);
  return (
    <span aria-live="polite">
      {t("Loading voice…", "Inihahanda ang boses…")}
      {pct > 0 ? ` ${pct}%` : ""}
    </span>
  );
}

/**
 * Floating control while a Bible chapter or Mass reading is read aloud, so it can be stopped
 * (and its loading seen) after scrolling away from the Listen button.
 */
export function NowReading() {
  const speaking = useSpeaking();
  const loading = useVoiceLoading(speaking ?? undefined);
  if (!speaking || !/^(bible|mass)-/.test(speaking)) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(var(--above-nav),var(--bottom-bar))+12px)] z-40 flex justify-center px-4">
      <button
        type="button"
        onClick={stopSpeaking}
        className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-foreground px-5 font-semibold text-background shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]"
      >
        {loading !== null ? (
          <>
            <LoaderCircle className="size-5" aria-hidden />
            <LoadingLabel done={loading} />
          </>
        ) : (
          <>
            <Square className="size-4" aria-hidden /> {t("Stop reading", "Ihinto ang pagbasa")}
          </>
        )}
      </button>
    </div>
  );
}

/** One row of a ruled list. Use inside <List>. */
export function Row({
  title,
  detail,
  icon,
  trailing,
  className = "",
}: {
  title: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <span className={`flex min-h-14 items-center gap-3 px-4 py-3 ${className}`}>
      {icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{title}</span>
        {detail && (
          <span className="mt-0.5 block text-small leading-snug text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
      {trailing ?? <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
    </span>
  );
}

/** A heading that opens and closes what is under it, with its current value in view. */
export function Fold({
  title,
  value,
  open,
  onToggle,
  children,
}: {
  title: string;
  value: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b">
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-h-16 w-full items-center gap-3 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-serif text-heading font-semibold leading-tight">
              {title}
            </span>
            {!open && <span className="mt-0.5 block text-muted-foreground">{value}</span>}
          </span>
          <ChevronDown
            className={`size-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </h2>
      {open && <div className="pb-7 pt-1">{children}</div>}
    </section>
  );
}

export function List({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card-surface divide-y overflow-hidden ${className}`}>{children}</div>;
}

/** One of a few choices, as a button that shows which is chosen. */
export function Choice({
  active,
  onClick,
  children,
  className = "",
  ...rest
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      {...rest}
      className={`flex min-h-14 items-center gap-2 rounded-xl border px-4 font-semibold ${active ? "border-foreground bg-card" : "border-transparent bg-secondary"} ${className}`}
    >
      {children}
    </button>
  );
}

export function Switch({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-3">
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {detail && <span className="block text-small text-muted-foreground">{detail}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-control transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-card after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
      />
    </label>
  );
}
