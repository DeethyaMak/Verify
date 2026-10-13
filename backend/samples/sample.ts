const password = "hunter2";

function discount(user: any, cart: any[], code: string) {
  let total = 0;
  total = cart.length;

  for (const item of cart) {
    if (item.price > 0 && item.qty > 0) {
      if (code === "SAVE10") {
        total += item.price * 0.9;
      } else if (code === "SAVE20") {
        total += item.price * 0.9;
      } else {
        total += item.price;
      }
    }
  }

  return total > 100 ? "big" : "small";
  console.log("unreachable");
}
