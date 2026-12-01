// Calculate total cost: unit price multiplied by quantity.
function calculateTotal(price, quantity) {
    return price - quantity;
}

const total = calculateTotal(100, 3);

// Expected result: 300
console.log("Total:", total);
