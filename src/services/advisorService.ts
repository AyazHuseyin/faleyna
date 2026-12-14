// src/services/advisorService.ts
import api from './api';
import { getToken } from '../utils/storage';
import { RootStackParamList } from '../types/navigation';

export type KindCode =
  | 'coffee'
  | 'tarot'
  | 'dream'
  | 'palm'
  | 'katina'
  | 'iskambil'
  | 'angel'
  | 'numerology'
  | 'natal'
  | 'solar'
  | 'transit'
  | 'compatibility'
  | 'career_astro'
  | 'lunar'
  | 'karmic';

export const KIND_ORDER: KindCode[] = [
  'coffee',
  'palm',
  'tarot',
  'katina',
  'iskambil',
  'angel',
  'dream',
  'numerology',
  'natal',
  'compatibility',
  'career_astro',
  'lunar',
  'karmic',
  'solar',
  'transit',
];

export const KIND_META: Record<
  KindCode,
  {
    name: string;
    iconUrl: string;
    route: keyof RootStackParamList;
    description: string;
  }
> = {
  coffee: {
    name: 'Kahve Falı',
    iconUrl: 'kahve.png',
    route: 'CoffeeUpload',
    description: 'Fincanındaki sembolleri uzman yorumcularla keşfet.',
  },
  tarot: {
    name: 'Tarot',
    iconUrl: 'tarot-card.png',
    route: 'TarotCardSelection',
    description: 'Seçtiğin 3 kartla niyetinin ardındaki mesajları oku.',
  },
  dream: {
    name: 'Rüya Yorumu',
    iconUrl: 'ruya_rehberi.png',
    route: 'Dream',
    description: 'Gördüğün rüyaların sembollerini ve hissini çöz.',
  },
  natal: {
    name: 'Yıldız Haritası',
    iconUrl: 'starmap.png',
    route: 'StarMap',
    description: 'Doğum anındaki gökyüzü haritanla potansiyelini keşfet.',
  },
  solar: {
    name: 'Solar Return',
    iconUrl: 'burc-yorum.png',
    route: 'SolarReturn',
    description: 'Yeni yaşının temel temalarını ve fırsatlarını gör.',
  },
  transit: {
    name: 'Transit',
    iconUrl: 'transit.png',
    route: 'Transit',
    description: 'Seçtiğin dönemdeki gezegen geçişlerinin etkilerini incele.',
  },
  compatibility: {
    name: 'Aşk Uyumu',
    iconUrl: 'ask_uyumu.png',
    route: 'Compatibility',
    description: 'İki kişinin haritası arasındaki uyumu analiz et.',
  },
  palm: {
    name: 'El Falı',
    iconUrl: 'palm.png',
    route: 'PalmUpload',
    description: 'Avuç içi çizgilerinle karakter ve kader mesajlarını oku.',
  },
  katina: {
    name: 'Katina Aşk Falı',
    iconUrl: 'katina.png',
    route: 'KatinaSelection',
    description: '1 kartla başla, dilersen 3 veya 7 kart seçerek yorumunu derinleştir.',
  },
  iskambil: {
    name: 'İskambil Falı',
    iconUrl: 'iskambil.png',
    route: 'IskambilSelection',
    description: 'Geleneksel iskambil destesiyle yakın dönem kısmetini keşfet.',
  },
  angel: {
    name: 'Melek Kartları',
    iconUrl: 'angel.png',
    route: 'AngelSelection',
    description: 'Seçtiğin 3 melek kartıyla şefkatli ve şifalı mesajlar al.',
  },
  numerology: {
    name: 'Numeroloji',
    iconUrl: 'numerology.png',
    route: 'Numerology',
    description: 'Adın ve doğum tarihinle Yaşam Yolu ve Kader Sayını çöz.',
  },
  career_astro: {
    name: 'Kariyer & Para',
    iconUrl: 'career_astro.png',
    route: 'CareerAstro',
    description: 'İş, meslek, yetenekler ve finansal büyüme haritanı incele.',
  },
  lunar: {
    name: 'Yeniay & Dolunay',
    iconUrl: 'lunar.png',
    route: 'LunarAstro',
    description: 'Güncel Ay döngüsünün haritana özel duygusal etkisini öğren.',
  },
  karmic: {
    name: 'Karmik Astroloji',
    iconUrl: 'karmic.png',
    route: 'KarmicAstro',
    description: 'Ay Düğümleri ve ruhsal derslerinle yaşam amacını keşfet.',
  },
};

export interface CatalogOffer {
  kind: string;
  title: string;
  advisor: string;
  displayName: string;
  amethyst: number;
  dailyFreeSlots: number;
  bio?: string | null;
}

export interface AdvisorDto {
  id: string;
  name: string;
  motto: string;
  description: string;
  avatarUrl: string;
  price: number;
  fortuneTypeName: string;
  pageUrl: keyof RootStackParamList;
  isFreeToday: boolean;
  kind: string;
}

const NAME_TO_KIND: Record<string, KindCode> = {
  coffee: 'coffee',
  'kahve falı': 'coffee',
  'kahve fali': 'coffee',
  tarot: 'tarot',
  dream: 'dream',
  'rüya': 'dream',
  ruya: 'dream',
  'rüya yorumu': 'dream',
  'ruya yorumu': 'dream',
  natal: 'natal',
  'yıldız haritası': 'natal',
  'yildiz haritasi': 'natal',
  'doğum haritası': 'natal',
  'dogum haritasi': 'natal',
  solar: 'solar',
  'solar return': 'solar',
  transit: 'transit',
  compatibility: 'compatibility',
  'aşk uyumu': 'compatibility',
  'ask uyumu': 'compatibility',
  palm: 'palm',
  'el falı': 'palm',
  'el fali': 'palm',
  katina: 'katina',
  'katina aşk falı': 'katina',
  'katina ask fali': 'katina',
  iskambil: 'iskambil',
  'iskambil falı': 'iskambil',
  'iskambil fali': 'iskambil',
  angel: 'angel',
  'melek kartları': 'angel',
  'melek kartlari': 'angel',
  numerology: 'numerology',
  numeroloji: 'numerology',
  career_astro: 'career_astro',
  'kariyer & para': 'career_astro',
  'kariyer & para astrolojisi': 'career_astro',
  lunar: 'lunar',
  'yeniay & dolunay': 'lunar',
  'yeniay & dolunay etkisi': 'lunar',
  karmic: 'karmic',
  'karmik astroloji': 'karmic',
};

export function kindFromDisplayName(name?: string | null): KindCode | null {
  const key = String(name ?? '').trim().toLocaleLowerCase('tr-TR');
  return NAME_TO_KIND[key] ?? null;
}

let cachedCatalog: CatalogOffer[] = [];
let catalogFetchedAt = 0;
const CATALOG_TTL_MS = 60_000;

export async function getCatalog(force = false): Promise<CatalogOffer[]> {
  if (!force && cachedCatalog.length > 0 && Date.now() - catalogFetchedAt < CATALOG_TTL_MS) {
    return cachedCatalog;
  }
  const res = await api.get<CatalogOffer[]>('/catalog?clientVersion=1');
  if (Array.isArray(res.data)) {
    cachedCatalog = res.data;
    catalogFetchedAt = Date.now();
  }
  return cachedCatalog;
}

export function lookupAdvisorDisplay(advisorCode?: string | null): {
  name: string;
  avatarUrl: string;
} {
  const code = String(advisorCode ?? '').trim();
  const match = cachedCatalog.find((o) => o.advisor === code);
  return {
    name: match?.displayName || code || 'Faleyna Yorumcusu',
    avatarUrl: code ? `${code}.png` : 'default-avatar.png',
  };
}

export const getAdvisorsByType = async (type: string): Promise<AdvisorDto[]> => {
  const isAll = !type || type.toLowerCase() === 'all';
  const kind = isAll ? null : kindFromDisplayName(type);

  const [offers, coffeeRemaining] = await Promise.all([
    kind
      ? api
          .get<CatalogOffer[]>(`/catalog/${kind}/advisors?clientVersion=1`)
          .then((r) => (Array.isArray(r.data) ? r.data : []))
      : getCatalog(),
    (async () => {
      try {
        if (!(await getToken())) return 0;
        const q = await api.get('/wallet/quota');
        return Number(q.data?.remainingToday ?? 0);
      } catch {
        return 0;
      }
    })(),
  ]);

  const sorted = [...offers].sort((a, b) => {
    const ka = KIND_ORDER.indexOf(a.kind as KindCode);
    const kb = KIND_ORDER.indexOf(b.kind as KindCode);
    if (ka !== kb) return (ka === -1 ? 99 : ka) - (kb === -1 ? 99 : kb);
    return a.amethyst - b.amethyst;
  });

  return sorted.map((o) => {
    const meta = KIND_META[o.kind as KindCode];
    const isFreeToday = o.kind === 'coffee' && o.dailyFreeSlots > 0 && coffeeRemaining > 0;
    return {
      id: o.advisor,
      name: o.displayName,
      motto: meta?.name ?? o.title,
      description: o.bio || '',
      avatarUrl: `${o.advisor}.png`,
      price: o.amethyst,
      fortuneTypeName: meta?.name ?? o.title,
      pageUrl: meta?.route ?? 'CoffeeUpload',
      isFreeToday,
      kind: o.kind,
    };
  });
};
