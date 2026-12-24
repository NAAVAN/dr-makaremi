import type { Locale, VideoSpeech, VideoSpokenLanguage } from '@makaremi/shared';

export const SPOKEN_LANGUAGE_ORDER: VideoSpokenLanguage[] = ['fa', 'fr', 'en', 'bilingual'];

export function resolveVideoSpokenLanguage(video: VideoSpeech): VideoSpokenLanguage {
  if (
    video.spoken_language === 'fa' ||
    video.spoken_language === 'fr' ||
    video.spoken_language === 'en' ||
    video.spoken_language === 'bilingual'
  ) {
    return video.spoken_language;
  }
  const t0 = video.translations?.[0];
  if (t0 && /[\u0600-\u06FF]/.test(t0.title || '')) return 'fa';
  const code = (t0?.languages_code || '').toLowerCase();
  if (code.startsWith('fr')) return 'fr';
  if (code.startsWith('en')) return 'en';
  return 'fa';
}

export function getSpokenLanguageLabel(lang: VideoSpokenLanguage, locale: Locale): string {
  if (locale === 'fa') {
    switch (lang) {
      case 'fa':
        return 'فارسی';
      case 'fr':
        return 'فرانسوی';
      case 'en':
        return 'انگلیسی';
      case 'bilingual':
        return 'دوزبانه';
    }
  }
  if (locale === 'fr') {
    switch (lang) {
      case 'fa':
        return 'Persan';
      case 'fr':
        return 'Français';
      case 'en':
        return 'Anglais';
      case 'bilingual':
        return 'Bilingue';
    }
  }
  switch (lang) {
    case 'fa':
      return 'Persian';
    case 'fr':
      return 'French';
    case 'en':
      return 'English';
    case 'bilingual':
      return 'Bilingual';
  }
}

export function getSpokenLanguageBadgeClasses(lang: VideoSpokenLanguage): string {
  switch (lang) {
    case 'fa':
      return 'bg-emerald-950/85 text-emerald-100 border-emerald-500/40';
    case 'fr':
      return 'bg-indigo-950/85 text-indigo-100 border-indigo-400/40';
    case 'en':
      return 'bg-sky-950/85 text-sky-100 border-sky-400/40';
    case 'bilingual':
      return 'bg-amber-950/85 text-amber-100 border-amber-400/40';
  }
}
