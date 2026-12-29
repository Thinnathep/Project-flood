export function DemoBadge({ show }: { show?: boolean }) {
  if (!show) return null;
  return (
    <span
      title="ข้อมูลตัวอย่างสำหรับทดสอบระบบ สามารถล้างออกได้จากหน้าแอดมิน"
      className="inline-flex shrink-0 items-center rounded-full border border-[#E5E4DF] bg-[#F3F2EE] px-2 py-0.5 text-[10px] font-medium tracking-wide text-[#6B6B68]"
    >
      ทดลอง
    </span>
  );
}
