import { BookOpen } from 'lucide-react';

interface ShlokaCardProps {
  shlokaRef: string;
  sanskrit: string;
  hindi: string;
}

export function ShlokaCard({ shlokaRef, sanskrit, hindi }: ShlokaCardProps) {
  return (
    <div className="mb-3.5 rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-b from-[#231B17] to-[#1A1412] p-4 shadow-[0_4px_24px_rgba(0,0,0,0.35)]">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-[#E7C666]">
          <BookOpen className="h-3 w-3" />
          {shlokaRef}
        </span>
      </div>

      <p className="font-devanagari whitespace-pre-line text-[15px] leading-relaxed font-medium text-[#F5EFE6]/95">
        {sanskrit}
      </p>

      {hindi && (
        <div className="mt-3 border-t border-[#D4AF37]/15 pt-2.5">
          <p className="font-devanagari text-[13.5px] leading-relaxed text-[#C9BEB0]">
            {hindi}
          </p>
        </div>
      )}
    </div>
  );
}
