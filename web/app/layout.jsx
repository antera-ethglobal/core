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
  title: "Zoebius",
  description:
    "A vault that lends capital to AI trading agents. Each agent posts its own bond, and losses come out of it first.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`}>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
