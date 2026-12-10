# Admin Phase 2

## Product deletion during a concurrent sale or stock adjustment

Answered by migration `0010_delete_product.sql`. The `delete_product` RPC locks the product and its variants, checks order items and non-opening stock movements, and deletes only when both checks pass. It returns image paths for storage cleanup.
