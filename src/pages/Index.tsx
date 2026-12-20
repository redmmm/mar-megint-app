import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChannelCard } from '@/components/ChannelCard';
import DotGrid from '@/components/DotGrid';
import { Footer } from '@/components/Footer';
import { useSEO } from '@/hooks/useSEO';
import { prefetchYouTubeChannels } from '@/hooks/useYouTubeData';

const Index = () => {
  const queryClient = useQueryClient();

  useSEO({
    title: 'Már Megint Hub & Győr Skate Map',
    description: 'A hivatalos Már Megint Hub és Győr Skate Map. Fedezd fel Győr legjobb gördeszkás helyeit, street spotjait, skateparkjait, a legújabb videókat és gördeszkás időjárást!',
    keywords: 'már megint hub, győr skatemap, győri skate map, skatemap győr, győr gördeszka, győri skatepark, skate spotok győr, már megint, már megint játszunk, marmegint hub',
    ogTitle: 'Már Megint Hub & Győr Skate Map',
  });

  useEffect(() => {
    const startPrefetch = () => prefetchYouTubeChannels(queryClient);

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(startPrefetch, { timeout: 1500 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timerId = window.setTimeout(startPrefetch, 300);
    return () => window.clearTimeout(timerId);
  }, [queryClient]);

  return (
    <div className="min-h-screen relative flex items-center justify-center">
      {/* Interactive DotGrid Background */}
      <div className="fixed inset-0 -z-10 w-full h-full pointer-events-none">
        <DotGrid
          dotSize={3}
          gap={18}
          proximity={110}
          shockRadius={120}
          shockStrength={4}
          returnDuration={1.2}
        />
      </div>

      {/* Visually Hidden SEO Heading for Google Crawlers */}
      <h1 className="sr-only">Már Megint Hub &amp; Győr Skate Map</h1>

      {/* Centered Container with Fixed Height */}
      <main className="relative z-10 w-full max-w-6xl px-4">
        <div className="min-h-[70vh] md:h-[70vh] grid md:grid-cols-2 gap-8">
          {/* Left Panel - Már megint? */}
          <div className="h-full animate-fade-in-up" style={{ animationDelay: '0.08s' }}>
            <ChannelCard
              name="Már megint?"
              slug="marmegint"
              variant="a"
              description="Skate, vlogok és IRL tartalmak. Csekkold a híreket és a legújabb videókat egy helyen!"
            />
          </div>

          {/* Right Panel - Már megint játszunk? */}
          <div className="h-full animate-fade-in-up" style={{ animationDelay: '0.18s' }}>
            <ChannelCard
              name="Már megint játszunk?"
              slug="jatszunk"
              variant="b"
              description="Gameplay és minden ami gaming. Csekkold a híreket és a legújabb videókat egy helyen!"
            />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Index;
