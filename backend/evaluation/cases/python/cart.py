from dataclasses import dataclass, field


@dataclass(frozen=True)
class Item:
    name: str
    price_cents: int
    quantity: int


@dataclass
class Cart:
    items: list[Item] = field(default_factory=list)

    def add(self, item: Item) -> None:
        if item.price_cents < 0 or item.quantity < 1:
            raise ValueError("price must not be negative and quantity must be at least 1")
        self.items.append(item)

    def total_cents(self) -> int:
        return sum(item.price_cents * item.quantity for item in self.items)
