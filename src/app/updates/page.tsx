'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  Bell,
  ArrowLeft,
  Calendar,
  Sparkles,
  Share2,
  X,
  Search,
  ExternalLink,
  ChevronRight,
  Clock,
  Megaphone,
} from 'lucide-react';
import VideoLoader from '@/components/ui/VideoLoader';
import PublicFooter from '@/components/layout/PublicFooter';
import PublicHeader from '@/components/layout/PublicHeader';
import NewsDetailModal from '@/components/modals/NewsDetailModal';
import BrandedShareModal from '@/components/modals/BrandedShareModal';
import { useAppBootstrap } from '@/context/AppBootstrapContext';
import { fetchWithDedupe } from '@/lib/client-cache';
import { executeBrandedShare, SharePayload } from '@/lib/share-utils';

function UpdatesPublicContent() {
  const searchParams = useSearchParams();
  const newsIdParam = searchParams.get('id');

  const { news: bootstrapNews, isBootstrapped } = useAppBootstrap();

  const [newsList, setNewsList] = useState<any[]>(() => bootstrapNews || []);
  const [loading, setLoading] = useState(() => (bootstrapNews && bootstrapNews.length > 0 ? false : true));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNews, setSelectedNews] = useState<any | null>(null);

  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  useEffect(() => {
    if (bootstrapNews && bootstrapNews.length > 0) {
      setNewsList(bootstrapNews);
      setLoading(false);
      return;
    }

    fetchWithDedupe<any>('/api/news', { ttl: 60 * 60 * 1000 })
      .then((data) => {
        if (data && data.news) setNewsList(data.news);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [bootstrapNews]);

  // Deep linking: auto-open individual article if ?id=... is in URL
  useEffect(() => {
    if (newsIdParam && newsList.length > 0) {
      const found = newsList.find((item) => String(item.id) === String(newsIdParam));
      if (found) {
        setSelectedNews(found);
      }
    }
  }, [newsIdParam, newsList]);

  const filteredNews = newsList.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.title?.toLowerCase().includes(q) ||
      item.subtitle?.toLowerCase().includes(q) ||
      item.body?.toLowerCase().includes(q)
    );
  });

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const handleShare = async (e: React.MouseEvent, newsItem: any) => {
    e.stopPropagation();
    await executeBrandedShare(
      {
        template: 'news',
        newsId: newsItem.id,
        title: newsItem.title,
        subtitle: newsItem.subtitle,
        body: newsItem.body,
        date: formatDate(newsItem.publishedAt || newsItem.createdAt),
        imageUrl: newsItem.imageUrl,
      },
      {
        onFallbackModal: (p) => {
          setSharePayload(p);
          setIsShareModalOpen(true);
        },
      }
    );
  };

  const handleCloseModal = () => {
    setSelectedNews(null);
    if (typeof window !== 'undefined' && window.location.search.includes('id=')) {
      window.history.replaceState({}, '', '/updates');
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080e1e] text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white transition-colors duration-300">
      {/* Shared Homepage Header (Desktop & Mobile) */}
      <PublicHeader />

      {/* Hero Banner */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-2">
        <div className="relative rounded-3xl bg-gradient-to-r from-blue-900 via-indigo-900 to-madin-950 text-white p-6 sm:p-8 overflow-hidden shadow-xl">
          <div className="relative z-10 max-w-2xl space-y-2">
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-gold-400/20 text-gold-300 border border-gold-400/30 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-gold-400" />
              <span>Real-time Announcements</span>
            </div>
            <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              Latest Happenings, Festivals & Assessment Circulars
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              Stay up-to-date with competitive festival schedules, term assessment scores, literary selections, and institutional excellence bulletins.
            </p>
          </div>

          {/* Search Box */}
          <div className="relative z-10 mt-5 max-w-md">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search updates, announcements..."
                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#0A203B]/95 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/60 border border-transparent dark:border-sky-300/25 rounded-2xl text-xs font-medium shadow-md outline-none focus:ring-2 focus:ring-gold-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Updates Content Grid */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-12">
        {loading ? (
          <div className="py-24 flex items-center justify-center">
            <VideoLoader size="xl" text="Fetching latest updates..." subtext="Accessing institutional broadcast network" />
          </div>
        ) : filteredNews.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center max-w-md mx-auto border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
              <Megaphone className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Announcements Found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {searchQuery ? `No updates matched "${searchQuery}"` : 'There are currently no published announcements.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredNews.map((item, idx) => (
              <article
                key={item.id}
                onClick={() => setSelectedNews(item)}
                className="group bg-white dark:bg-[#0A2342]/85 dark:backdrop-blur-xl rounded-3xl border border-slate-200 dark:border-sky-300/20 hover:border-blue-500 dark:hover:border-amber-300/60 shadow-sm dark:shadow-xl dark:shadow-black/30 hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                <div>
                  {/* Photo thumbnail */}
                  {item.imageUrl ? (
                    <div className="relative w-full h-48 bg-slate-100 dark:bg-[#07182E] overflow-hidden">
                      <Image
                        src={item.imageUrl}
                        alt={item.title}
                        fill
                        className="object-cover group-hover:scale-105 transition duration-500"
                        unoptimized
                      />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/90 dark:bg-[#061830]/85 text-blue-900 dark:text-amber-200 backdrop-blur-md shadow-xs flex items-center space-x-1 border border-transparent dark:border-amber-300/25">
                          <Calendar className="w-3 h-3 text-blue-600 dark:text-amber-300" />
                          <span>{formatDate(item.publishedAt)}</span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 pb-0 flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-sky-200 border border-blue-200 dark:border-sky-300/25 flex items-center space-x-1">
                        <Calendar className="w-3 h-3 text-blue-600 dark:text-amber-300" />
                        <span>{formatDate(item.publishedAt)}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 dark:text-sky-200/50">#UPDATE-{idx + 1}</span>
                    </div>
                  )}

                  <div className="p-5 space-y-2">
                    <h3 className="text-base font-black text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-amber-300 transition leading-snug">
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <h4 className="text-xs font-semibold text-blue-700 dark:text-sky-300 leading-relaxed">
                        {item.subtitle}
                      </h4>
                    )}
                  </div>
                </div>

                <div className="p-5 pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs font-bold text-blue-600 dark:text-amber-300">
                  <div className="flex items-center space-x-1 group-hover:text-blue-700 dark:group-hover:text-amber-200">
                    <span className="group-hover:underline">Read Full</span>
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleShare(e, item)}
                    title="Share"
                    aria-label="Share this update"
                    className="p-2 rounded-xl bg-slate-50 dark:bg-white/10 hover:bg-blue-50 dark:hover:bg-amber-400/20 text-slate-500 dark:text-sky-100 hover:text-blue-600 dark:hover:text-amber-200 transition border border-slate-200/80 dark:border-white/15 hover:border-blue-200 dark:hover:border-amber-300/40 flex items-center space-x-1 text-[11px]"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Full News Reader Modal */}
      <NewsDetailModal
        isOpen={!!selectedNews}
        news={selectedNews}
        onClose={handleCloseModal}
      />

      {/* Branded Sharing Modal */}
      <BrandedShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        payload={sharePayload}
      />

      {/* Permanent Public Footer */}
      <PublicFooter />
    </div>
  );
}

export default function UpdatesPublicPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080e1e] flex items-center justify-center">
          <VideoLoader size="xl" text="Loading announcements..." />
        </div>
      }
    >
      <UpdatesPublicContent />
    </Suspense>
  );
}
