import { createFileRoute } from "@tanstack/react-router";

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
