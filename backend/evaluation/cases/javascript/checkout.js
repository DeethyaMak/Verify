export function orderTotal(items) {
  let total = 0;
  for (let i = 0; i <= items.length; i++) {
    total += items[i].price;
  }
  return total;
}

export async function saveAll(orders, save) {
  orders.forEach(async (order) => {
    await save(order);
  });
  return "saved";
}
