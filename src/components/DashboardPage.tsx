import { AlertCircle, CheckCircle2, FileUp, Mic, Square, Users, Volume2 } from 'lucide-react';
import { formatTime12Hour, getStrings } from '../i18n';
import type { AppPage, DashboardData, ReminderItem, SupportedLang } from '../types';

interface DashboardPageProps {
  data: DashboardData | null;
  loading: boolean;
  language: SupportedLang;
  playingId: string | null;
  onPlayReminder: (reminder: ReminderItem) => void;
  onStopAudio: () => void;
  onConfirmDose: (scheduleId: string, status: 'taken' | 'not_taken') => void;
  onNavigate: (page: AppPage) => void;
}

export function DashboardPage({
  data,
  loading,
  language,
  playingId,
  onPlayReminder,
  onStopAudio,
  onConfirmDose,
  onNavigate,
}: DashboardPageProps) {
  const t = getStrings(language);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-[#E4EDE5]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-[#D6DFD2] bg-white p-8 text-center">
        <p className="text-[17px] text-[#506357]">Could not load today’s schedule right now.</p>
      </div>
    );
  }

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? t.dashboard.morning : hour < 17 ? t.dashboard.afternoon : t.dashboard.evening;

  const formattedDate = new Date(`${data.date}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const next = data.nextReminder;
  const totalToday = data.counts.scheduledToday;
  const progressPct = totalToday > 0 ? Math.round((data.counts.taken / totalToday) * 100) : 0;

  const groupBucket = (hhmm: string) => {
    const h = Number(hhmm.split(':')[0]);
    if (h < 12) return 'Morning';
    if (h < 17) return 'Afternoon';
    if (h < 20) return 'Evening';
    return 'Night';
  };
  const buckets = (['Morning', 'Afternoon', 'Evening', 'Night'] as const).map((label) => {
    const items = data.todaySchedule.filter((r) => groupBucket(r.timeOfDay) === label);
    return {
      label,
      total: items.length,
      taken: items.filter((i) => i.todayStatus === 'taken').length,
    };
  });

  return (
    <div className="space-y-8">
      {/* Greeting & Quick Action */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[15px] text-[#506357]">{formattedDate}</p>
          <h2 className="mt-1 font-display text-[clamp(1.9rem,3.2vw,2.5rem)] font-semibold leading-tight text-[#25352C]">
            {greeting}, {data.user.name}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D6DFD2] bg-white px-5 py-3 text-[16px] font-semibold text-[#315C45] transition-colors hover:bg-[#E4EDE5] cursor-pointer whitespace-nowrap"
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
            <span>{t.actions.askMedicine}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#315C45] px-6 py-3 text-[16px] font-semibold text-white transition-colors hover:bg-[#264836] cursor-pointer whitespace-nowrap"
          >
            <FileUp className="h-5 w-5" aria-hidden="true" />
            <span>{t.actions.uploadPrescription}</span>
          </button>
        </div>
      </div>

      {/* Pending verification notice */}
      {data.counts.unverifiedPrescriptions > 0 && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-[#FBF0DC] px-6 py-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#8A520F]" aria-hidden="true" />
            <div>
              <p className="text-[16px] font-semibold text-[#25352C]">
                {data.counts.unverifiedPrescriptions} {t.dashboard.needsVerification}
              </p>
              <p className="text-[14px] text-[#506357]">
                DawaCheck waits for your review before creating any reminder times.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('verify')}
            className="min-h-[46px] rounded-xl bg-white px-5 py-2.5 text-[15px] font-semibold text-[#8A520F] transition-colors hover:bg-[#F7F1E3] cursor-pointer whitespace-nowrap"
          >
            Review now
          </button>
        </div>
      )}

      {/* Next upcoming reminder focal card */}
      {next && (
        <section className="rounded-2xl bg-[#315C45] p-6 text-white sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="text-[14px] font-medium text-[#E4EDE5]">
                {t.dashboard.nextReminder} · <span className="tabular-nums">{formatTime12Hour(next.timeOfDay)}</span>
              </p>
              <h3 className="mt-2 font-display text-[clamp(1.7rem,2.8vw,2.2rem)] font-semibold">
                {next.medicineName} {next.strength}
              </h3>
              <p className="mt-1.5 text-[16px] text-[#E4EDE5]">
                {next.dosage} · {next.mealContext || next.timing}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => (playingId === next.id ? onStopAudio() : onPlayReminder(next))}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-[#E4EDE5] px-5 py-3 text-[16px] font-semibold text-[#25352C] transition-colors hover:bg-white cursor-pointer whitespace-nowrap"
              >
                {playingId === next.id ? (
                  <>
                    <Square className="h-5 w-5" aria-hidden="true" />
                    <span>{t.actions.stopAudio}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    <span>{t.actions.listen}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onConfirmDose(next.id, 'taken')}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-xl bg-white px-6 py-3 text-[16px] font-semibold text-[#315C45] transition-colors hover:bg-[#F7F1E3] cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>{t.actions.taken}</span>
              </button>
              <button
                type="button"
                onClick={() => onConfirmDose(next.id, 'not_taken')}
                className="inline-flex min-h-[54px] items-center rounded-xl border border-white/40 px-4 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <span>{t.actions.notTaken}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Time-of-day routine progress */}
      {totalToday > 0 && (
        <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-semibold text-[#25352C]">Today’s progress</h3>
            <p className="text-[15px] font-semibold text-[#315C45] tabular-nums">
              {data.counts.taken} of {totalToday} doses taken ({progressPct}%)
            </p>
          </div>
          <div
            className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#E4EDE5]"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Today’s medication progress"
          >
            <div
              className="h-full rounded-full bg-[#315C45] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {buckets.map((b) => (
              <div key={b.label} className="flex items-baseline justify-between rounded-xl bg-[#F7F1E3]/70 px-4 py-3">
                <span className="text-[15px] font-medium text-[#25352C]">{b.label}</span>
                <span className="text-[15px] font-semibold text-[#506357] tabular-nums">
                  {b.total === 0 ? 'None' : `${b.taken}/${b.total} taken`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4-column metric overview */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <p className="text-[14px] text-[#506357]">{t.dashboard.scheduledToday}</p>
          <p className="mt-2 font-display text-3xl font-semibold text-[#25352C] tabular-nums">
            {data.counts.scheduledToday}
          </p>
          <p className="mt-1 text-[13px] text-[#506357] tabular-nums">
            {data.counts.verifiedMedicines} verified medicines
          </p>
        </div>

        <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <p className="text-[14px] text-[#506357]">{t.dashboard.takenToday}</p>
          <p className="mt-2 font-display text-3xl font-semibold text-[#315C45] tabular-nums">
            {data.counts.taken}
          </p>
          <p className="mt-1 text-[13px] text-[#506357]">Confirmed doses</p>
        </div>

        <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
          <p className="text-[14px] text-[#506357]">{t.dashboard.pendingToday}</p>
          <p className="mt-2 font-display text-3xl font-semibold text-[#25352C] tabular-nums">
            {data.counts.pending}
          </p>
          <p className="mt-1 text-[13px] text-[#506357] tabular-nums">
            {data.counts.missed > 0 ? `${data.counts.missed} marked not taken` : 'All remaining ahead'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D6DFD2] bg-[#E4EDE5] p-6">
          <p className="text-[14px] text-[#25352C]">{t.dashboard.weeklyAdherence}</p>
          <p className="mt-2 font-display text-3xl font-semibold text-[#315C45] tabular-nums">
            {data.counts.weeklyAdherencePercent}%
          </p>
          <p className="mt-1 text-[13px] text-[#506357] tabular-nums">
            Across {data.counts.weeklyLogsTotal} logged doses
          </p>
        </div>
      </section>

      {/* Today's schedule list */}
      <section>
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-2xl font-semibold text-[#25352C]">
            {t.dashboard.todaySchedule}
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('reminders')}
            className="text-[15px] font-semibold text-[#315C45] hover:underline cursor-pointer whitespace-nowrap"
          >
            View all reminders
          </button>
        </div>

        {data.todaySchedule.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-[#D6DFD2] bg-white p-8 text-center">
            <p className="text-[17px] text-[#506357]">
              No reminders scheduled yet. Upload and verify a prescription to add your daily times.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('upload')}
              className="mt-5 min-h-[48px] rounded-xl bg-[#315C45] px-6 py-3 text-[16px] font-semibold text-white hover:bg-[#264836] cursor-pointer"
            >
              {t.actions.uploadPrescription}
            </button>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#D6DFD2] overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white">
            {data.todaySchedule.map((item) => {
              const isTaken = item.todayStatus === 'taken';
              const isMissed = item.todayStatus === 'not_taken';
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-5">
                    <div className="min-w-[84px] pt-0.5 text-[16px] font-semibold text-[#315C45] tabular-nums">
                      {formatTime12Hour(item.timeOfDay)}
                    </div>
                    <div>
                      <p className="text-[18px] font-semibold text-[#25352C]">
                        {item.medicineName}{' '}
                        <span className="font-normal text-[#506357]">{item.strength}</span>
                      </p>
                      <p className="mt-0.5 text-[15px] text-[#506357]">
                        {item.dosage} · {item.mealContext || item.timing}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
                    {isTaken && (
                      <span className="text-[15px] font-semibold text-[#315C45]">
                        Taken today
                      </span>
                    )}
                    {isMissed && (
                      <span className="text-[15px] font-semibold text-[#922C2C]">
                        Not taken
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => (playingId === item.id ? onStopAudio() : onPlayReminder(item))}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#E4EDE5] px-4 py-2 text-[15px] font-semibold text-[#25352C] hover:bg-[#CFE0D1] cursor-pointer whitespace-nowrap"
                    >
                      {playingId === item.id ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      <span>{playingId === item.id ? t.actions.stopAudio : t.actions.listen}</span>
                    </button>
                    {!isTaken && (
                      <button
                        type="button"
                        onClick={() => onConfirmDose(item.id, 'taken')}
                        className="min-h-[44px] rounded-xl bg-[#315C45] px-4 py-2 text-[15px] font-semibold text-white hover:bg-[#264836] cursor-pointer whitespace-nowrap"
                      >
                        {t.actions.taken}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Family caregiver peace-of-mind card */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#D6DFD2] bg-[#E4EDE5]/65 p-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <Users className="mt-0.5 h-6 w-6 shrink-0 text-[#315C45]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-lg font-semibold text-[#25352C]">
              Keep family informed
            </h3>
            <p className="text-[15px] text-[#506357]">
              Set up trusted caregivers to receive a gentle check-in whenever a dose is marked Not Taken.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('caregivers')}
          className="min-h-[46px] rounded-xl bg-white px-5 py-2.5 text-[15px] font-semibold text-[#315C45] transition-colors hover:bg-[#F7F1E3] cursor-pointer whitespace-nowrap"
        >
          Manage family alerts
        </button>
      </section>
    </div>
  );
}
