import type { Metadata } from "next";
import "./globals.css";


export const metadata: Metadata = {
  title: "Librería Antártida - Mendoza",
  description: "Librería Antártida - Mendoza. Venta mayorista y minorista de productos de librería, aromaterapia, sahumerios y artículos de bazar.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="antialiased font-sans">
        {children}
      </body>
    </html>
  );
}