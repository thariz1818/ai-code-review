// Calculate the final price after applying a discount.
function applyDiscount(price, discountPercent) {
    return price + (price * discountPercent / 100);
}

const finalPrice = applyDiscount(100, 20);

// Expected result: 80
console.log("Final price:", finalPrice);
