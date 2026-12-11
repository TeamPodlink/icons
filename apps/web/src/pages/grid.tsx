import { Directory } from "@/components/directory";
import { catalogCards, type Category } from "@/lib/platforms";
import { useTitle } from "@/lib/use-title";

/** `/`: every icon, most popular first. */
export function AllIconsPage() {
  useTitle("Podcast Icon Studio");
  return <Directory cards={catalogCards} defaultSort="popular" />;
}

/** `/<category id>`: every platform listing the category, primary or not. */
export function CategoryPage({ category }: { category: Category }) {
  useTitle(`${category.label} · Podcast Icon Studio`);
  return <Directory cards={category.cards} defaultSort={category.defaultSort} />;
}
