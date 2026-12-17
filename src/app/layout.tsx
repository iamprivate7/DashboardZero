import type { Metadata } from "next";
import "./globals.css";
import { ClientEffects } from "@/components/ClientEffects";

export const metadata: Metadata = {
  title: "ZeroMs",
  description: "Guarde e hospede seus projetos com segurança",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>
        <ClientEffects />
        {children}
      </body>
    </html>
  );
}
