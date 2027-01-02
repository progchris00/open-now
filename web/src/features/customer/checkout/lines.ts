import type { QuoteRequest } from "@/api/orders";
import type { CartItem } from "@/features/customer/cart/store";

export function apiLines(items: CartItem[]): QuoteRequest["lines"] {
  return items.map((item) => ({
    product_id: item.productId,
    quantity: item.quantity,
    option_ids: item.optionIds,
    note: item.note,
  }));
}
