import { useState } from 'react';
import { Upload, Link as LinkIcon, X, Image as ImageIcon } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/imageUpload';

interface ImagePickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

export function ImagePicker({ value, onChange, label = 'แนบรูปภาพ (ไม่บังคับ)' }: ImagePickerProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onChange(dataUrl);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'อัปโหลดรูปไม่สำเร็จ');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700">{label}</label>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${
              mode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Upload className="h-3 w-3" /> อัปโหลดจากเครื่อง
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${
              mode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <LinkIcon className="h-3 w-3" /> วางลิงก์ URL
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 hover:border-sky-400 hover:bg-sky-50/40">
          <ImageIcon className="h-4 w-4 text-sky-600" />
          <span>{busy ? 'กำลังบีบอัดรูปภาพ...' : 'คลิกเลือกรูปภาพ (บีบอัดอัตโนมัติ)'}</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            disabled={busy}
            className="hidden"
          />
        </label>
      ) : (
        <input
          type="url"
          value={value.startsWith('data:') ? '' : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://example.com/photo.jpg"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
        />
      )}

      {err && <p className="text-xs text-rose-600">{err}</p>}

      {value && (
        <div className="relative inline-block overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <img
            src={value}
            alt="ตัวอย่างรูปที่แนบ"
            className="h-28 max-w-xs object-cover"
          />
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900"
            title="ลบรูปภาพ"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
