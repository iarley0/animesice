/**
 * Obras do Wikimedia Commons. O auto-ingestão baixa as imagens via
 * Special:FilePath com thumb limitado, converte e importa — com os mesmos
 * limites de mídia do seed. Os títulos de arquivo são URLs operacionais.
 */
import type { MangaMetadata } from '../manga.service';

export interface StaticChapterDef {
  number: number;
  title: string;
  /** Idioma do capítulo; padrão "en". */
  language?: string;
  /** Títulos de arquivo no Commons (sem o prefixo "File:"). */
  files: string[];
}

export interface StaticWorkDef {
  slug: string;
  metadata: MangaMetadata;
  chapters: StaticChapterDef[];
}

export function commonsFileUrl(title: string, width = 1600): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
    title,
  )}?width=${width}`;
}

function hokusaiFiles(): string[] {
  return Array.from(
    { length: 35 },
    (_unused, index) =>
      `Hokusai manga. jūnihen - (Hokusai) ; chōkō Egawa Tomekichi - btv1b10525661k (${String(
        index + 1,
      ).padStart(2, '0')} of 35).jpg`,
  );
}

export const STATIC_WORKS: readonly StaticWorkDef[] = [
  {
    slug: 'hokusai-manga',
    metadata: {
      slug: 'hokusai-manga',
      title: 'Hokusai Manga',
      synopsis:
        'Esboços de Katsushika Hokusai (1834), vol. 12 (jūnihen). Digitalização BnF/Gallica via Wikimedia Commons.',
      author: 'Katsushika Hokusai',
      artist: 'Katsushika Hokusai',
      genres: ['historical', 'manga'],
      languages: ['ja'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Volume 12 (jūnihen), 1834',
        language: 'ja',
        files: hokusaiFiles(),
      },
    ],
  },
  {
    slug: 'little-nemo-in-slumberland',
    metadata: {
      slug: 'little-nemo-in-slumberland',
      title: 'Little Nemo in Slumberland',
      synopsis:
        'Tiras dominicais de Winsor McCay (1905-1914). Arquivos Public domain no Wikimedia Commons.',
      author: 'Winsor McCay',
      artist: 'Winsor McCay',
      genres: ['comics', 'historical'],
      languages: ['en'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Tira dominical de 26 de novembro de 1905',
        files: ['Little Nemo 1905-11-26.jpg'],
      },
      {
        number: 2,
        title: 'Tira dominical de 2 de julho de 1911',
        files: ['Little Nemo 1911-07-02.jpg'],
      },
    ],
  },
  {
    slug: 'happy-hooligan',
    metadata: {
      slug: 'happy-hooligan',
      title: 'Happy Hooligan',
      synopsis:
        'Tiras de Frederick Burr Opper. Arquivos Public domain no Wikimedia Commons.',
      author: 'Frederick Burr Opper',
      artist: 'Frederick Burr Opper',
      genres: ['comics', 'historical'],
      languages: ['en'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Tira de 11 de março de 1900',
        files: ['Happy Hooligan (March 11, 1900).gif'],
      },
      {
        number: 2,
        title: 'Tira de 6 de novembro de 1902',
        files: ['Happy Hooligan (1902-11-06).gif'],
      },
      {
        number: 3,
        title: 'Tira de 9 de abril de 1905',
        files: ['Happy Hooligan 1905-04-09.jpg'],
      },
      {
        number: 4,
        title: 'Tira de 23 de outubro de 1921',
        files: ['Happy Hooligan 1921-10-23.jpg'],
      },
    ],
  },
  {
    slug: 'the-yellow-kid',
    metadata: {
      slug: 'the-yellow-kid',
      title: 'The Yellow Kid',
      synopsis:
        "Tira de Richard F. Outcault (Hogan's Alley, 1896). Arquivo Public domain no Wikimedia Commons.",
      author: 'Richard F. Outcault',
      artist: 'Richard F. Outcault',
      genres: ['comics', 'historical'],
      languages: ['en'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Tira de 15 de março de 1896',
        files: ['Yellow Kid 1896-3-15.jpg'],
      },
    ],
  },
  {
    slug: 'dream-of-the-rarebit-fiend',
    metadata: {
      slug: 'dream-of-the-rarebit-fiend',
      title: 'Dream of the Rarebit Fiend',
      synopsis:
        'Episódios de Winsor McCay (1904-1913). Arquivos Public domain no Wikimedia Commons.',
      author: 'Winsor McCay',
      artist: 'Winsor McCay',
      genres: ['comics', 'historical'],
      languages: ['en'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Episódio de 10 de setembro de 1904',
        files: ['Dream of the Rarebit Fiend 1904-09-10.png'],
      },
      {
        number: 2,
        title: 'Episódio de 19 de janeiro de 1913',
        files: ['Winsor McCay - Dream of the Rarebit Fiend 1913-01-19.jpg'],
      },
    ],
  },
  {
    slug: 'as-aventuras-de-nho-quim',
    metadata: {
      slug: 'as-aventuras-de-nho-quim',
      title: 'As Aventuras de Nhô Quim',
      synopsis:
        'Prancha da primeira história em quadrinhos brasileira, de Angelo Agostini (1869), na Revista Illustrada. Arquivo Public domain no Wikimedia Commons.',
      author: 'Angelo Agostini',
      artist: 'Angelo Agostini',
      genres: ['comics', 'historical'],
      languages: ['pt-BR'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Prancha (1869)',
        language: 'pt-BR',
        files: ['Nhô Quim.jpg'],
      },
    ],
  },
  {
    slug: 'ze-caipora',
    metadata: {
      slug: 'ze-caipora',
      title: 'Zé Caipora',
      synopsis:
        'História clássica de Angelo Agostini (1883/1886). Arquivo Public domain no Wikimedia Commons.',
      author: 'Angelo Agostini',
      artist: 'Angelo Agostini',
      genres: ['comics', 'historical'],
      languages: ['pt-BR'],
      status: 'COMPLETED',
    },
    chapters: [
      {
        number: 1,
        title: 'Prancha histórica (1883/1886)',
        language: 'pt-BR',
        files: ['Agostini Zé Caipora.jpg'],
      },
    ],
  },
];
