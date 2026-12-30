import { useState } from 'react';
import { Shield, X } from 'lucide-react';
import { api } from '../lib/api';
import type { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
  onEnterAdmin?: () => void;
}

export function AuthModal({ open, onClose, onAuthenticated, onEnterAdmin }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ name, email, phone, password });
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoAdminQuickLogin() {
    const demoEmail = 'admin@projectflood.demo';
    const demoPass = 'admin1234';
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
    setLoading(true);
    try {
      const res = await api.login(demoEmail, demoPass);
      onAuthenticated(res.user);
      onClose();
      if (res.user.role === 'admin') {
        onEnterAdmin?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="pf-animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="pf-animate-sheet w-full max-w-md rounded-t-2xl border border-[#EAEAEA] bg-white p-6 sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1A1A1A]">
            {mode === 'login' ? 'เข้าสู่ระบบสมาชิก' : 'สมัครสมาชิกใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="rounded-md p-1 text-[#6B6B68] hover:bg-[#F7F6F3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[#6B6B68]">
          แจ้งเหตุด่วนและดูจุดปลอดภัยได้ทันทีโดยไม่ต้องเข้าสู่ระบบ
        </p>

        {mode === 'login' && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-[#EAEAEA] bg-[#F7F6F3] px-3 py-2 text-xs text-[#2F3437]">
            <span>บัญชีสมาชิกทดลอง:</span>
            <button
              type="button"
              onClick={() => {
                setEmail('member@projectflood.demo');
                setPassword('member1234');
              }}
              className="font-mono font-medium text-[#1F6C9F] underline"
            >
              กรอกบัญชี Member
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#2F3437]">ชื่อ-นามสกุล</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
                  placeholder="ชื่อของคุณ"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2F3437]">เบอร์โทรศัพท์</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
                  placeholder="08x-xxx-xxxx"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#2F3437]">อีเมล</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#2F3437]">รหัสผ่าน</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm focus:border-[#1A1A1A] focus:outline-none"
              placeholder="อย่างน้อย 6 ตัวอักษร"
            />
          </div>

          {error && (
            <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="pf-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? 'กำลังดำเนินการ...' : mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
          </button>

          {mode === 'login' && password.trim() === 'gg1234' && (
            <button
              type="button"
              disabled={loading}
              onClick={handleDemoAdminQuickLogin}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1A1A1A] bg-[#F7F6F3] px-3 py-2.5 text-xs font-semibold text-[#1A1A1A] hover:bg-[#EAEAEA] disabled:opacity-50"
            >
              <Shield className="h-3.5 w-3.5" />
              {loading ? 'กำลังเข้าสู่ระบบ Admin...' : 'เข้าสู่ระบบ User Demo Admin อัตโนมัติ'}
            </button>
          )}
        </form>

        <div className="mt-4 text-center text-xs text-[#6B6B68]">
          {mode === 'login' ? (
            <>
              ยังไม่มีบัญชี?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className="font-semibold text-[#1A1A1A] underline"
              >
                สมัครสมาชิกใหม่
              </button>
            </>
          ) : (
            <>
              มีบัญชีอยู่แล้ว?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="font-semibold text-[#1A1A1A] underline"
              >
                เข้าสู่ระบบ
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
