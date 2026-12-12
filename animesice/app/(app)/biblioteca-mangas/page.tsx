import MangaLibrary from "@/features/manga/MangaLibrary";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Minha biblioteca de mangás — AnimeSice",
};
export default function MangaLibraryPage() {
  return <MangaLibrary />;
}
