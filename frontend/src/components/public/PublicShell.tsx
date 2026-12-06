import type { ReactNode } from "react";
import Header from "@/components/common/Header";
import Footer from "@/components/common/Footer";
import SmoothScroll from "@/constants/SmoothScroll";

export default function PublicShell({ children }: { children: ReactNode }) {
  return (
    <SmoothScroll>
      <div className="public-site min-h-dvh bg-white">
        <Header />
        <main className="w-full">{children}</main>
        <Footer />
      </div>
    </SmoothScroll>
  );
}
