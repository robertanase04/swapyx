import { htmlLang } from "@swapyx/i18n";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { previewImage } from "@/i18n/page-metadata";
import { UrlLocaleProvider } from "@/i18n/site-link";
import { getUrlLocale } from "@/i18n/url-locale";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-bricolage",
});
const hanken = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-hanken",
});

/** For every page that doesn't say something of its own. */
export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("site"), getLocale()]);
  const title = t("title");
  const description = t("description");
  return {
    metadataBase: new URL(siteUrl()),
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: "Swapyx",
      type: "website",
      locale,
      images: previewImage(locale, t("imageAlt")),
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang={htmlLang(await getLocale())}
      className={`${bricolage.variable} ${hanken.variable}`}
    >
      <body>
        <NextIntlClientProvider>
          <UrlLocaleProvider locale={await getUrlLocale()}>
            {children}
          </UrlLocaleProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
