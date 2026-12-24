import { api } from "./api";
import { toProduct } from "@/integrations/supabase/client";

const view = (p) => {
  const r = toProduct(p);
  return {
    id: r.id, categoryId: r.category_id, categoryName: p.categoryName, name: r.name,
    description: r.description, details: r.details, price: r.price, unit: r.unit,
    stock: r.stock_quantity, isAvailable: r.is_available, isFeatured: r.is_featured,
    imageUrl: r.image_url, gallery: r.gallery, specifications: r.specifications,
  };
};

export async function getCatalog() {
  const [page, categories] = await Promise.all([api("/api/products?size=1000&sort=name"), api("/api/categories")]);
  return {
    products: page.content.map(view),
    categories: categories.map((c) => ({ ...c, id: String(c.id) })),
  };
}

export async function getProductById({ data }) {
  const [p, related] = await Promise.all([api(`/api/products/${data.id}`), api(`/api/products/${data.id}/related`)]);
  return { product: view(p), related: related.map(view) };
}
