import { createFileRoute, Link } from "@tanstack/react-router";

import { BestSellersCarousel } from "@/components/jasda/BestSellersCarousel";
import { BrandCampaign } from "@/components/jasda/BrandCampaign";
import { EditorialIntro } from "@/components/jasda/EditorialIntro";
import { FeaturedProducts } from "@/components/jasda/FeaturedProducts";
import { HeroCampaign } from "@/components/jasda/HeroCampaign";
import { NewsletterSection } from "@/components/jasda/NewsletterSection";
import { PromotionalBanner } from "@/components/jasda/PromotionalBanner";
import { ShopByCategory } from "@/components/jasda/ShopByCategory";
import { SiteLayout } from "@/components/jasda/SiteLayout";
import { SocialGallery } from "@/components/jasda/SocialGallery";
import { SupportersMarquee } from "@/components/jasda/SupportersMarquee";
import { loadCatalogueSafely, toItems } from "@/lib/catalogue";
import { VisionBoardModal } from "@/components/jasda/VisionBoardModal";

export const Route = createFileRoute("/")({
  loader: () => loadCatalogueSafely(),
  component: Index,
});

function Index() {
  const { products } = Route.useLoaderData();
  const latestLaunch = products
    .filter((product) => product.isNew)
    .sort((a, b) => Date.parse(b.newUntil ?? "") - Date.parse(a.newUntil ?? ""))[0];
  const featured = toItems(products.filter((p) => p.isFeatured));
  const bestSellers = toItems(products.filter((p) => p.isBestSeller));
  // With a small catalogue both lists are often identical — don't show the same cards twice.
  const sameAsFeatured =
    bestSellers.length === featured.length &&
    bestSellers.every((b, i) => b.variant.id === featured[i]?.variant.id);

  return (
    <SiteLayout>
      <VisionBoardModal />
      <HeroCampaign />
      {latestLaunch && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-brand px-5 py-3 text-sm text-ink">
          <p>
            Just launched: <strong>{latestLaunch.name}</strong>
          </p>
          <Link
            to="/products/$slug"
            params={{ slug: latestLaunch.slug }}
            className="font-semibold underline"
          >
            Shop now →
          </Link>
        </div>
      )}
      <SupportersMarquee />
      <EditorialIntro />
      <BrandCampaign />
      <FeaturedProducts items={featured} />
      <ShopByCategory />
      {bestSellers.length > 0 && !sameAsFeatured ? (
        <BestSellersCarousel items={bestSellers} />
      ) : null}
      <PromotionalBanner />
      {/* TestimonialsSection hidden: placeholder reviews named products JASDA does not sell. Re-enable with real reviews. */}
      {/* BundleShowcase hidden until real bundles exist in the catalogue. */}
      <SocialGallery />
      <NewsletterSection />
    </SiteLayout>
  );
}
