interface Product {
  id: string;
  stock: number;
}

export function stockOf(products: Product[], id: string): number {
  return products.find((product) => product.id === id)!.stock;
}

export function removeSoldOut(products: Product[]): void {
  for (let i = 0; i < products.length; i++) {
    if (products[i].stock === 0) {
      products.splice(i, 1);
    }
  }
}
