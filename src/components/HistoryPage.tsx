import { useEffect, useState } from 'react';
import { api } from '../api';
import { formatShortDate, formatTime12Hour } from '../i18n';
import type { HistoryResponse } from '../types';

export function HistoryPage() {
  const [range, setRange] = useState<'daily' | 'weekly'>('weekly');
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getHistory(range)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load history.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold text-[#25352C]">
            Medication history
          </h2>
          <p className="mt-2 text-[17px] text-[#506357]">
            A simple record of taken and missed doses to share with family or your doctor.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#D6DFD2] bg-white p-1">
          <button
            type="button"
            onClick={() => setRange('daily')}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer ${
              range === 'daily' ? 'bg-[#315C45] text-white' : 'text-[#506357] hover:text-[#25352C]'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setRange('weekly')}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer ${
              range === 'weekly' ? 'bg-[#315C45] text-white' : 'text-[#506357] hover:text-[#25352C]'
            }`}
          >
            Last 7 days
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FBEAE8] px-5 py-4 text-[15px] text-[#922C2C]">{error}</div>
      )}

      {loading && !data && <div className="h-64 animate-pulse rounded-2xl bg-white" />}

      {data && (
        <>
          {/* Summary metrics */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
              <p className="text-[14px] text-[#506357]">Logged doses</p>
              <p className="mt-2 font-display text-3xl font-semibold text-[#25352C] tabular-nums">
                {data.summary.total}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
              <p className="text-[14px] text-[#506357]">Taken on record</p>
              <p className="mt-2 font-display text-3xl font-semibold text-[#315C45] tabular-nums">
                {data.summary.taken}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
              <p className="text-[14px] text-[#506357]">Marked not taken</p>
              <p className="mt-2 font-display text-3xl font-semibold text-[#922C2C] tabular-nums">
                {data.summary.missed}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D6DFD2] bg-[#E4EDE5] p-6">
              <p className="text-[14px] text-[#25352C]">Adherence rate</p>
              <p className="mt-2 font-display text-3xl font-semibold text-[#315C45] tabular-nums">
                {data.summary.adherencePercent}%
              </p>
            </div>
          </section>

          {/* Daily bar summary for weekly view */}
          {range === 'weekly' && (
            <section className="rounded-2xl border border-[#D6DFD2] bg-white p-6">
              <h3 className="font-display text-xl font-semibold text-[#25352C]">
                Daily completion overview
              </h3>
              <div className="mt-6 grid grid-cols-7 gap-3">
                {data.dailySummary.map((day) => {
                  const pct = day.total > 0 ? Math.round((day.taken / day.total) * 100) : 0;
                  return (
                    <div key={day.date} className="flex flex-col items-center gap-2">
                      <span className="text-[12px] font-semibold text-[#25352C] tabular-nums">
                        {day.taken}/{day.total}
                      </span>
                      <div className="flex h-28 w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-lg bg-[#F7F1E3]">
                        <div
                          className="w-full rounded-t-lg bg-[#315C45] transition-all"
                          style={{ height: `${Math.max(pct, day.total > 0 ? 10 : 0)}%` }}
                          title={`${day.taken} taken, ${day.missed} missed on ${day.date}`}
                        />
                      </div>
                      <span className="text-center text-[12px] text-[#506357]">
                        {new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', {
                          weekday: 'short',
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Chronological log table */}
          <section className="overflow-hidden rounded-2xl border border-[#D6DFD2] bg-white">
            <div className="border-b border-[#D6DFD2] px-6 py-4">
              <h3 className="font-display text-xl font-semibold text-[#25352C]">Dose log</h3>
            </div>
            {data.logs.length === 0 ? (
              <p className="px-6 py-10 text-center text-[16px] text-[#506357]">
                No doses logged in this period yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#D6DFD2] bg-[#F7F1E3]/60 text-[14px] text-[#506357]">
                      <th className="px-6 py-3 font-semibold">Date</th>
                      <th className="px-6 py-3 font-semibold">Time</th>
                      <th className="px-6 py-3 font-semibold">Medicine</th>
                      <th className="px-6 py-3 font-semibold">Status</th>
                      <th className="px-6 py-3 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6DFD2] text-[15px]">
                    {data.logs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F7F1E3]/40">
                        <td className="px-6 py-4 text-[#25352C] whitespace-nowrap">
                          {formatShortDate(log.logDate)}
                        </td>
                        <td className="px-6 py-4 text-[#506357] tabular-nums whitespace-nowrap">
                          {formatTime12Hour(log.timeOfDay)}
                        </td>
                        <td className="px-6 py-4 font-semibold text-[#25352C]">
                          {log.medicineName}{' '}
                          <span className="font-normal text-[#506357]">{log.strength}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              log.status === 'taken' ? 'text-[#315C45]' : 'text-[#922C2C]'
                            }`}
                          >
                            {log.status === 'taken' ? 'Taken' : 'Not taken'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-[#506357]">{log.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
