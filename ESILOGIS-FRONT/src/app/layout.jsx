"use client";

import "./globals.css";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { SWRConfig } from "swr";
import { fetcher } from "@/lib/api";
import { Oxanium } from 'next/font/google';
import { Outfit } from 'next/font/google';
const oxanium = Oxanium({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-oxanium',
});


const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-outfit',
});

export default function RootLayout({ children }) {
  // Use useState instead of useRef for initial render
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    // Check for first visit
    const firstVisit = sessionStorage.getItem("firstVisit");
    if (!firstVisit) {
      sessionStorage.setItem("firstVisit", "true");
    } else {
      setHasLoaded(true);
    }
  }, []); // Add dependency array

  return (
    <html lang="en" className={oxanium.variable + " " + outfit.variable}>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300..800&family=Outfit:wght@100..900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="relative">
        <SWRConfig
          value={{
            fetcher,
            // Static lists (locations, departments, types, technicians) change
            // rarely. Treat them as fresh for five minutes and never refetch
            // just because the window regained focus.
            dedupingInterval: 5 * 60 * 1000,
            revalidateOnFocus: false,
            revalidateOnReconnect: false,
            shouldRetryOnError: false,
          }}
        >
          {!hasLoaded ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeInOut" }}
            >
              {children}
            </motion.div>
          ) : (
            children
          )}
        </SWRConfig>
      </body>
    </html>
  );
}
