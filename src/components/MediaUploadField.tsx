import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Trash2, Video } from 'lucide-react';
import { uploadMediaToStorage, type MediaUploadScope } from '../services/localMediaService';

interface MediaUploadFieldProps {
  scope: MediaUploadScope;
  label: string;
  valueUrl: string;
  onChangeUrl: (url: string, mediaType: 'image' | 'video') => void;
  allowVideo?: boolean;
  mediaConfigured?: boolean;
}

export const MediaUploadField: React.FC<MediaUploadFieldProps> = ({
  scope,
  label,
  valueUrl,
  onChangeUrl,
  allowVideo = true,
  mediaConfigured = true,
}) => {
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadMediaToStorage(file, scope);
      const kind: 'image' | 'video' = uploaded.mimeType.startsWith('video/') ? 'video' : 'image';
      setMediaKind(kind);
      onChangeUrl(uploaded.url, kind);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بارگذاری فایل در YadakimoonMedia');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const accept = allowVideo ? 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/gif';
  const isVideoUrl = mediaKind === 'video' || /\.(mp4|webm)(\?|$)/i.test(valueUrl);

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">ذخیره‌سازی مستقیم در YadakimoonMedia Storage</span>
      </div>

      {!mediaConfigured && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
          برای آپلود مستقیم رسانه در YadakimoonMedia، متغیرهای <span className="font-tech font-bold">YADAKIMOON_MEDIA_URL</span> و{' '}
          <span className="font-tech font-bold">YADAKIMOON_MEDIA_SERVICE_KEY</span> و{' '}
          <span className="font-tech font-bold">YADAKIMOON_MEDIA_BUCKET</span> را در بخش Secrets پروژه ثبت کنید.
        </div>
      )}

      {valueUrl ? (
        <div className="space-y-2">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900">
            {isVideoUrl ? (
              <video src={valueUrl} controls className="w-full max-h-48 object-cover" />
            ) : (
              <img src={valueUrl} alt={label} className="w-full max-h-48 object-cover" />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              رسانه با موفقیت در YadakimoonMedia ذخیره شد
            </span>
            <button
              type="button"
              onClick={() => onChangeUrl('', 'image')}
              className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف رسانه</span>
            </button>
          </div>
        </div>
      ) : (
        <label className="flex items-center justify-center gap-2 py-4 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 hover:border-amber-500 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer transition-colors">
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
              <span>در حال آپلود مستقیم به YadakimoonMedia...</span>
            </>
          ) : (
            <>
              <ImagePlus className="w-4 h-4 text-amber-500" />
              {allowVideo && <Video className="w-4 h-4 text-slate-400" />}
              <span>انتخاب و آپلود {allowVideo ? 'تصویر یا ویدئو (حداکثر ۸ مگابایت)' : 'تصویر (حداکثر ۸ مگابایت)'}</span>
            </>
          )}
          <input type="file" accept={accept} disabled={uploading} onChange={(e) => void handleFile(e)} className="sr-only" />
        </label>
      )}

      {errorMsg && (
        <p className="text-xs text-rose-600 dark:text-rose-400 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
