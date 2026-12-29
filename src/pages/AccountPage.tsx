import { useEffect, useState } from 'react';
import { User as UserIcon, HeartHandshake, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { HELP_STATUS_META, type Donation, type HelpRequest, type User } from '../types';
import { DemoBadge } from '../components/DemoBadge';

interface AccountPageProps {
  user: User;
  onGoAdmin?: () => void;
}

export function AccountPage({ user, onGoAdmin }: AccountPageProps) {
  const [myRequests, setMyRequests] = useState<HelpRequest[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getHelpRequests({ mine: true }).catch(() => ({ requests: [] })),
      api.getDonations(true).catch(() => ({ donations: [] })),
    ])
      .then(([reqRes, donRes]) => {
        setMyRequests(reqRes.requests || []);
        setDonations(donRes.donations || []);
      })
      .finally(() => setLoading(false));
  }, [user.id]);

  return (
    <div className="space-y-6">
      <div className="pf-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#F7F6F3] text-[#1A1A1A]">
            <UserIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-[#1A1A1A]">{user.name}</h1>
            <div className="text-xs text-[#6B6B68]">{user.email}</div>
          </div>
        </div>
        {user.role === 'admin' && onGoAdmin && (
          <button
            type="button"
            onClick={onGoAdmin}
            className="pf-btn-primary px-4 py-2 text-xs font-semibold"
          >
            เปิดแดชบอร์ดหลังบ้าน (/admin)
          </button>
        )}
      </div>

      {loading ? (
        <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">กำลังโหลดประวัติ...</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="pf-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
              <AlertTriangle className="h-4 w-4 text-[#9F2F2D]" />
              ประวัติแจ้งเหตุของฉัน ({myRequests.length})
            </h2>
            {myRequests.length === 0 ? (
              <p className="mt-3 text-xs text-[#6B6B68]">ยังไม่มีคำร้องขอความช่วยเหลือในบัญชีนี้</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {myRequests.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-[#1A1A1A]">
                          {r.tracking_code}
                        </span>
                        <DemoBadge show={r.is_demo} />
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${HELP_STATUS_META[r.status].badgeClass}`}
                      >
                        {HELP_STATUS_META[r.status].label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#2F3437]">{r.description}</p>
                    {r.response_note && (
                      <div className="mt-2 rounded bg-[#E1F3FE] px-2.5 py-1.5 text-[11px] text-[#1F6C9F]">
                        ศูนย์ฯ: {r.response_note}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="pf-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
              <HeartHandshake className="h-4 w-4 text-[#346538]" />
              ประวัติการบริจาคของฉัน ({donations.length})
            </h2>
            {donations.length === 0 ? (
              <p className="mt-3 text-xs text-[#6B6B68]">ยังไม่มีรายการบริจาคในบัญชีนี้</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {donations.map((d) => (
                  <div key={d.id} className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#1A1A1A]">{d.items_summary}</span>
                        <DemoBadge show={d.is_demo} />
                      </div>
                      <span className="rounded-full bg-[#EDF3EC] px-2 py-0.5 text-[11px] font-medium text-[#346538]">
                        {d.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#6B6B68]">
                      จำนวน {d.quantity} • {d.request_title || 'บริจาคทั่วไป'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
