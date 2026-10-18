"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion as m, AnimatePresence } from "framer-motion";
import { Menu, X, Moon, Sun, LogIn, LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import type { SessionPayload } from "@/lib/auth";

export interface NavbarProps {
  activeSection?: string;
  session?: SessionPayload | null;
}

// Lenis-compatible scroll listener using window scroll
function useLenis(callback: (lenis: { scroll: number }) => void) {
  useEffect(() => {
    const handleScroll = () => {
      callback({ scroll: window.scrollY });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [callback]);
}

const NAV_LINKS = [
  { name: "Home", href: "/" },
  { name: "Dashboard", href: "/dashboard" },
  { name: "Leaderboard", href: "/leaderboard" },
];

export default function Navbar({ activeSection, session }: NavbarProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const isDark = mounted && resolvedTheme === "dark";

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useLenis((lenis) => {
    const shouldBeScrolled = lenis.scroll > 50;
    if (shouldBeScrolled !== scrolled) {
      setScrolled(shouldBeScrolled);
    }
  });

  const toggleMenu = () => {
    setIsOpen(!isOpen);
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const navLinks = session?.role === "ADMIN"
    ? [...NAV_LINKS, { name: "Admin", href: "/admin" }]
    : NAV_LINKS;

  const isActive = (link: { name: string; href: string }) => {
    if (activeSection) {
      return activeSection.toLowerCase() === link.name.toLowerCase();
    }
    if (link.href === "/") {
      return pathname === "/";
    }
    return pathname === link.href || pathname.startsWith(`${link.href}/`);
  };

  // Get navbar background based on scroll and theme
  // Glassmorphism: translucent tint + strong backdrop blur so the content
  // scrolling behind the bar shows up as a real gaussian blur.
  const getNavbarBg = () => {
    if (scrolled) {
      return isDark
        ? "bg-black/60 border-white/15 shadow-md backdrop-blur-xl backdrop-saturate-150"
        : "bg-white/70 border-gray-200/70 shadow-md backdrop-blur-xl backdrop-saturate-150";
    }
    return isDark
      ? "bg-gray-950/40 backdrop-blur-xl backdrop-saturate-150"
      : "bg-white/60 backdrop-blur-xl backdrop-saturate-150";
  };

  // Get text color based on theme
  const getTextColor = (active: boolean) => {
    if (active) return "text-green-500 font-semibold";
    return isDark ? "text-white" : "text-gray-900";
  };

  // Get hover text color
  const getHoverClass = () => {
    return "hover:text-green-500 transition-colors";
  };

  return (
    <>
      <AnimatePresence>
        <m.header
          className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? "py-2" : "py-3"}`}
          initial={{ y: -100 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.5 }}
          style={{
            willChange: "transform",
            transform: "translateZ(0)",
            backfaceVisibility: "hidden",
          }}
        >
          <m.div
            className={`container mx-auto transition-all duration-300 ${
              scrolled
                ? `mx-4 px-4 py-2 rounded-full border ${getNavbarBg()}`
                : `px-4 ${getNavbarBg()}`
            }`}
          >
            <nav className="flex justify-between items-center">
              {/* Logo and Title - left aligned */}
              <div className="flex items-center justify-start flex-1 min-w-0">
                <Link href="/" className="flex items-center space-x-3 min-w-0">
                  <div className="w-8 h-8 bg-white flex items-center justify-center glow-effect-green rounded-lg flex-shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/LogoFOSS.webp"
                      alt="FOSS Club"
                      className="w-8 h-8 object-contain rounded-sm"
                    />
                  </div>
                  <span
                    className={`text-lg font-bold tracking-tight truncate z-50 ${isDark ? "text-white" : "text-gray-900"}`}
                  >
                    FossPedia
                  </span>
                </Link>
              </div>

              {/* Desktop Navigation - centered */}
              <ul className="hidden md:flex items-center space-x-6 justify-center flex-1">
                {navLinks.map((link) => {
                  const active = isActive(link);
                  return (
                    <li key={link.name}>
                      <Link
                        href={link.href}
                        className={`text-sm font-medium transition-colors relative ${getTextColor(active)} ${getHoverClass()}`}
                      >
                        {link.name}
                        {active && (
                          <m.span
                            className="absolute -bottom-1 left-0 right-0 h-0.5 bg-gradient-green"
                            layoutId="navbar-indicator"
                            transition={{ type: "spring", duration: 0.6 }}
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {/* User info, Theme toggle and mobile menu button - right aligned */}
              <div className="flex items-center space-x-3 z-50 justify-end flex-1">
                {session ? (
                  <div className="hidden md:flex items-center space-x-3">
                    <span
                      className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
                        isDark
                          ? "bg-white/5 border-white/10 text-gray-300"
                          : "bg-gray-100 border-gray-200 text-gray-700"
                      }`}
                    >
                      {session.name}
                    </span>
                    <form action="/api/auth/logout" method="post">
                      <button
                        type="submit"
                        className={`flex items-center text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                          isDark
                            ? "border-white/15 text-gray-300 hover:bg-white/10 hover:text-white"
                            : "border-gray-200 text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                        }`}
                      >
                        <LogOut className="h-3.5 w-3.5 mr-1" />
                        Log out
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="hidden md:flex items-center space-x-3">
                    <Link
                      href="/login"
                      className={`text-sm font-medium transition-colors px-3 py-1.5 rounded-full ${
                        isDark
                          ? "text-gray-300 hover:text-white hover:bg-white/5"
                          : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                      }`}
                    >
                      Log in
                    </Link>
                    <Link
                      href="/register"
                      className="px-4 py-2 bg-gradient-green text-white rounded-full text-sm font-medium hover:opacity-90 transition-opacity btn-glow whitespace-nowrap"
                    >
                      Get started
                    </Link>
                  </div>
                )}

                <button
                  onClick={toggleTheme}
                  className={`p-2 rounded-full transition-colors btn-glow ${
                    isDark
                      ? "text-gray-300 hover:text-green-400 hover:bg-gray-800"
                      : "text-gray-700 hover:text-green-500 hover:bg-gray-100"
                  }`}
                  aria-label="Toggle theme"
                >
                  {mounted ? (
                    isDark ? (
                      <Sun className="h-5 w-5" />
                    ) : (
                      <Moon className="h-5 w-5" />
                    )
                  ) : (
                    <div className="h-5 w-5" />
                  )}
                </button>

                <button
                  onClick={toggleMenu}
                  className={`md:hidden p-2 rounded-full transition-colors ${
                    isDark
                      ? "text-gray-300 hover:text-green-400 hover:bg-gray-800"
                      : "text-gray-700 hover:text-green-500 hover:bg-gray-100"
                  }`}
                  aria-label="Toggle menu"
                >
                  {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                </button>
              </div>
            </nav>
          </m.div>
        </m.header>
      </AnimatePresence>

      {/* Mobile Navigation - Outside header to avoid transform issues */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <m.div
              className="fixed inset-0 bg-black/60 z-[100] backdrop-blur-sm md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={toggleMenu}
            />
            {/* Menu Panel */}
            <m.div
              className="fixed top-0 left-0 right-0 bottom-0 z-[101] flex items-center justify-center p-6 md:hidden"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
            >
              <div
                className={`relative rounded-2xl shadow-2xl px-6 py-8 w-full max-w-sm flex flex-col items-center border ${
                  isDark
                    ? "bg-black border-white/10"
                    : "bg-white border-gray-200"
                }`}
              >
                {/* Close button */}
                <button
                  onClick={toggleMenu}
                  className={`absolute top-4 right-4 p-2 rounded-full transition-colors ${
                    isDark
                      ? "text-gray-400 hover:text-white hover:bg-white/10"
                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  }`}
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>

                <ul className="flex flex-col items-center space-y-5 mt-4 w-full">
                  {navLinks.map((link, index) => {
                    const active = isActive(link);
                    return (
                      <m.li
                        key={link.name}
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.3, delay: index * 0.05 }}
                      >
                        <Link
                          href={link.href}
                          className={`text-lg font-medium ${getTextColor(active)} ${getHoverClass()}`}
                          onClick={toggleMenu}
                        >
                          {link.name}
                        </Link>
                      </m.li>
                    );
                  })}
                  <div className="pt-4 flex flex-col gap-3 w-full items-center">
                    {session ? (
                      <>
                        <m.div
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ duration: 0.3, delay: 0.2 }}
                          className={`text-sm font-medium px-4 py-1.5 rounded-full border ${
                            isDark
                              ? "bg-white/5 border-white/10 text-gray-300"
                              : "bg-gray-100 border-gray-200 text-gray-700"
                          }`}
                        >
                          Signed in as <span className="font-semibold">{session.name.split(" ")[0]}</span>
                        </m.div>
                        <m.div
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ duration: 0.3, delay: 0.25 }}
                          className="w-full"
                        >
                          <form action="/api/auth/logout" method="post" className="w-full">
                            <button
                              type="submit"
                              className={`w-full py-2.5 px-6 rounded-full text-sm font-medium border flex items-center justify-center transition-colors ${
                                isDark
                                  ? "border-red/ bg-red/ text-gray-200 hover:bg-red/"
                                  : "border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100"
                              }`}
                            >
                              <LogOut className="h-4 w-4 mr-2" />
                              Log out
                            </button>
                          </form>
                        </m.div>
                      </>
                    ) : (
                      <>
                        <m.div
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ duration: 0.3, delay: 0.2 }}
                          className="w-full"
                        >
                          <Link
                            href="/register"
                            className="w-full text-center px-6 py-2.5 bg-gradient-green text-white rounded-full text-base font-medium hover:opacity-90 transition-opacity block btn-glow"
                            onClick={toggleMenu}
                          >
                            Get started
                          </Link>
                        </m.div>
                        <m.div
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ duration: 0.3, delay: 0.25 }}
                          className="w-full"
                        >
                          <Link
                            href="/login"
                            className={`w-full text-center px-6 py-2.5 rounded-full text-base font-medium border flex items-center justify-center transition-colors ${
                              isDark
                                ? "border-white/15 text-gray-200 hover:bg-white/10"
                                : "border-gray-200 text-gray-800 hover:bg-gray-100"
                            }`}
                            onClick={toggleMenu}
                          >
                            <LogIn className="h-4 w-4 mr-2" />
                            Log in
                          </Link>
                        </m.div>
                      </>
                    )}
                  </div>
                </ul>
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

export { Navbar as SiteHeader };
