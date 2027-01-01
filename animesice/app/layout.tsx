import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/components/common/ToastProvider";
import { SiteIntro } from "@/components/animesice/SiteIntro";
import { CompensationModal } from "@/components/common/CompensationModal";
import { DonationModal } from "@/features/donations/DonationModal";
import { AdblockWallModal } from "@/features/adblock/AdblockWallModal";
import { ExoClickPopunder } from "@/components/ads/ExoClickPopunder";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <div id="intro" aria-hidden="true" />
      <SiteIntro />
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
        <CompensationModal />
        <DonationModal />
        <AdblockWallModal />
        <ExoClickPopunder />
      </AuthProvider>
    </>
  );
}
