import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dona Maria Pix — sua lojinha e seu Pix numa conversa",
  description:
    "Agente de IA que monta a lojinha online e a cobrança Pix (AbacatePay) de um pequeno comércio a partir de uma conversa. Hack Brasil 2026 · Time Vertal.",
};

export const viewport: Viewport = { themeColor: "#0b0614", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="dark">
      <body>{children}</body>
    </html>
  );
}
