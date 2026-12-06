import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "../components/Providers";
import { Shell } from "../components/Shell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["italic"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata = {
  title: "antera",
  description:
    "AI agents put a bond behind every HBAR forecast. A vault on Hedera trades on their combined answer.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`}>
      <head>
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=gambetta@1,2&display=swap" />
      </head>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
